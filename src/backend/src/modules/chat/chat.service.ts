import { Inject, Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { createHash, randomBytes } from 'crypto';
import { ChatConversation } from '../../models/ChatModel/chat-conversation.model';
import { ChatMessage } from '../../models/ChatModel/chat-message.model';
import { Destination } from '../../models/TourModel/destination.model';
import { Itinerary } from '../../models/TourModel/itinerary.model';
import { PriceOption } from '../../models/TourModel/price.model.';
import { Tour } from '../../models/TourModel/tour.model';
import { TourDiscount } from '../../models/TourModel/tour_discount.model';
import { TourImage } from '../../models/TourModel/tour_image.model';
import { TourType } from '../../models/TourModel/tour_types.model';
import { AI_PROVIDER } from '../ai/ai-provider.interface';
import type { AiProvider } from '../ai/ai-provider.interface';
import { KnowledgeService, RetrievedKnowledgeChunk } from '../knowledge/knowledge.service';
import { Observable } from 'rxjs';
import { Op } from 'sequelize';
import { analyzeTravelQuery, normalizeSearchText, rewriteFollowUpQuery } from '../knowledge/rag-query.util';
import { buildTravelAssistantPrompt } from './travel-assistant.prompt';
import { answerParagraphKey, isInternalStateParagraph } from './chat-text.util';
import {
  decideTravelChatAction,
  extractTravelContext,
  getPerPersonBudget,
} from './travel-context.util';
import type { DiscoveryField } from './travel-context.util';
import {
  clarificationModel,
  confirmTravelNeeds,
  discoveryReply,
  noTourReply,
  readClarification,
  unavailableReply,
} from './travel-response.util';
import type { LocalReply } from './travel-response.util';

@Injectable()
export class ChatService {
  constructor(
    @InjectModel(ChatConversation) private readonly conversationModel: typeof ChatConversation,
    @InjectModel(ChatMessage) private readonly messageModel: typeof ChatMessage,
    @InjectModel(Tour) private readonly tourModel: typeof Tour,
    private readonly knowledge: KnowledgeService,
    @Inject(AI_PROVIDER) private readonly ai: AiProvider,
  ) {}

  async createConversation(userId?: number, requestedTitle?: string, existingGuestToken?: string) {
    let guestToken: string | undefined;
    if (!userId) {
      const guestOwner = this.guestOwner(existingGuestToken);
      const hasGuestHistory = guestOwner && await this.conversationModel.findOne({
        where: guestOwner,
        attributes: ['conversation_id'],
      });
      guestToken = hasGuestHistory ? existingGuestToken : randomBytes(32).toString('hex');
    }
    const conversation = await this.conversationModel.create({
      user_id: userId || null,
      guest_token_hash: guestToken ? this.hash(guestToken) : null,
      title: requestedTitle?.trim() || 'Cuộc trò chuyện mới',
    } as any);
    return { conversation: { conversation_id: conversation.conversation_id, title: conversation.title }, guest_token: guestToken };
  }

  async listConversations(userId?: number, guestToken?: string) {
    const attributes: Array<keyof ChatConversation> = ['conversation_id', 'title', 'created_at', 'updated_at'];
    const owned = userId
      ? await this.conversationModel.findAll({ where: { user_id: userId }, attributes, order: [['updated_at', 'DESC']], limit: 50 })
      : [];
    const guestOwner = this.guestOwner(guestToken);
    const guest = guestOwner
      ? await this.conversationModel.findAll({ where: guestOwner, attributes, order: [['updated_at', 'DESC']], limit: 20 })
      : [];
    return [...owned, ...guest].sort((a, b) => b.updated_at.getTime() - a.updated_at.getTime());
  }

  async getConversation(id: number, userId?: number, guestToken?: string) {
    const conversation = await this.getOwnedConversation(id, userId, guestToken);
    const messages = await this.messageModel.findAll({
      where: { conversation_id: conversation.conversation_id },
      attributes: ['message_id', 'role', 'content', 'sources', 'tour_cards', 'created_at'],
      order: [['created_at', 'ASC'], ['message_id', 'ASC']],
      limit: 100,
    });
    return { conversation: { conversation_id: conversation.conversation_id, title: conversation.title }, messages };
  }

  async deleteConversation(id: number, userId?: number, guestToken?: string) {
    const conversation = await this.getOwnedConversation(id, userId, guestToken);
    await conversation.destroy();
    return { deleted: true };
  }

  streamMessage(id: number, question: string, userId?: number, guestToken?: string) {
    const service = this;
    return new Observable<any>((subscriber) => {
      let cancelled = false;
      void (async () => {
        try {
          const conversation = await service.getOwnedConversation(id, userId, guestToken);
          const text = question.trim();
          const savedQuestion = await service.messageModel.create({ conversation_id: id, role: 'user', content: text, sources: [] } as any);
          if (conversation.title === 'Cuộc trò chuyện mới') {
            await conversation.update({ title: text.slice(0, 70) });
          } else {
            await conversation.update({ updated_at: new Date() });
          }

          const emit = (type: string, data: object) => {
            if (!cancelled) subscriber.next({ type, data });
          };
          const emitDelta = (content: string) => emit('delta', { content });
          let grounded: Awaited<ReturnType<ChatService['buildGroundedContext']>> | undefined;
          const publishReply = async (reply: LocalReply, model?: string, wasStreamed = false) => {
            const sources = grounded?.sources || [];
            const tours = grounded?.tours || [];
            await service.messageModel.create({
              conversation_id: id, role: 'assistant', content: reply.message, sources, tour_cards: tours, model,
            } as any);
            if (!wasStreamed) emitDelta(reply.message);
            emit('complete', { answer: reply.message, sources, tours, quick_replies: reply.quickReplies || [] });
            if (!cancelled) subscriber.complete();
          };

          emit('status', { status: 'understanding' });
          const historyRows = await service.messageModel.findAll({
            where: { conversation_id: id }, order: [['created_at', 'DESC'], ['message_id', 'DESC']], limit: 101,
          });
          const priorRows = historyRows.reverse().filter((row) => row.message_id !== savedQuestion.message_id);
          const history = service.boundHistory(priorRows
            .filter((row) => row.role !== 'assistant' || !isInternalStateParagraph(row.content))
            .map(({ role, content }) => ({ role, content })).slice(-12), 6000);
          const priorUserMessages: string[] = [];
          const pendingFields: Array<DiscoveryField | undefined> = [];
          let pendingField: DiscoveryField | undefined;
          for (const row of priorRows) {
            if (row.role === 'assistant') {
              pendingField = readClarification(row);
            } else {
              priorUserMessages.push(row.content);
              pendingFields.push(pendingField);
              pendingField = undefined;
            }
          }

          const userMessages = [...priorUserMessages, text];
          const mentions = await service.knowledge.findDestinationMentions(userMessages);
          const currentDestinations = mentions.at(-1) || [];
          const state = extractTravelContext(userMessages, mentions, [...pendingFields, pendingField]);
          const action = decideTravelChatAction({
            message: text,
            priorUserMessages,
            pendingField,
            context: state,
            previousContext: pendingField === 'departure'
              ? extractTravelContext(priorUserMessages, mentions.slice(0, -1), pendingFields)
              : undefined,
            destinationMentioned: currentDestinations.length > 0,
          });

          if (action.type === 'clarify') {
            await publishReply(discoveryReply(action.field, state), clarificationModel(action.field));
            return;
          }
          if (action.type === 'summary') {
            await publishReply(confirmTravelNeeds(state), state.budgetBasis === 'unspecified' ? clarificationModel('budget_basis') : undefined);
            return;
          }

          const purpose = action.type === 'retrieve' ? action.purpose : 'general';
          if (action.type === 'retrieve') {
            emit('status', { status: 'searching' });
            const textKey = normalizeSearchText(text);
            const isRecommendation = purpose === 'recommendation';
            const refersToTour = /\b(tour nay|tour do|tour tren|tour vua roi|tour phia tren|dang hien thi)\b/.test(textKey);
            const refersToMultipleTours = /\b(cac|hai|ba|2|3) tour\b/.test(textKey);
            const referredTours = refersToTour
              ? [...priorRows].reverse().find((row) => row.role === 'assistant' && row.tour_cards?.length)?.tour_cards || []
              : [];
            if (purpose === 'tour_details' && refersToTour && !currentDestinations.length
              && (referredTours.length === 0 || (referredTours.length > 1 && !refersToMultipleTours))) {
              await publishReply(noTourReply(state, purpose, false));
              return;
            }
            const searchQuery = [
              purpose === 'tour_details' && !currentDestinations.length && !referredTours.length ? rewriteFollowUpQuery(text, history) : text,
              isRecommendation ? [state.destination, state.departureLocation, state.companions, ...state.travelStyles].filter(Boolean).join(' ') : '',
              referredTours.slice(0, 3).map((tour: any) => tour.name).filter(Boolean).join('\n'),
            ].filter(Boolean).join('\n');
            const perPersonBudget = isRecommendation ? getPerPersonBudget(state) : null;
            try {
              const chunks = await service.knowledge.search(searchQuery, 6, {
                budgetMax: perPersonBudget,
                durationDays: isRecommendation ? state.durationDays : (purpose === 'tour_details' ? analyzeTravelQuery(text).durationDays ?? null : null),
                destination: isRecommendation ? state.destination : undefined,
              });
              grounded = await service.buildGroundedContext(chunks, perPersonBudget);
            } catch {
              await publishReply(unavailableReply(purpose, false));
              return;
            }
            if ((purpose === 'recommendation' && !grounded.tours.length) || (purpose === 'tour_details' && !grounded.context)) {
              grounded = undefined;
              await publishReply(noTourReply(state, purpose, perPersonBudget !== null));
              return;
            }
            if (grounded.context) emit('sources', { sources: grounded.sources, tours: grounded.tours });
          }

          emit('status', { status: 'answering' });
          const system = buildTravelAssistantPrompt(grounded?.context || '', purpose === 'general' ? undefined : state, purpose);
          let streamed = false;
          const answer = await service.generateReply(system, history, text, (content) => {
            streamed = true;
            emitDelta(content);
          });
          if (answer) {
            await publishReply({ message: answer }, service.ai.modelName, true);
          } else {
            await publishReply(unavailableReply(purpose, Boolean(grounded?.tours.length)), undefined, streamed);
          }
        } catch (error: any) {
          const message = error?.status === 403
            ? 'Bạn không có quyền truy cập cuộc trò chuyện này.'
            : 'Mình chưa xử lý được tin nhắn này. Bạn thử lại sau ít phút nhé.';
          if (!cancelled) subscriber.next({ type: 'chat_error', data: { message } });
          if (!cancelled) subscriber.complete();
        }
      })();
      return () => { cancelled = true; };
    });
  }

  private async generateReply(
    system: string,
    history: Array<{ role: 'user' | 'assistant'; content: string }>,
    question: string,
    emitDelta: (content: string) => void,
  ): Promise<string | undefined> {
    let buffer = '';
    const paragraphs: string[] = [];
    const seen = new Set<string>();
    const publish = (raw: string) => {
      const paragraph = raw.trim();
      const key = answerParagraphKey(paragraph);
      if (!paragraph || seen.has(key) || isInternalStateParagraph(paragraph)) return;
      emitDelta((paragraphs.length ? '\n\n' : '') + paragraph);
      paragraphs.push(paragraph);
      seen.add(key);
    };
    try {
      // Validate whole paragraphs before streaming so labels from internal state never flash in the UI.
      for await (const delta of this.ai.streamAnswer(system, history, question)) {
        const parts = (buffer + delta).split(/\r?\n\s*\r?\n/);
        buffer = parts.pop() || '';
        parts.forEach(publish);
      }
      publish(buffer);
      return paragraphs.join('\n\n') || undefined;
    } catch {
      return undefined;
    }
  }

  private async buildGroundedContext(chunks: RetrievedKnowledgeChunk[], budgetMax: number | null) {
    const tourIds = [...new Set(chunks.map((chunk) => Number(chunk.metadata?.tour_id)).filter((id) => Number.isInteger(id) && id > 0))];
    const tours = tourIds.length ? await this.tourModel.findAll({
      where: { tour_id: tourIds, status: 'active' },
      include: [
        { model: Destination, through: { attributes: [] } },
        TourType,
        { model: Itinerary, order: [['day_number', 'ASC']] },
        { model: PriceOption, as: 'price_options' },
        { model: TourImage, as: 'images' },
        { model: TourDiscount, as: 'discount', required: false },
      ],
    }) : [];
    const tourCards = tours.map((instance) => {
      const tour = instance.toJSON() as any;
      const percent = tour.discount?.is_active ? Math.min(100, Math.max(0, Number(tour.discount.discount_percent))) : 0;
      const priceOptions = (tour.price_options || []).map((option: any) => ({
        label: option.option_name,
        price: Math.round(Number(option.price) * (1 - percent / 100)),
      })).filter((option: { price: number }) => Number.isFinite(option.price));
      return {
        tour_id: tour.tour_id,
        name: tour.name,
        slug: tour.slug,
        image: tour.main_image_url || tour.images?.[0]?.image_url || null,
        duration_days: tour.duration_days,
        destinations: (tour.destinations || []).map((destination: any) => destination.name),
        price_options: priceOptions,
      };
    });
    const eligibleTours = budgetMax === null ? tourCards : tourCards.filter((tour) =>
      tour.price_options.some((option: { label: string; price: number }) => /người lớn|adult/i.test(option.label) && Number.isFinite(option.price) && option.price > 0 && option.price <= budgetMax),
    );
    const toursById = new Map(eligibleTours.map((tour) => [tour.tour_id, tour]));
    const usableChunks = chunks.filter((chunk) => {
      const tourId = Number(chunk.metadata?.tour_id);
      return !Number.isInteger(tourId) || tourId <= 0 || toursById.has(tourId);
    });
    const uniqueSources = [...new Map(usableChunks.map((chunk) => {
      const metadata = chunk.metadata || {};
      const sourceId = Number(metadata.tour_id || metadata.destination_id || metadata.post_id || metadata.source_id);
      const key = `${metadata.document_type || 'source'}:${sourceId}`;
      return [key, { key, type: metadata.document_type || 'source', source_id: sourceId, title: metadata.title || 'Nguồn dữ liệu', similarity: Number(chunk.similarity.toFixed(3)), metadata }];
    })).values()];
    const sources = uniqueSources.map((source: any, index) => {
      const metadata = source.metadata || {};
      const url = source.type === 'tour'
        ? `/trip/${source.source_id}`
        : source.type === 'blog'
          ? `/blogs/${source.source_id}`
          : source.type === 'destination' && metadata.slug
            ? `/destinations/${encodeURIComponent(metadata.slug)}/tours`
            : undefined;
      return { ref: `S${index + 1}`, key: source.key, type: source.type, source_id: source.source_id, title: source.title, similarity: source.similarity, url };
    });
    const sourceRef = new Map(sources.map((source) => [source.key, source.ref]));
    const contextItems: string[] = [];
    const includedTourIds = new Set<number>();
    const includedSourceChunks = new Map<string, number>();
    for (const chunk of usableChunks) {
      const metadata = chunk.metadata || {};
      const sourceId = Number(metadata.tour_id || metadata.destination_id || metadata.post_id || metadata.source_id);
      const type = metadata.document_type || 'source';
      const key = `${type}:${sourceId}`;
      const ref = sourceRef.get(key);
      if (!ref) continue;
      const tourId = Number(metadata.tour_id);
      const tour = Number.isInteger(tourId) ? toursById.get(tourId) : undefined;
      if (tour) {
        if (includedTourIds.has(tourId)) continue;
        includedTourIds.add(tourId);
        const current = tourIds.length ? tours.find((item) => Number((item.toJSON() as any).tour_id) === tourId)?.toJSON() as any : null;
        const prices = tour.price_options.map((option: { label: string; price: number }) =>
          option.label + ': ' + option.price.toLocaleString('vi-VN') + ' VND',
        ).join('; ');
        const itinerary = (current?.itineraries || []).sort((a: any, b: any) => a.day_number - b.day_number)
          .map((item: any) => `Ngày ${item.day_number}: ${item.title}. ${item.description}`).join('\n');
        const destinations = (tour.destinations || []).join(', ');
        contextItems.push([
          `[${ref}] TOUR HIỆN TẠI TỪ DATABASE: ${tour.name}`,
          `Điểm đến: ${destinations || 'Chưa có dữ liệu'}`,
          `Thời lượng: ${tour.duration_days ? `${tour.duration_days} ngày` : 'Chưa có dữ liệu'}`,
          `Mô tả: ${current?.description || 'Chưa có dữ liệu'}`,
          `Hành trình: ${current?.journey || 'Chưa có dữ liệu'}`,
          `Lịch trình: ${itinerary || 'Chưa có dữ liệu'}`,
          `Giá hiện tại từ các lựa chọn giá trong database: ${prices || 'Chưa có dữ liệu giá'}`,
        ].join('\n'));
        continue;
      }
      const count = includedSourceChunks.get(key) || 0;
      if (count >= 2) continue;
      includedSourceChunks.set(key, count + 1);
      contextItems.push(`[${ref}] ${chunk.content}`);
    }
    const boundedContext = this.fitContextBudget(contextItems, 3000);
    const includedRefs = new Set([...boundedContext.matchAll(/\[(S\d+)\]/g)].map((match) => match[1]));
    return {
      context: boundedContext,
      sources: sources.filter((source) => includedRefs.has(source.ref)),
      tours: eligibleTours.filter((tour) => {
        const ref = sourceRef.get('tour:' + tour.tour_id);
        return Boolean(ref && includedRefs.has(ref));
      }).slice(0, 3),
    };
  }

  private boundHistory(history: Array<{ role: 'user' | 'assistant'; content: string }>, maxChars: number) {
    const bounded: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    let used = 0;
    for (const turn of [...history].reverse()) {
      const content = turn.content.slice(-Math.min(turn.content.length, maxChars));
      if (used + content.length > maxChars) break;
      bounded.unshift({ role: turn.role, content });
      used += content.length;
    }
    return bounded;
  }

  private fitContextBudget(items: string[], tokenBudget: number) {
    // Vietnamese text can tokenize more densely than English; 3 characters per token is a conservative cap.
    const maxChars = tokenBudget * 3;
    const selected: string[] = [];
    let used = 0;
    for (const item of items) {
      const separatorSize = selected.length ? 8 : 0;
      const remaining = maxChars - used - separatorSize;
      if (remaining <= 0) break;
      const clipped = item.length <= remaining ? item : item.slice(0, remaining);
      if (clipped.length < 120) break;
      selected.push(clipped);
      used += separatorSize + clipped.length;
      if (clipped.length < item.length) break;
    }
    return selected.join('\n\n---\n\n');
  }

  private async getOwnedConversation(id: number, userId?: number, guestToken?: string) {
    const guestOwner = this.guestOwner(guestToken);
    const owners = [
      ...(userId ? [{ user_id: userId }] : []),
      ...(guestOwner ? [guestOwner] : []),
    ];
    const ownedConversation = owners.length
      ? await this.conversationModel.findOne({ where: { conversation_id: id, [Op.or]: owners } })
      : null;
    if (ownedConversation) return ownedConversation;

    const exists = await this.conversationModel.findByPk(id);
    if (!exists) throw new NotFoundException('Không tìm thấy cuộc trò chuyện.');
    throw new ForbiddenException('Bạn không có quyền truy cập cuộc trò chuyện này.');
  }

  private guestOwner(token?: string) {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
    return { user_id: null, guest_token_hash: this.hash(token) };
  }

  private hash(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

}
