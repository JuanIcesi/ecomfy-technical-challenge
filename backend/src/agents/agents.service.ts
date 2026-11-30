import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AgentStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateAgentDto } from './dto/create-agent.dto';
import { UpdateAgentDto } from './dto/update-agent.dto';
import {
  AgentResponse,
  AgentWithRelations,
  agentRelations,
} from './agents.types';

@Injectable()
export class AgentsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(): Promise<AgentResponse[]> {
    const agents = await this.prisma.agent.findMany({
      include: agentRelations,
      orderBy: { createdAt: 'asc' },
    });

    return agents.map((agent) => this.toResponse(agent));
  }

  async findOne(id: string): Promise<AgentResponse> {
    const agent = await this.prisma.agent.findUnique({
      where: { id },
      include: agentRelations,
    });

    if (!agent) {
      throw new NotFoundException('Agent not found');
    }

    return this.toResponse(agent);
  }

  async create(dto: CreateAgentDto): Promise<AgentResponse> {
    await this.ensureEmailAvailable(dto.email);
    await this.ensureAssociationsExist(dto.campaignIds, dto.productIds);

    try {
      const agent = await this.prisma.agent.create({
        data: {
          name: dto.name,
          email: dto.email,
          status: dto.status ?? AgentStatus.OFFLINE,
          campaigns: {
            create: (dto.campaignIds ?? []).map((id) => ({
              campaign: { connect: { id } },
            })),
          },
          products: {
            create: (dto.productIds ?? []).map((id) => ({
              product: { connect: { id } },
            })),
          },
        },
        include: agentRelations,
      });

      return this.toResponse(agent);
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async update(id: string, dto: UpdateAgentDto): Promise<AgentResponse> {
    await this.ensureAgentExists(id);

    if (dto.email !== undefined) {
      await this.ensureEmailAvailable(dto.email, id);
    }

    await this.ensureAssociationsExist(dto.campaignIds, dto.productIds);

    try {
      const agent = await this.prisma.$transaction(async (transaction) => {
        await transaction.agent.update({
          where: { id },
          data: {
            name: dto.name,
            email: dto.email,
          },
        });

        if (dto.campaignIds !== undefined) {
          await transaction.agentCampaign.deleteMany({
            where: { agentId: id },
          });
          if (dto.campaignIds.length > 0) {
            await transaction.agentCampaign.createMany({
              data: dto.campaignIds.map((campaignId) => ({
                agentId: id,
                campaignId,
              })),
            });
          }
        }

        if (dto.productIds !== undefined) {
          await transaction.agentProduct.deleteMany({
            where: { agentId: id },
          });
          if (dto.productIds.length > 0) {
            await transaction.agentProduct.createMany({
              data: dto.productIds.map((productId) => ({
                agentId: id,
                productId,
              })),
            });
          }
        }

        return transaction.agent.findUniqueOrThrow({
          where: { id },
          include: agentRelations,
        });
      });

      return this.toResponse(agent);
    } catch (error) {
      this.handleWriteError(error);
    }
  }

  async updateStatus(id: string, status: AgentStatus): Promise<AgentResponse> {
    await this.ensureAgentExists(id);

    const agent = await this.prisma.agent.update({
      where: { id },
      data: { status },
      include: agentRelations,
    });

    return this.toResponse(agent);
  }

  private async ensureAgentExists(id: string): Promise<void> {
    const agent = await this.prisma.agent.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!agent) {
      throw new NotFoundException('Agent not found');
    }
  }

  private async ensureEmailAvailable(
    email: string,
    currentAgentId?: string,
  ): Promise<void> {
    const agent = await this.prisma.agent.findUnique({
      where: { email },
      select: { id: true },
    });

    if (agent && agent.id !== currentAgentId) {
      throw new ConflictException('Agent email already exists');
    }
  }

  private async ensureAssociationsExist(
    campaignIds?: string[],
    productIds?: string[],
  ): Promise<void> {
    const uniqueCampaignIds = [...new Set(campaignIds ?? [])];
    const uniqueProductIds = [...new Set(productIds ?? [])];

    const [campaignCount, productCount] = await Promise.all([
      uniqueCampaignIds.length === 0
        ? Promise.resolve(0)
        : this.prisma.campaign.count({
            where: { id: { in: uniqueCampaignIds } },
          }),
      uniqueProductIds.length === 0
        ? Promise.resolve(0)
        : this.prisma.product.count({
            where: { id: { in: uniqueProductIds } },
          }),
    ]);

    if (campaignCount !== uniqueCampaignIds.length) {
      throw new BadRequestException(
        'One or more campaignIds do not exist',
      );
    }

    if (productCount !== uniqueProductIds.length) {
      throw new BadRequestException('One or more productIds do not exist');
    }
  }

  private handleWriteError(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Agent email already exists');
    }

    throw error;
  }

  private toResponse(agent: AgentWithRelations): AgentResponse {
    return {
      id: agent.id,
      name: agent.name,
      email: agent.email,
      status: agent.status,
      campaigns: agent.campaigns.map(({ campaign }) => ({
        id: campaign.id,
        name: campaign.name,
      })),
      products: agent.products.map(({ product }) => ({
        id: product.id,
        name: product.name,
      })),
      createdAt: agent.createdAt,
      updatedAt: agent.updatedAt,
    };
  }
}
