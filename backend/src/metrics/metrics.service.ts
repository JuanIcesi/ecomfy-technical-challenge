import { Injectable } from '@nestjs/common';
import { AgentStatus, CallStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface MetricsOverview {
  incomingCalls: number;
  ringingCalls: number;
  assignedCalls: number;
  unansweredCalls: number;
  completedCalls: number;
  canceledCalls: number;
  failedCalls: number;
  totalAgents: number;
  availableAgents: number;
  busyAgents: number;
  offlineAgents: number;
  averageAssignmentTimeMs: number | null;
  averageRingingTimeMs: number | null;
  averageConnectionTimeMs: number | null;
}

function average(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
}

@Injectable()
export class MetricsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(): Promise<MetricsOverview> {
    const [
      incomingCalls,
      ringingCalls,
      assignedCalls,
      unansweredCalls,
      completedCalls,
      canceledCalls,
      failedCalls,
      totalAgents,
      availableAgents,
      busyAgents,
      offlineAgents,
      calls,
    ] = await Promise.all([
      this.prisma.call.count(),
      this.prisma.call.count({ where: { status: CallStatus.RINGING } }),
      this.prisma.call.count({ where: { assignedAt: { not: null } } }),
      this.prisma.call.count({ where: { status: CallStatus.NO_ANSWER } }),
      this.prisma.call.count({ where: { status: CallStatus.COMPLETED } }),
      this.prisma.call.count({ where: { status: CallStatus.CANCELED } }),
      this.prisma.call.count({ where: { status: CallStatus.FAILED } }),
      this.prisma.agent.count(),
      this.prisma.agent.count({
        where: {
          status: AgentStatus.AVAILABLE,
          isConnected: true,
          wonCalls: {
            none: {
              status: { in: [CallStatus.ASSIGNED, CallStatus.CONNECTED] },
            },
          },
        },
      }),
      this.prisma.agent.count({ where: { status: AgentStatus.BUSY } }),
      this.prisma.agent.count({ where: { status: AgentStatus.OFFLINE } }),
      this.prisma.call.findMany({
        select: {
          receivedAt: true,
          ringingAt: true,
          assignedAt: true,
          connectedAt: true,
          endedAt: true,
        },
      }),
    ]);

    const assignmentTimes = calls.flatMap((call) =>
      call.assignedAt
        ? [call.assignedAt.getTime() - call.receivedAt.getTime()]
        : [],
    );
    const ringingTimes = calls.flatMap((call) => {
      const end = call.assignedAt ?? call.endedAt;
      return call.ringingAt && end
        ? [end.getTime() - call.ringingAt.getTime()]
        : [];
    });
    const connectionTimes = calls.flatMap((call) =>
      call.assignedAt && call.connectedAt
        ? [call.connectedAt.getTime() - call.assignedAt.getTime()]
        : [],
    );

    return {
      incomingCalls,
      ringingCalls,
      assignedCalls,
      unansweredCalls,
      completedCalls,
      canceledCalls,
      failedCalls,
      totalAgents,
      availableAgents,
      busyAgents,
      offlineAgents,
      averageAssignmentTimeMs: average(assignmentTimes),
      averageRingingTimeMs: average(ringingTimes),
      averageConnectionTimeMs: average(connectionTimes),
    };
  }
}
