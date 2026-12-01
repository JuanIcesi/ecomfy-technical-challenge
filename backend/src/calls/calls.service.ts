import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AgentStatus,
  CallEventType,
  CallOfferStatus,
  CallStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AgentsService } from '../agents/agents.service';
import { RealtimeService } from '../realtime/realtime.service';
import { RoutingService } from '../routing/routing.service';
import {
  TELEPHONY_PROVIDER,
  TelephonyProvider,
} from '../telephony/telephony-provider.interface';
import { IncomingCallDto } from './dto/incoming-call.dto';
import {
  CallEventResponse,
  CallOfferResponse,
  CallResponse,
  callInclude,
  toCallResponse,
} from './calls.types';

const provider = 'SIMULATED';
const activeCallStatuses: CallStatus[] = [
  CallStatus.ASSIGNED,
  CallStatus.CONNECTED,
];
const cancellableCallStatuses: CallStatus[] = [
  CallStatus.RECEIVED,
  CallStatus.RINGING,
  CallStatus.ASSIGNED,
  CallStatus.CONNECTED,
];

export interface IncomingCallResult {
  duplicate: boolean;
  call: CallResponse;
  offeredAgentIds: string[];
}

@Injectable()
export class CallsService {
  private readonly ringTimeoutMs: number;
  private readonly connectionDelayMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly routing: RoutingService,
    private readonly agentsService: AgentsService,
    private readonly realtime: RealtimeService,
    private readonly config: ConfigService,
    @Inject(TELEPHONY_PROVIDER)
    private readonly telephony: TelephonyProvider,
  ) {
    this.ringTimeoutMs = Number(
      this.config.get<string | number>('CALL_RING_TIMEOUT_MS', 30000),
    );
    this.connectionDelayMs = Number(
      this.config.get<string | number>('SIMULATED_CONNECTION_DELAY_MS', 200),
    );
  }

  async incoming(dto: IncomingCallDto): Promise<IncomingCallResult> {
    const existing = await this.findDuplicate(dto);
    if (existing) {
      return existing;
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const result = await this.prisma.$transaction(
          async (transaction) => {
            const [campaign, product] = await Promise.all([
              transaction.campaign.findUnique({
                where: { id: dto.campaignId },
                select: { id: true, isActive: true },
              }),
              transaction.product.findUnique({
                where: { id: dto.productId },
                select: { id: true, isActive: true },
              }),
            ]);

            if (!campaign?.isActive || !product?.isActive) {
              throw new BadRequestException(
                'Campaign and product must exist and be active',
              );
            }

            const now = new Date();
            const call = await transaction.call.create({
              data: {
                provider,
                externalCallId: dto.externalCallId,
                originNumber: dto.originNumber,
                campaignId: dto.campaignId,
                productId: dto.productId,
                status: CallStatus.RECEIVED,
                receivedAt: now,
              },
            });
            await transaction.webhookEvent.create({
              data: {
                provider,
                externalEventId: dto.externalEventId,
                callId: call.id,
              },
            });
            await transaction.callEvent.create({
              data: {
                callId: call.id,
                type: CallEventType.CALL_RECEIVED,
                metadata: { receivedAt: now.toISOString() },
              },
            });

            const eligibleAgents = await this.routing.findEligibleAgentIds(
              transaction,
              dto.campaignId,
              dto.productId,
            );

            if (eligibleAgents.length === 0) {
              await transaction.call.update({
                where: { id: call.id },
                data: {
                  status: CallStatus.NO_ANSWER,
                  endedAt: now,
                  failureReason: 'NO_ELIGIBLE_AGENTS',
                },
              });
              await transaction.callEvent.create({
                data: {
                  callId: call.id,
                  type: CallEventType.NO_ELIGIBLE_AGENTS,
                },
              });
            } else {
              const expiresAt = new Date(now.getTime() + this.ringTimeoutMs);
              await transaction.callOffer.createMany({
                data: eligibleAgents.map(({ id }) => ({
                  callId: call.id,
                  agentId: id,
                  offeredAt: now,
                })),
              });
              await transaction.call.update({
                where: { id: call.id },
                data: {
                  status: CallStatus.RINGING,
                  ringingAt: now,
                  expiresAt,
                },
              });
              await transaction.callEvent.createMany({
                data: [
                  {
                    callId: call.id,
                    type: CallEventType.AGENTS_MATCHED,
                    metadata: { count: eligibleAgents.length },
                  },
                  {
                    callId: call.id,
                    type: CallEventType.CALL_DISTRIBUTED,
                  },
                ],
              });
            }

            const savedCall = await transaction.call.findUniqueOrThrow({
              where: { id: call.id },
              include: callInclude,
            });

            return {
              call: savedCall,
              agentIds: eligibleAgents.map(({ id }) => id),
            };
          },
          {
            isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
            maxWait: 30000,
            timeout: 30000,
          },
        );

        const incomingResult = {
          duplicate: false,
          call: toCallResponse(result.call),
          offeredAgentIds: result.agentIds,
        };
        await this.notifyIncoming(incomingResult);
        return incomingResult;
      } catch (error) {
        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034' &&
          attempt < 2
        ) {
          continue;
        }

        if (
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2002'
        ) {
          const duplicate = await this.waitForDuplicate(dto);
          if (duplicate) {
            return duplicate;
          }
        }

        throw error;
      }
    }

    throw new ConflictException('Could not register incoming call');
  }

  async findAll(): Promise<CallResponse[]> {
    const calls = await this.prisma.call.findMany({
      include: callInclude,
      orderBy: { receivedAt: 'desc' },
    });
    return calls.map(toCallResponse);
  }

  async findOne(id: string): Promise<CallResponse> {
    const call = await this.prisma.call.findUnique({
      where: { id },
      include: callInclude,
    });
    if (!call) {
      throw new NotFoundException('Call not found');
    }
    return toCallResponse(call);
  }

  async findEvents(callId: string): Promise<CallEventResponse[]> {
    await this.ensureCallExists(callId);
    return this.prisma.callEvent.findMany({
      where: { callId },
      select: {
        id: true,
        callId: true,
        agentId: true,
        type: true,
        metadata: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async findPendingOffers(agentId: string): Promise<CallOfferResponse[]> {
    const now = new Date();
    const offers = await this.prisma.callOffer.findMany({
      where: {
        agentId,
        status: CallOfferStatus.PENDING,
        call: {
          status: CallStatus.RINGING,
          expiresAt: { gt: now },
        },
      },
      include: { call: { include: callInclude } },
      orderBy: { offeredAt: 'asc' },
    });

    return offers.map((offer) => ({
      id: offer.id,
      callId: offer.callId,
      agentId: offer.agentId,
      status: offer.status,
      offeredAt: offer.offeredAt,
      respondedAt: offer.respondedAt,
      call: toCallResponse(offer.call),
    }));
  }

  async findActiveCall(agentId: string): Promise<CallResponse | null> {
    const call = await this.prisma.call.findFirst({
      where: { winnerAgentId: agentId, status: { in: activeCallStatuses } },
      include: callInclude,
    });
    return call ? toCallResponse(call) : null;
  }

  async accept(callId: string, agentId: string): Promise<CallResponse> {
    const call = await this.routing.accept(callId, agentId);
    const offers = await this.prisma.callOffer.findMany({
      where: { callId },
      select: { id: true, callId: true, agentId: true, status: true },
    });
    for (const offer of offers) {
      this.realtime.emitToAgent(offer.agentId, 'offer:updated', offer);
    }
    await this.notifyCallChanged(call, offers.map(({ agentId: id }) => id));
    return call;
  }

  async reject(callId: string, agentId: string): Promise<CallResponse> {
    const result = await this.prisma.$transaction(async (transaction) => {
      await this.lockCall(transaction, callId);
      const call = await transaction.call.findUnique({ where: { id: callId } });
      if (!call) {
        throw new NotFoundException('Call not found');
      }
      if (
        call.status !== CallStatus.RINGING ||
        !call.expiresAt ||
        call.expiresAt <= new Date()
      ) {
        throw new ConflictException('Call is no longer available');
      }

      const offer = await transaction.callOffer.findUnique({
        where: { callId_agentId: { callId, agentId } },
      });
      if (!offer || offer.status !== CallOfferStatus.PENDING) {
        throw new ConflictException('Pending offer not found');
      }

      const now = new Date();
      await transaction.callOffer.update({
        where: { id: offer.id },
        data: { status: CallOfferStatus.REJECTED, respondedAt: now },
      });
      await transaction.callEvent.create({
        data: { callId, agentId, type: CallEventType.CALL_REJECTED },
      });

      const pendingOffers = await transaction.callOffer.count({
        where: { callId, status: CallOfferStatus.PENDING },
      });
      if (pendingOffers === 0) {
        await transaction.call.update({
          where: { id: callId },
          data: {
            status: CallStatus.NO_ANSWER,
            endedAt: now,
            failureReason: 'ALL_OFFERS_REJECTED',
          },
        });
      }

      return transaction.call.findUniqueOrThrow({
        where: { id: callId },
        include: callInclude,
      });
    });

    const call = toCallResponse(result);
    const offer = await this.prisma.callOffer.findUnique({
      where: { callId_agentId: { callId, agentId } },
      select: { id: true, callId: true, agentId: true, status: true },
    });
    if (offer) {
      this.realtime.emitToAgent(agentId, 'offer:updated', offer);
    }
    await this.notifyCallChanged(call, [agentId]);
    return call;
  }

  async cancel(callId: string): Promise<CallResponse> {
    const result = await this.prisma.$transaction(async (transaction) => {
      await this.lockCall(transaction, callId);
      const call = await transaction.call.findUnique({ where: { id: callId } });
      if (!call) {
        throw new NotFoundException('Call not found');
      }
      if (!cancellableCallStatuses.includes(call.status)) {
        throw new ConflictException('Call is already terminal');
      }

      const now = new Date();
      const completed = call.status === CallStatus.CONNECTED;
      await transaction.call.update({
        where: { id: callId },
        data: {
          status: completed ? CallStatus.COMPLETED : CallStatus.CANCELED,
          endedAt: now,
        },
      });
      await transaction.callOffer.updateMany({
        where: { callId, status: CallOfferStatus.PENDING },
        data: { status: CallOfferStatus.CANCELED, respondedAt: now },
      });
      await transaction.callEvent.create({
        data: {
          callId,
          agentId: call.winnerAgentId,
          type: completed
            ? CallEventType.CALL_COMPLETED
            : CallEventType.CALL_CANCELED,
        },
      });
      if (call.winnerAgentId) {
        await this.releaseAgent(transaction, call.winnerAgentId);
      }

      return transaction.call.findUniqueOrThrow({
        where: { id: callId },
        include: callInclude,
      });
    });

    await this.telephony.cancel(callId);
    const call = toCallResponse(result);
    await this.notifyOffers(callId);
    await this.notifyCallChanged(
      call,
      result.winnerAgentId ? [result.winnerAgentId] : [],
    );
    return call;
  }

  async end(callId: string, agentId: string): Promise<CallResponse> {
    const result = await this.prisma.$transaction(async (transaction) => {
      await this.lockCall(transaction, callId);
      const call = await transaction.call.findUnique({ where: { id: callId } });
      if (!call) {
        throw new NotFoundException('Call not found');
      }
      if (
        call.winnerAgentId !== agentId ||
        !activeCallStatuses.includes(call.status)
      ) {
        throw new ConflictException('Agent does not own an active call');
      }

      const now = new Date();
      const completed = call.status === CallStatus.CONNECTED;
      await transaction.call.update({
        where: { id: callId },
        data: {
          status: completed ? CallStatus.COMPLETED : CallStatus.CANCELED,
          endedAt: now,
        },
      });
      await transaction.callEvent.create({
        data: {
          callId,
          agentId,
          type: completed
            ? CallEventType.CALL_COMPLETED
            : CallEventType.CALL_CANCELED,
        },
      });
      await this.releaseAgent(transaction, agentId);

      return transaction.call.findUniqueOrThrow({
        where: { id: callId },
        include: callInclude,
      });
    });

    await this.telephony.end(callId);
    const call = toCallResponse(result);
    await this.notifyCallChanged(call, [agentId]);
    return call;
  }

  async processExpiredCalls(): Promise<void> {
    const expired = await this.prisma.call.findMany({
      where: {
        status: CallStatus.RINGING,
        expiresAt: { lte: new Date() },
      },
      select: { id: true },
    });

    for (const { id } of expired) {
      await this.prisma.$transaction(async (transaction) => {
        await this.lockCall(transaction, id);
        const call = await transaction.call.findUnique({ where: { id } });
        const now = new Date();
        if (
          !call ||
          call.status !== CallStatus.RINGING ||
          !call.expiresAt ||
          call.expiresAt > now
        ) {
          return;
        }
        await transaction.call.update({
          where: { id },
          data: {
            status: CallStatus.NO_ANSWER,
            endedAt: now,
            failureReason: 'RING_TIMEOUT',
          },
        });
        await transaction.callOffer.updateMany({
          where: { callId: id, status: CallOfferStatus.PENDING },
          data: { status: CallOfferStatus.EXPIRED, respondedAt: now },
        });
        await transaction.callEvent.create({
          data: { callId: id, type: CallEventType.CALL_EXPIRED },
        });
      });
      this.realtime.emitCallUpdated(await this.findOne(id));
      await this.notifyOffers(id);
      this.realtime.emitMetricsChanged();
    }
  }

  async processPendingConnections(): Promise<void> {
    const threshold = new Date(Date.now() - this.connectionDelayMs);
    const pending = await this.prisma.call.findMany({
      where: { status: CallStatus.ASSIGNED, assignedAt: { lte: threshold } },
      select: { id: true, winnerAgentId: true },
    });

    for (const call of pending) {
      if (!call.winnerAgentId) {
        continue;
      }
      try {
        await this.telephony.connect(call.id, call.winnerAgentId);
        await this.prisma.$transaction(async (transaction) => {
          await this.lockCall(transaction, call.id);
          const current = await transaction.call.findUnique({
            where: { id: call.id },
          });
          if (current?.status !== CallStatus.ASSIGNED) {
            return;
          }
          const connectedAt = new Date();
          await transaction.call.update({
            where: { id: call.id },
            data: { status: CallStatus.CONNECTED, connectedAt },
          });
          await transaction.callEvent.create({
            data: {
              callId: call.id,
              agentId: call.winnerAgentId,
              type: CallEventType.CALL_CONNECTED,
            },
          });
        });
        await this.notifyCallChanged(await this.findOne(call.id), [call.winnerAgentId]);
      } catch {
        await this.failConnection(call.id, call.winnerAgentId);
        await this.notifyCallChanged(await this.findOne(call.id), [call.winnerAgentId]);
      }
    }
  }

  private async failConnection(callId: string, agentId: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await this.lockCall(transaction, callId);
      const call = await transaction.call.findUnique({ where: { id: callId } });
      if (call?.status !== CallStatus.ASSIGNED) {
        return;
      }
      await transaction.call.update({
        where: { id: callId },
        data: {
          status: CallStatus.FAILED,
          endedAt: new Date(),
          failureReason: 'SIMULATED_CONNECTION_FAILED',
        },
      });
      await transaction.callEvent.create({
        data: { callId, agentId, type: CallEventType.CALL_FAILED },
      });
      await this.releaseAgent(transaction, agentId);
    });
  }

  private async releaseAgent(
    transaction: Prisma.TransactionClient,
    agentId: string,
  ): Promise<void> {
    await transaction.$queryRaw(
      Prisma.sql`SELECT id FROM "Agent" WHERE id = ${agentId}::uuid FOR UPDATE`,
    );
    const agent = await transaction.agent.findUniqueOrThrow({
      where: { id: agentId },
      select: { isConnected: true },
    });
    const activeCalls = await transaction.call.count({
      where: { winnerAgentId: agentId, status: { in: activeCallStatuses } },
    });
    if (activeCalls === 0) {
      await transaction.agent.update({
        where: { id: agentId },
        data: {
          status: agent.isConnected
            ? AgentStatus.AVAILABLE
            : AgentStatus.OFFLINE,
        },
      });
    }
  }

  private lockCall(
    transaction: Prisma.TransactionClient,
    callId: string,
  ): Promise<unknown> {
    return transaction.$queryRaw(
      Prisma.sql`SELECT id FROM "Call" WHERE id = ${callId}::uuid FOR UPDATE`,
    );
  }

  private async ensureCallExists(id: string): Promise<void> {
    const call = await this.prisma.call.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!call) {
      throw new NotFoundException('Call not found');
    }
  }

  private async findDuplicate(
    dto: IncomingCallDto,
  ): Promise<IncomingCallResult | null> {
    const webhook = await this.prisma.webhookEvent.findUnique({
      where: {
        provider_externalEventId: {
          provider,
          externalEventId: dto.externalEventId,
        },
      },
      select: { callId: true },
    });
    const call = webhook
      ? await this.prisma.call.findUnique({
          where: { id: webhook.callId },
          include: callInclude,
        })
      : await this.prisma.call.findUnique({
          where: {
            provider_externalCallId: {
              provider,
              externalCallId: dto.externalCallId,
            },
          },
          include: callInclude,
        });

    if (!call) {
      return null;
    }

    if (!webhook) {
      await this.prisma.webhookEvent.upsert({
        where: {
          provider_externalEventId: {
            provider,
            externalEventId: dto.externalEventId,
          },
        },
        update: {},
        create: {
          provider,
          externalEventId: dto.externalEventId,
          callId: call.id,
        },
      });
    }

    return { duplicate: true, call: toCallResponse(call), offeredAgentIds: [] };
  }

  private async waitForDuplicate(
    dto: IncomingCallDto,
  ): Promise<IncomingCallResult | null> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const duplicate = await this.findDuplicate(dto);
      if (duplicate) {
        return duplicate;
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return null;
  }

  private async notifyIncoming(result: IncomingCallResult): Promise<void> {
    for (const agentId of result.offeredAgentIds) {
      const offers = await this.findPendingOffers(agentId);
      const offer = offers.find(({ callId }) => callId === result.call.id);
      if (offer) {
        this.realtime.emitToAgent(agentId, 'call:offered', offer);
      }
    }
    this.realtime.emitCallUpdated(result.call);
    this.realtime.emitMetricsChanged();
  }

  private async notifyCallChanged(
    call: CallResponse,
    agentIds: string[],
  ): Promise<void> {
    this.realtime.emitCallUpdated(call);
    this.realtime.emitMetricsChanged();
    for (const agentId of [...new Set(agentIds)]) {
      try {
        this.realtime.emitAgentUpdated(
          agentId,
          await this.agentsService.findOne(agentId),
        );
      } catch {
        continue;
      }
    }
  }

  private async notifyOffers(callId: string): Promise<void> {
    const offers = await this.prisma.callOffer.findMany({
      where: { callId },
      select: { id: true, callId: true, agentId: true, status: true },
    });
    for (const offer of offers) {
      this.realtime.emitToAgent(offer.agentId, 'offer:updated', offer);
    }
  }
}
