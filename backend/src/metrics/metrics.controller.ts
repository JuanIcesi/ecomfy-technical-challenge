import { Controller, Get } from '@nestjs/common';
import { MetricsOverview, MetricsService } from './metrics.service';

@Controller('metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('overview')
  overview(): Promise<MetricsOverview> {
    return this.metricsService.overview();
  }
}
