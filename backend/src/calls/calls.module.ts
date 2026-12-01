import { Module } from '@nestjs/common';
import { AgentsModule } from '../agents/agents.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { RoutingModule } from '../routing/routing.module';
import { TelephonyModule } from '../telephony/telephony.module';
import { AgentCallsController } from './agent-calls.controller';
import { CallsController } from './calls.controller';
import { CallsProcessor } from './calls.processor';
import { CallsService } from './calls.service';

@Module({
  imports: [AgentsModule, RoutingModule, TelephonyModule, RealtimeModule],
  controllers: [CallsController, AgentCallsController],
  providers: [CallsService, CallsProcessor],
  exports: [CallsService, CallsProcessor],
})
export class CallsModule {}
