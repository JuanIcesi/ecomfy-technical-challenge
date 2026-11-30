import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  it('returns products using the public API fields', async () => {
    const products = [
      {
        id: 'fc9645d6-83f1-42b1-8444-aec209ff0776',
        name: 'Health Insurance',
        description: 'Health insurance vertical',
        isActive: true,
      },
    ];
    const prisma = {
      product: {
        findMany: jest.fn().mockResolvedValue(products),
      },
    } as unknown as PrismaService;
    const service = new ProductsService(prisma);

    await expect(service.findAll()).resolves.toEqual(products);
    expect(prisma.product.findMany).toHaveBeenCalledWith({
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
