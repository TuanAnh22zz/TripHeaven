import { Inject, Injectable, Logger, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/sequelize';
import { ConfigService } from '@nestjs/config';
import { Sequelize, QueryTypes } from 'sequelize';
import { createHash } from 'crypto';
import { Blog, BlogStatus } from '../../models/BlogModel/blog.model';
import { Categories } from '../../models/BlogModel/categories.model';
import { Tags } from '../../models/BlogModel/tags.model';
import { Destination } from '../../models/TourModel/destination.model';
import { Itinerary } from '../../models/TourModel/itinerary.model';
import { PriceOption } from '../../models/TourModel/price.model.';
import { Tour } from '../../models/TourModel/tour.model';
import { TourDiscount } from '../../models/TourModel/tour_discount.model';
import { TourImage } from '../../models/TourModel/tour_image.model';
import { TourType } from '../../models/TourModel/tour_types.model';
import { AI_PROVIDER } from '../ai/ai-provider.interface';
import type { AiProvider } from '../ai/ai-provider.interface';
import { analyzeTravelQuery, normalizeSearchText, reciprocalRankFusion } from './rag-query.util';

interface KnowledgeDocumentInput {
  document_type: 'tour' | 'destination' | 'blog';
  source_id: number;
  title: string;
  content: string;
  source_updated_at: Date | null;
  metadata: Record<string, unknown>;
}

export interface RetrievedKnowledgeChunk {
  chunk_id?: number;
  document_id?: number;
  content: string;
  metadata: Record<string, any>;
  similarity: number;
  keyword_score?: number;
}

export interface StructuredTravelConstraints {
  budgetMax?: number | null;
  destination?: string | null;
  durationDays?: number | null;
}

@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);
  private readonly maxChunkChars: number;
  private readonly overlapChars: number;
  private readonly similarityThreshold: number;
  private catalogNameCache: { expiresAt: number; tours: Array<{ tour_id: number; name: string }>; destinations: Array<{ destination_id: number; name: string }> } | null = null;

  constructor(
    @InjectConnection() private readonly sequelize: Sequelize,
    @InjectModel(Tour) private readonly tourModel: typeof Tour,
    @InjectModel(Destination) private readonly destinationModel: typeof Destination,
    @InjectModel(TourType) private readonly tourTypeModel: typeof TourType,
    @InjectModel(TourImage) private readonly tourImageModel: typeof TourImage,
    @InjectModel(Itinerary) private readonly itineraryModel: typeof Itinerary,
    @InjectModel(PriceOption) private readonly priceOptionModel: typeof PriceOption,
    @InjectModel(TourDiscount) private readonly discountModel: typeof TourDiscount,
    @InjectModel(Blog) private readonly blogModel: typeof Blog,
    @InjectModel(Categories) private readonly categoryModel: typeof Categories,
    @InjectModel(Tags) private readonly tagModel: typeof Tags,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
    config: ConfigService,
  ) {
    this.maxChunkChars = Number(config.get<string>('RAG_CHUNK_SIZE') || 1200);
    this.overlapChars = Number(config.get<string>('RAG_CHUNK_OVERLAP') || 160);
    this.similarityThreshold = Number(config.get<string>('RAG_MIN_SIMILARITY') || 0.32);
  }

  async syncKnowledge() {
    await this.assertTablesReady();
    const documents = await this.collectDocuments();
    let indexed = 0;
    let unchanged = 0;

    for (const document of documents) {
      const sourceHash = this.sha256(`${this.ai.embeddingModelName}\n${document.title}\n${document.content}\n${JSON.stringify(document.metadata)}`);
      const existing = await this.sequelize.query<{ document_id: number; source_hash: string }>(
        'SELECT document_id, source_hash FROM knowledge_documents WHERE document_type = :type AND source_id = :sourceId',
        { replacements: { type: document.document_type, sourceId: document.source_id }, type: QueryTypes.SELECT },
      );
      if (existing[0]?.source_hash === sourceHash) {
        unchanged += 1;
        continue;
      }

      const chunks = this.chunkText(document.content);
      const vectors: number[][] = [];
      for (let offset = 0; offset < chunks.length; offset += 32) {
        vectors.push(...await this.ai.embedMany(chunks.slice(offset, offset + 32), 'RETRIEVAL_DOCUMENT'));
      }
      if (vectors.length !== chunks.length) {
        throw new ServiceUnavailableException('Embedding provider trả về số vector không khớp nội dung.');
      }

      await this.sequelize.transaction(async (transaction) => {
        const upserted = await this.sequelize.query<{ document_id: number }>(
          `INSERT INTO knowledge_documents (document_type, source_id, title, source_hash, source_updated_at, synced_at)
           VALUES (:type, :sourceId, :title, :sourceHash, :sourceUpdatedAt, NOW())
           ON CONFLICT (document_type, source_id) DO UPDATE SET
             title = EXCLUDED.title, source_hash = EXCLUDED.source_hash,
             source_updated_at = EXCLUDED.source_updated_at, synced_at = NOW()
           RETURNING document_id`,
          {
            replacements: {
              type: document.document_type,
              sourceId: document.source_id,
              title: document.title,
              sourceHash,
              sourceUpdatedAt: document.source_updated_at,
            },
            type: QueryTypes.SELECT,
            transaction,
          },
        );
        const documentId = upserted[0]?.document_id;
        if (!documentId) throw new Error('Không thể lưu knowledge document.');
        await this.sequelize.query('DELETE FROM knowledge_chunks WHERE document_id = :documentId', {
          replacements: { documentId }, transaction,
        });
        for (let index = 0; index < chunks.length; index += 1) {
          const embedding = vectors[index];
          if (!embedding.every(Number.isFinite)) throw new Error('Embedding chứa giá trị không hợp lệ.');
          const metadata = { ...document.metadata, title: document.title, document_type: document.document_type, source_id: document.source_id };
          await this.sequelize.query(
            `INSERT INTO knowledge_chunks (document_id, chunk_index, content, metadata, embedding, content_hash)
             VALUES (:documentId, :chunkIndex, :content, CAST(:metadata AS jsonb), CAST(:embedding AS vector), :contentHash)`,
            {
              replacements: {
                documentId,
                chunkIndex: index,
                content: chunks[index],
                metadata: JSON.stringify(metadata),
                embedding: `[${embedding.join(',')}]`,
                contentHash: this.sha256(chunks[index]),
              },
              transaction,
            },
          );
        }
      });
      indexed += 1;
    }

    const storedDocuments = await this.sequelize.query<{ document_id: number; document_type: string; source_id: number }>(
      'SELECT document_id, document_type, source_id FROM knowledge_documents',
      { type: QueryTypes.SELECT },
    );
    const activeSources = new Set(documents.map((document) => `${document.document_type}:${document.source_id}`));
    for (const stored of storedDocuments) {
      if (!activeSources.has(`${stored.document_type}:${stored.source_id}`)) {
        await this.sequelize.query('DELETE FROM knowledge_documents WHERE document_id = :id', { replacements: { id: stored.document_id } });
      }
    }

    return { total: documents.length, indexed, unchanged };
  }

  async search(query: string, limit = 6, constraints?: StructuredTravelConstraints): Promise<RetrievedKnowledgeChunk[]> {
    await this.assertTablesReady();
    const inferredPlan = analyzeTravelQuery(query);
    const plan = constraints ? {
      ...inferredPlan,
      budgetMax: constraints.budgetMax === null ? undefined : constraints.budgetMax ?? inferredPlan.budgetMax,
      durationDays: constraints.durationDays === null ? undefined : constraints.durationDays ?? inferredPlan.durationDays,
    } : inferredPlan;
    const [vector] = await this.ai.embedMany([query], 'RETRIEVAL_QUERY');
    if (!vector?.length || !vector.every(Number.isFinite)) return [];
    const embedding = `[${vector.join(',')}]`;
    const requestedLimit = Math.min(Math.max(limit, 1), 10);
    const [semantic, keyword, structuredTourIds] = await Promise.all([
      this.searchVectorCandidates(embedding),
      this.searchKeywordCandidates(query, embedding),
      this.findStructuredTourIds(query, plan, constraints?.destination),
    ]);
    const structured = structuredTourIds.length
      ? await this.searchTourCandidates(structuredTourIds, embedding)
      : [];
    const hasHardTourFilters = plan.budgetMax !== undefined || plan.durationDays !== undefined || Boolean(constraints?.destination);
    const ranked = reciprocalRankFusion(
      semantic.map((row) => ({ id: String(row.chunk_id), value: row })),
      keyword.map((row) => ({ id: String(row.chunk_id), value: row })),
      structured.map((row) => ({ id: String(row.chunk_id), value: row })),
      hasHardTourFilters ? 60 : requestedLimit,
    );
    if (!hasHardTourFilters) return ranked;
    const allowedTourIds = new Set(structuredTourIds.map(String));
    return ranked.filter((chunk) => {
      const tourId = chunk.metadata?.tour_id;
      return tourId !== undefined && tourId !== null && allowedTourIds.has(String(tourId));
    }).slice(0, requestedLimit);
  }

  async findDestinationMentions(messages: string[]): Promise<string[][]> {
    const { destinations } = await this.getCatalogNames();
    const candidates = destinations
      .filter((destination) => destination.name && normalizeSearchText(destination.name).length >= 3);
    return messages.map((message) => {
      const normalized = normalizeSearchText(message);
      return candidates
        .map((destination) => {
          const term = normalizeSearchText(destination.name);
          const index = normalized.indexOf(term);
          const prefix = normalized.slice(Math.max(0, index - 40), index);
          const isDeparture = /\b(?:xuat phat(?: o| tu)?|khoi hanh(?: o| tu)?|tu)\s+$/.test(prefix);
          return { name: destination.name, index: isDeparture ? -1 : index, length: term.length };
        })
        .filter((destination) => destination.index >= 0)
        .sort((left, right) => left.index - right.index || right.length - left.length)
        .map((destination) => destination.name);
    });
  }

  private searchVectorCandidates(embedding: string) {
    return this.sequelize.query<RetrievedKnowledgeChunk>(
      `SELECT chunk_id, document_id, content, metadata,
              (1 - (embedding <=> CAST(:embedding AS vector)))::float AS similarity,
              0::float AS keyword_score
       FROM knowledge_chunks
       WHERE 1 - (embedding <=> CAST(:embedding AS vector)) >= :threshold
       ORDER BY embedding <=> CAST(:embedding AS vector)
       LIMIT 24`,
      { replacements: { embedding, threshold: this.similarityThreshold }, type: QueryTypes.SELECT },
    );
  }

  private searchKeywordCandidates(query: string, embedding: string) {
    const terms = query.match(/[\p{L}\p{N}]+/gu) || [];
    const searchTerms = [...new Map(terms
      .filter((term) => normalizeSearchText(term).length >= 2)
      .map((term) => [normalizeSearchText(term), term])).values()].slice(0, 8);
    if (!searchTerms.length) return Promise.resolve([] as RetrievedKnowledgeChunk[]);
    const matches = searchTerms.map((_, index) => `(content ILIKE :term${index} OR metadata::text ILIKE :term${index})`);
    const replacements: Record<string, string> = { embedding };
    searchTerms.forEach((term, index) => { replacements[`term${index}`] = `%${term}%`; });
    return this.sequelize.query<RetrievedKnowledgeChunk>(
      `SELECT chunk_id, document_id, content, metadata,
              (1 - (embedding <=> CAST(:embedding AS vector)))::float AS similarity,
              (${matches.map((match) => `CASE WHEN ${match} THEN 1 ELSE 0 END`).join(' + ')})::float AS keyword_score
       FROM knowledge_chunks
       WHERE ${matches.join(' OR ')}
       ORDER BY keyword_score DESC, embedding <=> CAST(:embedding AS vector)
       LIMIT 24`,
      { replacements, type: QueryTypes.SELECT },
    );
  }

  private async findStructuredTourIds(
    query: string,
    plan: ReturnType<typeof analyzeTravelQuery>,
    destination?: string | null,
  ): Promise<number[]> {
    const needsStructuredSearch = plan.budgetMax !== undefined || plan.durationDays !== undefined;
    const { tours, destinations } = await this.getCatalogNames();
    const normalizedQuery = normalizeSearchText(query);
    const matchedTourIds = (tours as Array<{ tour_id: number; name: string }>)
      .filter((tour) => tour.name && normalizeSearchText(tour.name).length >= 3 && normalizedQuery.includes(normalizeSearchText(tour.name)))
      .map((tour) => Number(tour.tour_id));
    const destinationKey = destination ? normalizeSearchText(destination) : null;
    const matchedDestinationIds = destination === null ? [] : destinations.filter((place) => {
      const name = normalizeSearchText(place.name);
      return destinationKey ? name === destinationKey : name.length >= 3 && normalizedQuery.includes(name);
    }).map((place) => Number(place.destination_id));
    if (destinationKey && !matchedDestinationIds.length) return [];
    if (!needsStructuredSearch && !matchedTourIds.length && !matchedDestinationIds.length) return [];

    const clauses = ["t.status = 'active'"];
    const replacements: Record<string, unknown> = {};
    if (plan.durationDays !== undefined) {
      clauses.push('t.duration_days = :durationDays');
      replacements.durationDays = plan.durationDays;
    }
    if (plan.budgetMax !== undefined) {
      clauses.push(`EXISTS (
        SELECT 1 FROM price_options p
        LEFT JOIN tour_discounts td ON td.tour_id = p.tour_id AND td.is_active = TRUE
        WHERE p.tour_id = t.tour_id
          AND p.option_name ~* 'người lớn|adult'
          AND ROUND(p.price * (1 - LEAST(100, GREATEST(0, COALESCE(td.discount_percent, 0))) / 100.0)) BETWEEN 1 AND :budgetMax
      )`);
      replacements.budgetMax = plan.budgetMax;
    }
    if (matchedTourIds.length) {
      clauses.push('t.tour_id IN (:matchedTourIds)');
      replacements.matchedTourIds = matchedTourIds;
    }
    if (matchedDestinationIds.length) {
      clauses.push(`EXISTS (
        SELECT 1 FROM tour_destinations link
        WHERE link.tour_id = t.tour_id AND link.destination_id IN (:matchedDestinationIds)
      )`);
      replacements.matchedDestinationIds = matchedDestinationIds;
    }
    const rows = await this.sequelize.query<{ tour_id: number }>(
      `SELECT t.tour_id FROM tours t WHERE ${clauses.join(' AND ')} LIMIT 30`,
      { replacements, type: QueryTypes.SELECT },
    );
    return rows.map((row) => Number(row.tour_id)).filter((id) => Number.isInteger(id) && id > 0);
  }

  private async getCatalogNames() {
    if (this.catalogNameCache && this.catalogNameCache.expiresAt > Date.now()) return this.catalogNameCache;
    const [tours, destinations] = await Promise.all([
      this.tourModel.findAll({ where: { status: 'active' }, attributes: ['tour_id', 'name'], raw: true }),
      this.destinationModel.findAll({ attributes: ['destination_id', 'name'], raw: true }),
    ]);
    this.catalogNameCache = {
      expiresAt: Date.now() + 60_000,
      tours: tours as unknown as Array<{ tour_id: number; name: string }>,
      destinations: destinations as unknown as Array<{ destination_id: number; name: string }>,
    };
    return this.catalogNameCache;
  }

  private searchTourCandidates(tourIds: number[], embedding: string) {
    return this.sequelize.query<RetrievedKnowledgeChunk>(
      `SELECT chunk_id, document_id, content, metadata,
              (1 - (embedding <=> CAST(:embedding AS vector)))::float AS similarity,
              0::float AS keyword_score
       FROM knowledge_chunks
       WHERE metadata->>'tour_id' IN (:tourIds)
       ORDER BY embedding <=> CAST(:embedding AS vector)
       LIMIT 36`,
      { replacements: { embedding, tourIds: tourIds.map(String) }, type: QueryTypes.SELECT },
    );
  }

  async listDocuments() {
    await this.assertTablesReady();
    return this.sequelize.query(
      `SELECT d.document_id, d.document_type, d.source_id, d.title, d.source_updated_at, d.synced_at,
              COUNT(c.chunk_id)::integer AS chunk_count
       FROM knowledge_documents d
       LEFT JOIN knowledge_chunks c ON c.document_id = d.document_id
       GROUP BY d.document_id
       ORDER BY d.document_type, d.title`,
      { type: QueryTypes.SELECT },
    );
  }

  async getDocument(id: number) {
    await this.assertTablesReady();
    const [document] = await this.sequelize.query(
      `SELECT d.document_id, d.document_type, d.source_id, d.title, d.source_updated_at, d.synced_at,
              COUNT(c.chunk_id)::integer AS chunk_count
       FROM knowledge_documents d
       LEFT JOIN knowledge_chunks c ON c.document_id = d.document_id
       WHERE d.document_id = :id
       GROUP BY d.document_id`,
      { replacements: { id }, type: QueryTypes.SELECT },
    );
    if (!document) throw new NotFoundException('Không tìm thấy tài liệu Knowledge Base.');
    return document;
  }

  async deleteDocument(id: number) {
    await this.assertTablesReady();
    const [deleted] = await this.sequelize.query(
      'DELETE FROM knowledge_documents WHERE document_id = :id RETURNING document_id',
      { replacements: { id }, type: QueryTypes.SELECT },
    );
    if (!deleted) throw new NotFoundException('Không tìm thấy tài liệu Knowledge Base.');
    return { deleted: true, document_id: id };
  }

  private async collectDocuments(): Promise<KnowledgeDocumentInput[]> {
    const [tours, destinations, blogs] = await Promise.all([
      this.tourModel.findAll({
        where: { status: 'active' },
        include: [
          { model: Destination, through: { attributes: [] } },
          TourType,
          { model: TourImage, as: 'images' },
          { model: Itinerary, order: [['day_number', 'ASC']] },
          { model: PriceOption, as: 'price_options' },
        ],
      }),
      this.destinationModel.findAll(),
      this.blogModel.findAll({
        where: { status: BlogStatus.Published },
        include: [
          { model: Categories, attributes: ['categories_id', 'name', 'slug'], through: { attributes: [] } },
          { model: Tags, attributes: ['tag_id', 'name', 'slug'], through: { attributes: [] } },
        ],
      }),
    ]);

    const docs: KnowledgeDocumentInput[] = [];
    for (const row of tours) {
      const tour = row.toJSON() as any;
      const destinationsText = (tour.destinations || []).map((item: any) => item.name).join(', ');
      const itinerary = (tour.itineraries || []).sort((a: any, b: any) => a.day_number - b.day_number)
        .map((item: any) => `Ngày ${item.day_number}: ${item.title}. ${item.description}`).join('\n');
      const content = [
        `Tour: ${tour.name}`,
        `Mô tả: ${tour.description || ''}`,
        `Điểm đến: ${destinationsText || 'Chưa cập nhật'}`,
        `Loại tour: ${tour.tourType?.name || 'Chưa cập nhật'}`,
        `Thời lượng: ${tour.duration_days} ngày`,
        `Hành trình: ${tour.journey || 'Chưa cập nhật'}`,
        `Lịch trình:\n${itinerary || 'Chưa cập nhật'}`,
      ].join('\n\n');
      docs.push({
        document_type: 'tour', source_id: tour.tour_id, title: tour.name, content,
        source_updated_at: tour.updated_at || tour.created_at || null,
        metadata: { tour_id: tour.tour_id, slug: tour.slug, destinations: (tour.destinations || []).map((item: any) => ({ destination_id: item.destination_id, name: item.name, slug: item.slug })) },
      });
    }

    for (const row of destinations) {
      const destination = row.toJSON() as any;
      docs.push({
        document_type: 'destination', source_id: destination.destination_id,
        title: destination.name,
        content: `Điểm đến: ${destination.name}\nMô tả: ${destination.description || ''}`,
        source_updated_at: null,
        metadata: { destination_id: destination.destination_id, slug: destination.slug },
      });
    }

    for (const row of blogs) {
      const blog = row.toJSON() as any;
      docs.push({
        document_type: 'blog', source_id: blog.post_id, title: blog.title,
        content: `Bài viết: ${blog.title}\nMô tả: ${blog.excerpt || ''}\nNội dung:\n${blog.content || ''}\nDanh mục: ${(blog.categories || []).map((item: any) => item.name).join(', ')}\nTag: ${(blog.tags || []).map((item: any) => item.name).join(', ')}`,
        source_updated_at: blog.updated_at || blog.published_at || null,
        metadata: { post_id: blog.post_id, slug: blog.slug, categories: (blog.categories || []).map((item: any) => item.name) },
      });
    }
    return docs.filter((doc) => doc.content.replace(/\s/g, '').length > 0);
  }

  private chunkText(text: string): string[] {
    const normalized = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim();
    const paragraphs = normalized.split(/\n{2,}/).map((part) => part.trim()).filter(Boolean);
    const chunks: string[] = [];
    let current = '';
    for (const paragraph of paragraphs) {
      let remaining = paragraph;
      while (remaining.length > this.maxChunkChars) {
        const boundary = remaining.lastIndexOf(' ', this.maxChunkChars);
        const cutAt = boundary > this.maxChunkChars * 0.6 ? boundary : this.maxChunkChars;
        const piece = remaining.slice(0, cutAt).trim();
        if (current) chunks.push(current);
        chunks.push(piece);
        remaining = remaining.slice(Math.max(0, cutAt - this.overlapChars)).trim();
        current = '';
      }
      if ((current + '\n\n' + remaining).length > this.maxChunkChars && current) {
        chunks.push(current);
        current = current.slice(-this.overlapChars);
      }
      current = current ? `${current}\n\n${remaining}` : remaining;
    }
    if (current) chunks.push(current);
    return chunks;
  }

  private sha256(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private async assertTablesReady() {
    try {
      await this.sequelize.query('SELECT 1 FROM knowledge_chunks LIMIT 1');
    } catch (error) {
      this.logger.error('RAG tables are missing. Run src/backend/sql/001-ai-rag.sql first.');
      throw new ServiceUnavailableException('Knowledge Base chưa được khởi tạo. Hãy chạy script SQL RAG trên PostgreSQL.');
    }
  }
}
