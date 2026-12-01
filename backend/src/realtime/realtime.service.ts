import { Injectable } from '@nestjs/common';
import { Server } from 'socket.io';

@Injectable()
export class RealtimeService {
  private server?: Server;

  setServer(server: Server): void {
    this.server = server;
  }

  emitToAgent(agentId: string, event: string, payload: unknown): void {
    this.server?.to(this.agentRoom(agentId)).emit(event, payload);
  }

  emitCallUpdated(payload: unknown): void {
    this.server?.emit('call:updated', payload);
  }

  emitAgentUpdated(agentId: string, payload: unknown): void {
    this.emitToAgent(agentId, 'agent:updated', payload);
  }

  emitMetricsChanged(): void {
    this.server?.emit('metrics:updated', { changed: true });
  }

  agentRoom(agentId: string): string {
    return `agent:${agentId}`;
  }
}
