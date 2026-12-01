import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AgentStatus,
  CallEventType,
  CallOfferStatus,
  CallStatus,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CallResponse, callInclude, toCallResponse } from '../calls/calls.types';

const activeCallStatuses: CallStatus[] = [
  CallStatus.ASSIGNED,
  CallStatus.CONNECTED,
];

@Injectable()
export class RoutingService {
  constructor(private readonly prisma: PrismaService) {}

  findEligibleAgentIds(
    transaction: Prisma.TransactionClient,
    campaignId: string,
    productId: string,
  ): Promise<Array<{ id: string }>> {
    return transaction.agent.findMany({
      where: {
        status: AgentStatus.AVAILABLE,
        isConnected: true,
        campaigns: { some: { campaignId } },
        products: { some: { productId } },
        wonCalls: { none: { status: { in: activeCallStatuses } } },
      },
      select: { id: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async accept(callId: string, agentId: string): Promise<CallResponse> {
    try {
      const result = await this.prisma.$transaction(
        async (transaction) => {
          await transaction.$queryRaw(
            Prisma.sql`SELECT id FROM "Call" WHERE id = ${callId}::uuid FOR UPDATE`,
          );

          const call = await transaction.call.findUnique({
            where: { id: callId },
          });

          if (!call) {
            return { notFound: true } as const;
          }

          if (
            call.status !== CallStatus.RINGING ||
            call.winnerAgentId !== null
          ) {
            return { conflict: 'Call is no longer available' } as const;
          }

          const now = new Date();
          if (!call.expiresAt || call.expiresAt <= now) {
            await transaction.call.update({
              where: { id: callId },
              data: {
                status: CallStatus.NO_ANSWER,
                endedAt: now,
                failureReason: 'RING_TIMEOUT',
              },
            });
            await transaction.callOffer.updateMany({
              where: { callId, status: CallOfferStatus.PENDING },
              data: { status: CallOfferStatus.EXPIRED, respondedAt: now },
            });
            await transaction.callEvent.create({
              data: { callId, type: CallEventType.CALL_EXPIRED },
            });
            return { conflict: 'Call has expired' } as const;
          }

          await transaction.$queryRaw(
            Prisma.sql`SELECT id FROM "Agent" WHERE id = ${agentId}::uuid FOR UPDATE`,
          );

          const offer = await transaction.callOffer.findUnique({
            where: { callId_agentId: { callId, agentId } },
          });
          const agent = await transaction.agent.findFirst({
            where: {
              id: agentId,
              status: AgentStatus.AVAILABLE,
              isConnected: true,
              campaigns: { some: { campaignId: call.campaignId } },
              products: { some: { productId: call.productId } },
              wonCalls: { none: { status: { in: activeCallStatuses } } },
            },
            select: { id: true },
          });

          if (!offer || offer.status !== CallOfferStatus.PENDING || !agent) {
            await transaction.callEvent.create({
              data: {
                callId,
                agentId,
                type: CallEventType.CLAIM_REJECTED,
                metadata: { reason: 'AGENT_NOT_ELIGIBLE' },
              },
            });
            return { conflict: 'Agent is no longer eligible' } as const;
          }

          await transaction.call.update({
            where: { id: callId },
            data: {
              status: CallStatus.ASSIGNED,
              winnerAgentId: agentId,
              assignedAt: now,
            },
          });
          await transaction.agent.update({
            where: { id: agentId },
            data: { status: AgentStatus.BUSY },
          });
          await transaction.callOffer.update({
            where: { id: offer.id },
            data: {
              status: CallOfferStatus.ACCEPTED,
              respondedAt: now,
            },
          });
          const canceledOffers = await transaction.callOffer.updateMany({
            where: {
              callId,
              id: { not: offer.id },
              status: CallOfferStatus.PENDING,
            },
            data: {
              status: CallOfferStatus.CANCELED,
              respondedAt: now,
            },
          });
          await transaction.callEvent.createMany({
            data: [
              {
                callId,
                agentId,
                type: CallEventType.CALL_ASSIGNED,
              },
              {
                callId,
                agentId,
                type: CallEventType.OFFER_CANCELED,
                metadata: { count: canceledOffers.count },
              },
            ],
          });

          const assignedCall = await transaction.call.findUniqueOrThrow({
            where: { id: callId },
            include: callInclude,
          });

          return { call: assignedCall } as const;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 30000,
          timeout: 30000,
        },
      );

      if ('notFound' in result) {
        throw new NotFoundException('Call not found');
      }
      if ('conflict' in result) {
        throw new ConflictException(result.conflict);
      }

      return toCallResponse(result.call);
    } catch (error) {
      if (
        error instanceof ConflictException ||
        error instanceof NotFoundException ||
        (error instanceof Prisma.PrismaClientKnownRequestError &&
          ['P2002', 'P2034'].includes(error.code))
      ) {
        throw error instanceof ConflictException || error instanceof NotFoundException
          ? error
          : new ConflictException('Call assignment conflict');
      }

      throw error;
    }
  }
}
