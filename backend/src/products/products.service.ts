import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ProductResponse {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(): Promise<ProductResponse[]> {
    return this.prisma.product.findMany({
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
