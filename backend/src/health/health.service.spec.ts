import { HttpStatus, ServiceUnavailableException } from '@nestjs/common';
import { HealthService } from './health.service';
import { PrismaService } from '../prisma/prisma.service';

describe('HealthService', () => {
  it('reports that the API and database are available', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    } as unknown as PrismaService;
    const service = new HealthService(prisma);

    const result = await service.check();

    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      status: 'ok',
      database: 'connected',
    });
    expect(result).toEqual({
      status: 'ok',
      database: 'connected',
    });
  });

  it('reports an unavailable database without exposing the original error', async () => {
    const prisma = {
      $queryRaw: jest.fn().mockRejectedValue(new Error('connection details')),
    } as unknown as PrismaService;
    const service = new HealthService(prisma);

    let thrownError: unknown;

    try {
      await service.check();
    } catch (error) {
      thrownError = error;
    }

    expect(thrownError).toBeInstanceOf(ServiceUnavailableException);

    const exception = thrownError as ServiceUnavailableException;
    expect(exception.getStatus()).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(exception.getResponse()).toEqual({
      status: 'error',
      database: 'disconnected',
    });
  });
});
