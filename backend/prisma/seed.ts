import { AgentStatus, PrismaClient } from '@prisma/client';

const campaigns = [
  {
    name: 'US East',
    description: 'East region campaign',
  },
  {
    name: 'US West',
    description: 'West region campaign',
  },
  {
    name: 'National Insurance',
    description: 'Nationwide insurance campaign',
  },
];

const products = [
  {
    name: 'Health Insurance',
    description: 'Health insurance vertical',
  },
  {
    name: 'Life Insurance',
    description: 'Life insurance vertical',
  },
  {
    name: 'Medicare',
    description: 'Medicare insurance vertical',
  },
];

const agents = [
  {
    name: 'James Wilson',
    email: 'james.wilson@example.com',
    status: AgentStatus.AVAILABLE,
    campaignNames: ['US East', 'National Insurance'],
    productNames: ['Health Insurance'],
  },
  {
    name: 'Sarah Miller',
    email: 'sarah.miller@example.com',
    status: AgentStatus.AVAILABLE,
    campaignNames: ['US West', 'National Insurance'],
    productNames: ['Life Insurance'],
  },
  {
    name: 'Michael Brown',
    email: 'michael.brown@example.com',
    status: AgentStatus.BUSY,
    campaignNames: ['US East'],
    productNames: ['Medicare'],
  },
  {
    name: 'Emily Davis',
    email: 'emily.davis@example.com',
    status: AgentStatus.OFFLINE,
    campaignNames: ['US West'],
    productNames: ['Health Insurance', 'Medicare'],
  },
  {
    name: 'David Taylor',
    email: 'david.taylor@example.com',
    status: AgentStatus.AVAILABLE,
    campaignNames: ['National Insurance'],
    productNames: ['Life Insurance', 'Medicare'],
  },
  {
    name: 'Jessica Clark',
    email: 'jessica.clark@example.com',
    status: AgentStatus.OFFLINE,
    campaignNames: ['US East', 'US West'],
    productNames: ['Health Insurance', 'Life Insurance'],
  },
];

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    const campaignIds = new Map<string, string>();
    const productIds = new Map<string, string>();

    for (const campaign of campaigns) {
      const savedCampaign = await transaction.campaign.upsert({
        where: { name: campaign.name },
        update: {
          description: campaign.description,
          isActive: true,
        },
        create: {
          ...campaign,
          isActive: true,
        },
      });
      campaignIds.set(savedCampaign.name, savedCampaign.id);
    }

    for (const product of products) {
      const savedProduct = await transaction.product.upsert({
        where: { name: product.name },
        update: {
          description: product.description,
          isActive: true,
        },
        create: {
          ...product,
          isActive: true,
        },
      });
      productIds.set(savedProduct.name, savedProduct.id);
    }

    for (const agent of agents) {
      const savedAgent = await transaction.agent.upsert({
        where: { email: agent.email },
        update: {
          name: agent.name,
          status: agent.status,
        },
        create: {
          name: agent.name,
          email: agent.email,
          status: agent.status,
        },
      });

      await transaction.agentCampaign.deleteMany({
        where: { agentId: savedAgent.id },
      });
      await transaction.agentProduct.deleteMany({
        where: { agentId: savedAgent.id },
      });

      await transaction.agentCampaign.createMany({
        data: agent.campaignNames.map((name) => ({
          agentId: savedAgent.id,
          campaignId: campaignIds.get(name)!,
        })),
      });
      await transaction.agentProduct.createMany({
        data: agent.productNames.map((name) => ({
          agentId: savedAgent.id,
          productId: productIds.get(name)!,
        })),
      });
    }
  });
}

if (require.main === module) {
  const prisma = new PrismaClient();

  seedDatabase(prisma)
    .then(() => console.log('Demo data seeded successfully.'))
    .catch((error: unknown) => {
      console.error('Failed to seed demo data.', error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
