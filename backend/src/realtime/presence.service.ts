import {
  Injectable,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AgentStatus,
  CallEventType,
  CallOfferStatus,
  CallStatus,
  Prisma,
} from '@prisma/client';
import { AgentsService } from '../agents/agents.service';
import { callInclude, toCallResponse } from '../calls/calls.types';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from './realtime.service';

@Injectable()
export class PresenceService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly socketsByAgent = new Map<string, Set<string>>();
  private readonly agentBySocket = new Map<string, string>();
  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();
  private readonly graceMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly agentsService: AgentsService,
    private readonly realtime: RealtimeService,
    config: ConfigService,
  ) {
    this.graceMs = Number(
      config.get<string | number>('AGENT_DISCONNECT_GRACE_MS', 5000),
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    await this.prisma.agent.updateMany({
      where: {
        isConnected: true,
        wonCalls: {
          none: { status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] } },
        },
      },
      data: { isConnected: false, status: AgentStatus.OFFLINE },
    });
    await this.prisma.agent.updateMany({
      where: { isConnected: true },
      data: { isConnected: false },
    });
  }

  onModuleDestroy(): void {
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
  }

  async join(agentId: string, socketId: string): Promise<void> {
    const agent = await this.prisma.agent.findUnique({
      where: { id: agentId },
      select: { id: true },
    });
    if (!agent) {
      throw new NotFoundException('Agent not found');
    }

    const previousAgent = this.agentBySocket.get(socketId);
    if (previousAgent && previousAgent !== agentId) {
      this.removeSocket(previousAgent, socketId, false);
    }

    const timer = this.disconnectTimers.get(agentId);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(agentId);
    }
    const sockets = this.socketsByAgent.get(agentId) ?? new Set<string>();
    sockets.add(socketId);
    this.socketsByAgent.set(agentId, sockets);
    this.agentBySocket.set(socketId, agentId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(
        Prisma.sql`SELECT id FROM "Agent" WHERE id = ${agentId}::uuid FOR UPDATE`,
      );
      const activeCall = await transaction.call.count({
        where: {
          winnerAgentId: agentId,
          status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] },
        },
      });
      await transaction.agent.update({
        where: { id: agentId },
        data: {
          isConnected: true,
          ...(activeCall > 0 ? { status: AgentStatus.BUSY } : {}),
        },
      });
    });

    this.realtime.emitAgentUpdated(
      agentId,
      await this.agentsService.findOne(agentId),
    );
    this.realtime.emitMetricsChanged();
  }

  leave(socketId: string): void {
    const agentId = this.agentBySocket.get(socketId);
    if (!agentId) {
      return;
    }
    this.removeSocket(agentId, socketId, true);
  }

  hasSessions(agentId: string): boolean {
    return (this.socketsByAgent.get(agentId)?.size ?? 0) > 0;
  }

  private removeSocket(
    agentId: string,
    socketId: string,
    scheduleDisconnect: boolean,
  ): void {
    this.agentBySocket.delete(socketId);
    const sockets = this.socketsByAgent.get(agentId);
    sockets?.delete(socketId);
    if (sockets && sockets.size > 0) {
      return;
    }
    this.socketsByAgent.delete(agentId);

    if (scheduleDisconnect) {
      const timer = setTimeout(
        () => void this.confirmDisconnect(agentId),
        this.graceMs,
      );
      timer.unref();
      this.disconnectTimers.set(agentId, timer);
    }
  }

  private async confirmDisconnect(agentId: string): Promise<void> {
    this.disconnectTimers.delete(agentId);
    if (this.hasSessions(agentId)) {
      return;
    }

    const offers = await this.prisma.callOffer.findMany({
      where: { agentId, status: CallOfferStatus.PENDING },
      select: { callId: true },
      orderBy: { callId: 'asc' },
    });
    const callIds = [...new Set(offers.map(({ callId }) => callId))].sort();

    if (callIds.length === 0) {
      await this.updateDisconnectedAgent(agentId);
    }

    for (const callId of callIds) {
      const updatedCall = await this.prisma.$transaction(async (transaction) => {
        await transaction.$queryRaw(
          Prisma.sql`SELECT id FROM "Call" WHERE id = ${callId}::uuid FOR UPDATE`,
        );
        await transaction.$queryRaw(
          Prisma.sql`SELECT id FROM "Agent" WHERE id = ${agentId}::uuid FOR UPDATE`,
        );
        if (this.hasSessions(agentId)) {
          return null;
        }

        const activeCall = await transaction.call.count({
          where: {
            winnerAgentId: agentId,
            status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] },
          },
        });
        await transaction.agent.update({
          where: { id: agentId },
          data: {
            isConnected: false,
            status:
              activeCall > 0 ? AgentStatus.BUSY : AgentStatus.OFFLINE,
          },
        });

        const now = new Date();
        const canceled = await transaction.callOffer.updateMany({
          where: { callId, agentId, status: CallOfferStatus.PENDING },
          data: { status: CallOfferStatus.CANCELED, respondedAt: now },
        });
        if (canceled.count > 0) {
          await transaction.callEvent.create({
            data: {
              callId,
              agentId,
              type: CallEventType.AGENT_DISCONNECTED,
            },
          });
        }

        const call = await transaction.call.findUnique({ where: { id: callId } });
        const pendingOffers = await transaction.callOffer.count({
          where: { callId, status: CallOfferStatus.PENDING },
        });
        if (call?.status === CallStatus.RINGING && pendingOffers === 0) {
          await transaction.call.update({
            where: { id: callId },
            data: {
              status: CallStatus.NO_ANSWER,
              endedAt: now,
              failureReason: 'NO_CONNECTED_AGENTS',
            },
          });
          await transaction.callEvent.create({
            data: { callId, type: CallEventType.NO_ELIGIBLE_AGENTS },
          });
        }

        return transaction.call.findUnique({
          where: { id: callId },
          include: callInclude,
        });
      });

      if (updatedCall) {
        this.realtime.emitCallUpdated(toCallResponse(updatedCall));
      }
    }

    this.realtime.emitAgentUpdated(
      agentId,
      await this.agentsService.findOne(agentId),
    );
    this.realtime.emitMetricsChanged();
  }

  private async updateDisconnectedAgent(agentId: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(
        Prisma.sql`SELECT id FROM "Agent" WHERE id = ${agentId}::uuid FOR UPDATE`,
      );
      if (this.hasSessions(agentId)) {
        return;
      }
      const activeCall = await transaction.call.count({
        where: {
          winnerAgentId: agentId,
          status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] },
        },
      });
      await transaction.agent.update({
        where: { id: agentId },
        data: {
          isConnected: false,
          status: activeCall > 0 ? AgentStatus.BUSY : AgentStatus.OFFLINE,
        },
      });
    });
  }
}
