import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { PresenceService } from './presence.service';
import { RealtimeGateway } from './realtime.gateway';
import { RealtimeService } from './realtime.service';

@Module({
  imports: [AgentsModule],
  providers: [RealtimeService, PresenceService, RealtimeGateway],
  exports: [RealtimeService, PresenceService],
})
export class RealtimeModule {}
