import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AgentsModule } from './agents/agents.module';
import { CampaignsModule } from './campaigns/campaigns.module';
import { CallsModule } from './calls/calls.module';
import { HealthModule } from './health/health.module';
import { MetricsModule } from './metrics/metrics.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProductsModule } from './products/products.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    HealthModule,
    AgentsModule,
    CampaignsModule,
    ProductsModule,
    CallsModule,
    MetricsModule,
  ],
})
export class AppModule {}
