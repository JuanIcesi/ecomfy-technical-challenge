import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { isUUID } from 'class-validator';
import { Server, Socket } from 'socket.io';
import { PresenceService } from './presence.service';
import { RealtimeService } from './realtime.service';

interface JoinPayload {
  agentId?: unknown;
}

interface JoinAcknowledgement {
  ok: boolean;
  message?: string;
}

@WebSocketGateway({
  cors: {
    origin: (process.env.FRONTEND_URL ?? 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim()),
  },
})
export class RealtimeGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
  ) {}

  afterInit(server: Server): void {
    this.realtime.setServer(server);
  }

  handleConnection(_client: Socket): void {}

  handleDisconnect(client: Socket): void {
    this.presence.leave(client.id);
  }

  @SubscribeMessage('agent:join')
  async join(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinPayload,
  ): Promise<JoinAcknowledgement> {
    if (typeof payload?.agentId !== 'string' || !isUUID(payload.agentId, '4')) {
      return { ok: false, message: 'agentId must be a UUID' };
    }

    try {
      await this.presence.join(payload.agentId, client.id);
      await client.join(this.realtime.agentRoom(payload.agentId));
      return { ok: true };
    } catch (error) {
      return {
        ok: false,
        message: error instanceof Error ? error.message : 'Could not join agent',
      };
    }
  }
}
