import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { COMMISSION_RULE_SELECT, CommissionType, ServiceType } from './commission.constants';
import { CommissionService } from './commission.service';

describe('CommissionService', () => {
  let service: CommissionService;

  const mockFindUnique = jest.fn();
  const mockFindFirst = jest.fn();
  const mockFindMany = jest.fn();
  const mockCreate = jest.fn();
  const mockUpdate = jest.fn();
  const mockUpdateMany = jest.fn();
  const mockTransaction = jest.fn();

  const txClient = {
    commissionRule: {
      updateMany: mockUpdateMany,
      create: mockCreate,
      update: mockUpdate,
    },
  };

  const baseRule = {
    id: 'rule-uuid-1',
    serviceType: ServiceType.RECHARGE,
    type: CommissionType.PERCENTAGE,
    value: { percent: 0.5 },
    isActive: true,
    createdAt: new Date('2026-12-25T08:00:00.000Z'),
    updatedAt: new Date('2026-12-25T08:00:00.000Z'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockTransaction.mockImplementation(
      async (callback: (tx: typeof txClient) => Promise<unknown>) => callback(txClient),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CommissionService,
        {
          provide: PrismaService,
          useValue: {
            client: {
              $transaction: mockTransaction,
              commissionRule: {
                findUnique: mockFindUnique,
                findFirst: mockFindFirst,
                findMany: mockFindMany,
                create: mockCreate,
                update: mockUpdate,
                updateMany: mockUpdateMany,
              },
            },
          },
        },
      ],
    }).compile();

    service = module.get<CommissionService>(CommissionService);
  });

  describe('createRule', () => {
    it('creates an active rule inside a transaction, deactivating prior active rules of the same serviceType only, and stores normalized value', async () => {
      mockUpdateMany.mockResolvedValue({ count: 1 });
      mockCreate.mockResolvedValue(baseRule);

      const result = await service.createRule({
        serviceType: ServiceType.RECHARGE,
        type: CommissionType.PERCENTAGE,
        value: { percent: 0.5, extra: 'strip-me' },
      });

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockUpdateMany).toHaveBeenCalledWith({
        where: {
          serviceType: ServiceType.RECHARGE,
          isActive: true,
        },
        data: { isActive: false },
      });
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          serviceType: ServiceType.RECHARGE,
          type: CommissionType.PERCENTAGE,
          value: { percent: 0.5 },
          isActive: true,
        },
        select: COMMISSION_RULE_SELECT,
      });
      expect(result).toEqual(baseRule);
    });

    it('creates an inactive rule without running a transaction or touching other rules', async () => {
      const inactiveRule = { ...baseRule, isActive: false };
      mockCreate.mockResolvedValue(inactiveRule);

      const result = await service.createRule({
        serviceType: ServiceType.BBPS,
        type: CommissionType.FIXED,
        value: { amountPaise: 500, unused: 1 },
        isActive: false,
      });

      expect(mockTransaction).not.toHaveBeenCalled();
      expect(mockUpdateMany).not.toHaveBeenCalled();
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          serviceType: ServiceType.BBPS,
          type: CommissionType.FIXED,
          value: { amountPaise: 500 },
          isActive: false,
        },
        select: COMMISSION_RULE_SELECT,
      });
      expect(result).toEqual(inactiveRule);
    });

    it('rejects invalid value with BadRequestException (400)', async () => {
      await expect(
        service.createRule({
          serviceType: ServiceType.RECHARGE,
          type: CommissionType.PERCENTAGE,
          value: { percent: 0.571 },
        }),
      ).rejects.toThrow(BadRequestException);
      expect(mockTransaction).not.toHaveBeenCalled();
      expect(mockCreate).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('returns rules ordered by createdAt descending with optional serviceType filter', async () => {
      mockFindMany.mockResolvedValue([baseRule]);

      await expect(service.findAll()).resolves.toEqual([baseRule]);
      expect(mockFindMany).toHaveBeenNthCalledWith(1, {
        where: undefined,
        select: COMMISSION_RULE_SELECT,
        orderBy: { createdAt: 'desc' },
      });

      await expect(service.findAll(ServiceType.RECHARGE)).resolves.toEqual([baseRule]);
      expect(mockFindMany).toHaveBeenNthCalledWith(2, {
        where: { serviceType: ServiceType.RECHARGE },
        select: COMMISSION_RULE_SELECT,
        orderBy: { createdAt: 'desc' },
      });
    });
  });

  describe('updateRule', () => {
    it('deactivates other active rules of the same serviceType inside a transaction when setting isActive true', async () => {
      mockFindUnique.mockResolvedValue({
        id: baseRule.id,
        serviceType: baseRule.serviceType,
        type: baseRule.type,
      });
      mockUpdateMany.mockResolvedValue({ count: 1 });
      mockUpdate.mockResolvedValue(baseRule);

      const result = await service.updateRule(baseRule.id, { isActive: true });

      expect(mockTransaction).toHaveBeenCalledTimes(1);
      expect(mockUpdateMany).toHaveBeenCalledWith({
        where: {
          serviceType: ServiceType.RECHARGE,
          isActive: true,
          id: { not: baseRule.id },
        },
        data: { isActive: false },
      });
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: baseRule.id },
        data: { isActive: true },
        select: COMMISSION_RULE_SELECT,
      });
      expect(result).toEqual(baseRule);
    });

    it('validates (type, value) using the existing type when only value is sent and stores normalized value', async () => {
      mockFindUnique.mockResolvedValue({
        id: baseRule.id,
        serviceType: ServiceType.RECHARGE,
        type: CommissionType.PERCENTAGE,
      });
      mockUpdate.mockResolvedValue({ ...baseRule, value: { percent: 1.25 } });

      await expect(
        service.updateRule(baseRule.id, { value: { percent: 1.25, extra: 'drop' } }),
      ).resolves.toEqual({ ...baseRule, value: { percent: 1.25 } });

      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: baseRule.id },
        data: { value: { percent: 1.25 } },
        select: COMMISSION_RULE_SELECT,
      });

      await expect(
        service.updateRule(baseRule.id, { value: { amountPaise: 100 } }),
      ).rejects.toThrow(BadRequestException);
    });

    it('throws BadRequestException (400) when changing type without value or when body is empty', async () => {
      await expect(service.updateRule(baseRule.id, {})).rejects.toThrow(BadRequestException);
      await expect(service.updateRule(baseRule.id, { type: CommissionType.FIXED })).rejects.toThrow(
        BadRequestException,
      );
      expect(mockFindUnique).not.toHaveBeenCalled();
    });

    it('allows setting isActive false without touching other rules', async () => {
      const deactivated = { ...baseRule, isActive: false };
      mockFindUnique.mockResolvedValue({
        id: baseRule.id,
        serviceType: baseRule.serviceType,
        type: baseRule.type,
      });
      mockUpdate.mockResolvedValue(deactivated);

      await expect(service.updateRule(baseRule.id, { isActive: false })).resolves.toEqual(
        deactivated,
      );
      expect(mockTransaction).not.toHaveBeenCalled();
      expect(mockUpdateMany).not.toHaveBeenCalled();
    });

    it('throws NotFoundException (404) for an unknown id', async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(service.updateRule('unknown-id', { isActive: false })).rejects.toThrow(
        NotFoundException,
      );
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe('getActiveRule', () => {
    it('returns the single active rule for a serviceType or null', async () => {
      mockFindFirst.mockResolvedValueOnce(baseRule).mockResolvedValueOnce(null);

      await expect(service.getActiveRule(ServiceType.RECHARGE)).resolves.toEqual(baseRule);
      expect(mockFindFirst).toHaveBeenCalledWith({
        where: { serviceType: ServiceType.RECHARGE, isActive: true },
        orderBy: { createdAt: 'desc' },
        select: COMMISSION_RULE_SELECT,
      });

      await expect(service.getActiveRule(ServiceType.AEPS)).resolves.toBeNull();
    });
  });
});
