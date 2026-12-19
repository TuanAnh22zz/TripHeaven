import {
  BadRequestException,
  ConflictException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op, Transaction } from 'sequelize';
import {
  AiTourConversation,
  AiTourMessage,
} from '../../models/AiTourModel/ai-tour-conversation.model';
import { Destination } from '../../models/TourModel/destination.model';
import { AiTourService } from './ai-tour.service';
import { AiTourConversationAgent } from './ai-tour-conversation-agent';
import {
  inspectDraft,
  mergeDraft,
  questions,
} from './ai-tour-conversation.contract';
import type { TripDraft } from './ai-tour-conversation.contract';
import { intValue, object, textValue } from './ai-tour.contract';
import { redactContact } from './ai-tour-agents';

const suggestions: Partial<Record<keyof typeof questions, string[]>> = {
  destinations: ['Bạn gợi ý điểm đến giúp mình'],
  budgetBasis: ['Ngân sách cho cả nhóm', 'Ngân sách mỗi người'],
  transport: [
    'Đi bằng máy bay',
    'Đi bằng xe riêng',
    'Đi bằng tàu hỏa',
    'Đi bằng xe khách',
    'Bạn gợi ý phương tiện giúp mình',
  ],
  lodging: ['Có, mình cần chỗ lưu trú', 'Không cần chỗ lưu trú'],
};
const turnLimit = 30;
function redactDraft(draft: TripDraft): TripDraft {
  return JSON.parse(
    JSON.stringify(draft, (_key, value) =>
      typeof value === 'string' ? redactContact(value) : value,
    ),
  );
}

@Injectable()
export class AiTourConversationService {
  constructor(
    @InjectModel(AiTourConversation)
    private readonly conversations: typeof AiTourConversation,
    @InjectModel(AiTourMessage) private readonly messages: typeof AiTourMessage,
    @InjectModel(Destination) private readonly destinations: typeof Destination,
    private readonly tours: AiTourService,
    private readonly agent: AiTourConversationAgent,
  ) {}

  private get db() {
    return this.conversations.sequelize!;
  }

  private async owned(userId: number, id: string, transaction?: Transaction) {
    const row = await this.conversations.findOne({
      where: { id, userId },
      transaction,
      lock: transaction?.LOCK.UPDATE,
    });
    if (!row) throw new NotFoundException('Không tìm thấy hội thoại.');
    return row;
  }

  private async listMessages(id: string, transaction?: Transaction) {
    return this.messages.findAll({
      where: { conversationId: id },
      order: [['position', 'ASC']],
      transaction,
    });
  }

  private publicState(row: AiTourConversation, messages: AiTourMessage[]) {
    const check = inspectDraft(row.draft, this.tours.configuration());
    const prompt =
      check.issue || (check.missing[0] ? questions[check.missing[0]] : null);
    return {
      id: row.id,
      version: row.version,
      draft: row.draft,
      jobId: row.jobId,
      ready: Boolean(check.request) && !row.jobId,
      request: check.request,
      missingFields: check.missing,
      prompt,
      suggestions: suggestions[check.missing[0]] ?? [],
      messages: messages.map(({ id, role, content }) => ({
        id,
        role,
        content,
      })),
    };
  }

  async create(userId: number, input: unknown) {
    const data = object(input ?? {});
    const draft = redactDraft(mergeDraft({}, data.draft ?? {}));
    await this.validateDestinations(draft);
    const row = await this.db.transaction(async (transaction) => {
      await this.lockAccount(userId, transaction);
      const count = await this.conversations.count({
        where: {
          userId,
          createdAt: { [Op.gte]: new Date(Date.now() - 86400000) },
        },
        transaction,
      });
      if (count >= 12)
        throw new HttpException('Bạn đã mở đủ số hội thoại trong ngày.', 429);
      return this.conversations.create({ userId, draft }, { transaction });
    });
    return this.publicState(row, []);
  }

  async latest(userId: number) {
    const row = await this.conversations.findOne({
      where: { userId, jobId: null },
      order: [['updatedAt', 'DESC']],
    });
    return row ? this.publicState(row, await this.listMessages(row.id)) : null;
  }

  async get(userId: number, id: string) {
    return this.db.transaction(async (transaction) => {
      const row = await this.owned(userId, id, transaction);
      return this.publicState(row, await this.listMessages(id, transaction));
    });
  }

  private version(data: Record<string, unknown>) {
    return intValue(data.version, 'Phiên bản', 1, 2147483646);
  }

  private editable(row: AiTourConversation, version: number) {
    if (
      row.jobId ||
      row.version !== version ||
      (row.pendingUntil && row.pendingUntil.getTime() > Date.now())
    ) {
      throw new ConflictException(
        'Hội thoại đã thay đổi, đang xử lý hoặc đã tạo tour. Vui lòng tải lại.',
      );
    }
  }

  private async lockAccount(userId: number, transaction: Transaction) {
    await this.db.query('SELECT pg_advisory_xact_lock(54131, :userId)', {
      replacements: { userId },
      transaction,
    });
  }

  private async validateDestinations(draft: TripDraft) {
    const ids = draft.destinationIds;
    if (!ids?.length) return;
    const count = await this.destinations.count({
      where: { destination_id: ids },
    });
    if (count !== ids.length)
      throw new BadRequestException(
        'Có điểm đến không thuộc danh mục TripHeaven.',
      );
  }

  async patch(userId: number, id: string, input: unknown) {
    const data = object(input);
    return this.db.transaction(async (transaction) => {
      const row = await this.owned(userId, id, transaction);
      this.editable(row, this.version(data));
      const draft = redactDraft(mergeDraft(row.draft, data.draft));
      await this.validateDestinations(draft);
      await row.update({ draft, version: row.version + 1 }, { transaction });
      return this.publicState(row, await this.listMessages(id, transaction));
    });
  }

  async send(userId: number, id: string, requestId: string, input: unknown) {
    const data = object(input);
    const content = redactContact(
      textValue(data.message, 'Tin nhắn', 1200, true),
    );
    const version = this.version(data);
    const claim = await this.db.transaction(async (transaction) => {
      await this.lockAccount(userId, transaction);
      const row = await this.owned(userId, id, transaction);
      const history = await this.listMessages(id, transaction);
      const previous = history.find((message) => message.id === requestId);
      if (previous) {
        if (previous.content !== content || previous.role !== 'user')
          throw new ConflictException('Mã tin nhắn đã được sử dụng.');
        return { state: this.publicState(row, history) };
      }
      this.editable(row, version);
      if (history.length >= turnLimit * 2)
        throw new HttpException('Hội thoại đã đạt giới hạn tin nhắn.', 429);
      const pending = await this.conversations.count({
        where: { userId, pendingUntil: { [Op.gt]: new Date() } },
        transaction,
      });
      if (pending)
        throw new ConflictException('Bạn đang có một tin nhắn được xử lý.');
      await row.update(
        { pendingKey: requestId, pendingUntil: new Date(Date.now() + 120000) },
        { transaction },
      );
      return {
        draft: row.draft,
        history: history.map(({ role, content: text }) => ({
          role,
          content: text,
        })),
      };
    });
    if (claim.state) return claim.state;

    try {
      const catalog = (
        await this.destinations.findAll({
          attributes: ['destination_id', 'name'],
          order: [['destination_id', 'ASC']],
          limit: 200,
          raw: true,
        })
      ).map((row) => ({ id: row.destination_id, name: row.name }));
      const turn = await this.agent
        .turn(claim.draft!, content, claim.history!, catalog)
        .catch(() => {
          throw new ServiceUnavailableException(
            'Trợ lý chưa xử lý được tin nhắn. Bạn có thể gửi lại hoặc chỉnh thông tin trực tiếp.',
          );
        });
      const draft = redactDraft(turn.draft);
      const check = inspectDraft(draft, this.tours.configuration());
      const reply =
        check.issue ||
        turn.reply ||
        (check.missing[0]
          ? questions[check.missing[0]]
          : 'Bạn xem lại tóm tắt rồi xác nhận để mình lên lịch trình nhé.');
      return await this.db.transaction(async (transaction) => {
        const row = await this.owned(userId, id, transaction);
        if (
          row.pendingKey !== requestId ||
          row.version !== version ||
          row.jobId
        )
          throw new ConflictException('Hội thoại đã thay đổi.');
        await this.messages.bulkCreate(
          [
            {
              id: requestId,
              conversationId: id,
              position: version * 2,
              role: 'user',
              content,
            },
            {
              conversationId: id,
              position: version * 2 + 1,
              role: 'assistant',
              content: reply,
            },
          ],
          { transaction },
        );
        await row.update(
          { draft, version: version + 1, pendingKey: null, pendingUntil: null },
          { transaction },
        );
        return this.publicState(row, await this.listMessages(id, transaction));
      });
    } catch (error) {
      await this.conversations.update(
        { pendingKey: null, pendingUntil: null },
        { where: { id, userId, version, pendingKey: requestId } },
      );
      throw error;
    }
  }

  async confirm(userId: number, id: string, input: unknown) {
    const data = object(input);
    if (data.confirmed !== true)
      throw new BadRequestException(
        'Bạn cần xác nhận tóm tắt trước khi tạo tour.',
      );
    const version = this.version(data);
    return this.db.transaction(async (transaction) => {
      const row = await this.owned(userId, id, transaction);
      if (row.jobId) {
        if (version !== row.version - 1)
          throw new ConflictException('Phiên bản đã xác nhận không khớp.');
        return { jobId: row.jobId };
      }
      this.editable(row, version);
      const check = inspectDraft(row.draft, this.tours.configuration());
      if (!check.request)
        throw new BadRequestException(
          check.issue || 'Chuyến đi còn thiếu thông tin bắt buộc.',
        );
      const job = await this.tours.generate(
        userId,
        row.id,
        check.request,
        transaction,
      );
      await row.update(
        { jobId: job.id, version: row.version + 1 },
        { transaction },
      );
      return { jobId: job.id };
    });
  }

  async remove(userId: number, id: string) {
    const removed = await this.conversations.destroy({ where: { id, userId } });
    if (!removed) throw new NotFoundException('Không tìm thấy hội thoại.');
  }
}
