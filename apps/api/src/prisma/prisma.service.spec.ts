import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from './prisma.service';

describe('PrismaService', () => {
  let service: PrismaService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [PrismaService],
    }).compile();

    service = module.get<PrismaService>(PrismaService);
  });

  it('should be defined and expose the user delegate', () => {
    expect(service).toBeDefined();
    expect(service.client).toBeDefined();
    expect(service.user).toBeDefined();
  });

  it('should connect on module init and disconnect on module destroy', async () => {
    const connectSpy = jest.spyOn(service.client, '$connect').mockResolvedValue(undefined);
    const disconnectSpy = jest.spyOn(service.client, '$disconnect').mockResolvedValue(undefined);

    await service.onModuleInit();
    await service.onModuleDestroy();

    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
