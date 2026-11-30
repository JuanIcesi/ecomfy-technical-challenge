import { PrismaService } from '../prisma/prisma.service';
import { CampaignsService } from './campaigns.service';

describe('CampaignsService', () => {
  it('returns campaigns using the public API fields', async () => {
    const campaigns = [
      {
        id: 'ef54f7d6-c1dc-446c-a129-577b2385f4e7',
        name: 'US East',
        description: 'East region campaign',
        isActive: true,
      },
    ];
    const prisma = {
      campaign: {
        findMany: jest.fn().mockResolvedValue(campaigns),
      },
    } as unknown as PrismaService;
    const service = new CampaignsService(prisma);

    await expect(service.findAll()).resolves.toEqual(campaigns);
    expect(prisma.campaign.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        description: true,
        isActive: true,
      },
      orderBy: { name: 'asc' },
    });
  });
});
