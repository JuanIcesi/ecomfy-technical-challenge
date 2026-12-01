import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { AgentStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AgentsService } from './agents.service';
import { AgentWithRelations } from './agents.types';

const agentId = '14d12b48-50d5-4bb4-a0e4-e72f6b26f406';
const campaignId = 'ef54f7d6-c1dc-446c-a129-577b2385f4e7';
const productId = 'fc9645d6-83f1-42b1-8444-aec209ff0776';
const createdAt = new Date('2026-11-30T15:00:00.000Z');
const updatedAt = new Date('2026-11-30T15:00:00.000Z');

function buildAgent(
  overrides: Partial<AgentWithRelations> = {},
): AgentWithRelations {
  return {
    id: agentId,
    name: 'James Wilson',
    email: 'james.wilson@example.com',
    status: AgentStatus.OFFLINE,
    isConnected: false,
    createdAt,
    updatedAt,
    campaigns: [
      {
        agentId,
        campaignId,
        campaign: {
          id: campaignId,
          name: 'US East',
          description: 'East region campaign',
          isActive: true,
          createdAt,
          updatedAt,
        },
      },
    ],
    products: [
      {
        agentId,
        productId,
        product: {
          id: productId,
          name: 'Health Insurance',
          description: 'Health insurance vertical',
          isActive: true,
          createdAt,
          updatedAt,
        },
      },
    ],
    ...overrides,
  };
}

function createPrismaMock() {
  return {
    agent: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    campaign: {
      count: jest.fn(),
    },
    product: {
      count: jest.fn(),
    },
    agentCampaign: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    agentProduct: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    callOffer: {
      count: jest.fn().mockResolvedValue(0),
      groupBy: jest.fn(),
    },
    call: {
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };
}

describe('AgentsService', () => {
  it('creates an agent with OFFLINE as the default status', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue(null);
    prisma.campaign.count.mockResolvedValue(1);
    prisma.product.count.mockResolvedValue(1);
    prisma.agent.create.mockResolvedValue(buildAgent());
    const service = new AgentsService(prisma as unknown as PrismaService);

    const result = await service.create({
      name: 'James Wilson',
      email: 'james.wilson@example.com',
      campaignIds: [campaignId],
      productIds: [productId],
    });

    expect(prisma.agent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: AgentStatus.OFFLINE }),
      }),
    );
    expect(result).toEqual({
      id: agentId,
      name: 'James Wilson',
      email: 'james.wilson@example.com',
      status: AgentStatus.OFFLINE,
      isConnected: false,
      receivedCalls: 0,
      acceptedCalls: 0,
      campaigns: [{ id: campaignId, name: 'US East' }],
      products: [{ id: productId, name: 'Health Insurance' }],
      createdAt,
      updatedAt,
    });
  });

  it('rejects a duplicate email', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue({ id: agentId });
    const service = new AgentsService(prisma as unknown as PrismaService);

    await expect(
      service.create({
        name: 'Another Agent',
        email: 'james.wilson@example.com',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.agent.create).not.toHaveBeenCalled();
  });

  it('rejects a campaign that does not exist', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue(null);
    prisma.campaign.count.mockResolvedValue(0);
    const service = new AgentsService(prisma as unknown as PrismaService);

    await expect(
      service.create({
        name: 'James Wilson',
        email: 'james.wilson@example.com',
        campaignIds: [campaignId],
      }),
    ).rejects.toThrow('One or more campaignIds do not exist');
    expect(prisma.agent.create).not.toHaveBeenCalled();
  });

  it('rejects a product that does not exist', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue(null);
    prisma.product.count.mockResolvedValue(0);
    const service = new AgentsService(prisma as unknown as PrismaService);

    await expect(
      service.create({
        name: 'James Wilson',
        email: 'james.wilson@example.com',
        productIds: [productId],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.agent.create).not.toHaveBeenCalled();
  });

  it('returns 404 when an agent does not exist', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue(null);
    const service = new AgentsService(prisma as unknown as PrismaService);

    await expect(service.findOne(agentId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('updates an agent status', async () => {
    const prisma = createPrismaMock();
    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: agentId }]),
      agent: {
        findUnique: jest.fn().mockResolvedValue({ id: agentId }),
        update: jest
          .fn()
          .mockResolvedValue(buildAgent({ status: AgentStatus.AVAILABLE })),
      },
      call: { count: jest.fn().mockResolvedValue(0) },
    };
    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    const service = new AgentsService(prisma as unknown as PrismaService);

    const result = await service.updateStatus(
      agentId,
      AgentStatus.AVAILABLE,
    );

    expect(transaction.agent.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: agentId },
        data: { status: AgentStatus.AVAILABLE },
      }),
    );
    expect(result.status).toBe(AgentStatus.AVAILABLE);
  });

  it('replaces campaign and product associations transactionally', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue({ id: agentId });
    prisma.campaign.count.mockResolvedValue(1);
    prisma.product.count.mockResolvedValue(1);

    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: agentId }]),
      call: { count: jest.fn().mockResolvedValue(0) },
      agent: {
        update: jest.fn().mockResolvedValue({ id: agentId }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(buildAgent()),
      },
      agentCampaign: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      agentProduct: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    const service = new AgentsService(prisma as unknown as PrismaService);

    await service.update(agentId, {
      campaignIds: [campaignId],
      productIds: [productId],
    });

    expect(transaction.agentCampaign.deleteMany).toHaveBeenCalledWith({
      where: { agentId },
    });
    expect(transaction.agentCampaign.createMany).toHaveBeenCalledWith({
      data: [{ agentId, campaignId }],
    });
    expect(transaction.agentProduct.deleteMany).toHaveBeenCalledWith({
      where: { agentId },
    });
    expect(transaction.agentProduct.createMany).toHaveBeenCalledWith({
      data: [{ agentId, productId }],
    });
  });

  it('removes associations when empty arrays are provided', async () => {
    const prisma = createPrismaMock();
    prisma.agent.findUnique.mockResolvedValue({ id: agentId });

    const transaction = {
      $queryRaw: jest.fn().mockResolvedValue([{ id: agentId }]),
      call: { count: jest.fn().mockResolvedValue(0) },
      agent: {
        update: jest.fn().mockResolvedValue({ id: agentId }),
        findUniqueOrThrow: jest.fn().mockResolvedValue(
          buildAgent({ campaigns: [], products: [] }),
        ),
      },
      agentCampaign: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn(),
      },
      agentProduct: {
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        createMany: jest.fn(),
      },
    };
    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof transaction) => Promise<unknown>) =>
        callback(transaction),
    );
    const service = new AgentsService(prisma as unknown as PrismaService);

    const result = await service.update(agentId, {
      campaignIds: [],
      productIds: [],
    });

    expect(transaction.agentCampaign.createMany).not.toHaveBeenCalled();
    expect(transaction.agentProduct.createMany).not.toHaveBeenCalled();
    expect(result.campaigns).toEqual([]);
    expect(result.products).toEqual([]);
  });
});
