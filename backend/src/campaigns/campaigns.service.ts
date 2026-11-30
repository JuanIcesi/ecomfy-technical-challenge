import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface CampaignResponse {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

@Injectable()
export class CampaignsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<CampaignResponse[]> {
    return this.prisma.campaign.findMany({
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
      },
      orderBy: { name: 'asc' },
    });
  }
}
