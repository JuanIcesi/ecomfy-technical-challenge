import { Controller, Get } from '@nestjs/common';
import { CampaignResponse, CampaignsService } from './campaigns.service';

@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  findAll(): Promise<CampaignResponse[]> {
    return this.campaignsService.findAll();
  }
}
