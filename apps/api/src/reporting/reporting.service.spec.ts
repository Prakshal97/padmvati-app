import { BadRequestException, Logger } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Role } from '@padmavati/database';
import { CommissionService } from '../commission/commission.service';
import { PrismaService } from '../prisma/prisma.service';
import { REAL_SERVICE_TYPES, ServiceType } from './reporting.constants';
import { ReportingService } from './reporting.service';

describe('ReportingService', () => {
  let service: ReportingService;
  let loggerWarnSpy: jest.SpyInstance;

  const mockUserCount = jest.fn();
  const mockProfileCount = jest.fn();
  const mockTxCount = jest.fn();
  const mockTxFindMany = jest.fn();
  const mockGetActiveRule = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();
    loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportingService,
        {
          provide: PrismaService,
          useValue: {
            user: { count: mockUserCount },
            client: {
              retailerProfile: { count: mockProfileCount },
              transaction: {
                count: mockTxCount,
                findMany: mockTxFindMany,
              },
            },
          },
        },
        {
          provide: CommissionService,
          useValue: { getActiveRule: mockGetActiveRule },
        },
      ],
    }).compile();

    service = module.get<ReportingService>(ReportingService);
  });

  afterEach(() => {
    jest.useRealTimers();
    loggerWarnSpy.mockRestore();
  });

  describe('getOverview', () => {
    it('computes today IST overview with BigInt string volume and recomputed commission', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-25T18:30:00.000Z'));

      mockUserCount.mockResolvedValue(4);
      mockProfileCount.mockResolvedValue(2);
      mockTxCount.mockResolvedValue(9);
      mockTxFindMany.mockResolvedValue([
        { id: 't1', type: ServiceType.RECHARGE, amountInPaise: 10000n },
        { id: 't2', type: ServiceType.AEPS, amountInPaise: 200000n },
        { id: 't3', type: ServiceType.AEPS, amountInPaise: 10001n },
        { id: 't4', type: ServiceType.DMT, amountInPaise: 99999n },
        { id: 't5', type: ServiceType.DMT, amountInPaise: 250000n },
        { id: 't6', type: ServiceType.BBPS, amountInPaise: 30000n },
      ]);

      mockGetActiveRule.mockImplementation(async (serviceType: ServiceType) => {
        if (serviceType === ServiceType.RECHARGE) {
          return { type: 'FIXED', value: { amountPaise: 500 } };
        }
        if (serviceType === ServiceType.AEPS) {
          return { type: 'PERCENTAGE', value: { percent: 0.5 } };
        }
        if (serviceType === ServiceType.DMT) {
          return {
            type: 'SLAB',
            value: {
              slabs: [
                { fromPaise: 0, toPaise: 100000, kind: 'FIXED', amountPaise: 500 },
                { fromPaise: 100000, toPaise: null, kind: 'PERCENTAGE', percent: 0.4 },
              ],
            },
          };
        }
        return null;
      });

      const result = await service.getOverview();

      expect(result).toEqual({
        date: '2026-12-26',
        timezone: 'Asia/Kolkata',
        totalRetailers: 4,
        totalVerifiedRetailers: 2,
        transactions: {
          totalCount: 9,
          successfulCount: 6,
        },
        totalTransactionVolumeInPaise: '600000',
        totalCommissionPaidInPaise: '3050',
        commissionBasis: 'RECOMPUTED_FROM_ACTIVE_RULES',
      });

      expect(mockUserCount).toHaveBeenCalledWith({ where: { role: Role.RETAILER } });
      expect(mockProfileCount).toHaveBeenCalledWith({
        where: { kycStatus: 'VERIFIED', user: { role: Role.RETAILER } },
      });

      const expectedStart = new Date('2026-12-25T18:30:00.000Z');
      const expectedEnd = new Date('2026-12-26T18:30:00.000Z');

      expect(mockTxCount).toHaveBeenCalledWith({
        where: {
          type: { in: [...REAL_SERVICE_TYPES] },
          createdAt: { gte: expectedStart, lt: expectedEnd },
        },
      });
      expect(mockTxFindMany).toHaveBeenCalledWith({
        where: {
          type: { in: [...REAL_SERVICE_TYPES] },
          status: 'SUCCESS',
          createdAt: { gte: expectedStart, lt: expectedEnd },
        },
        select: { id: true, type: true, amountInPaise: true },
      });
      expect(mockTxFindMany.mock.calls[0][0].where.type.in).not.toContain('MOCK_CREDIT');
      expect(mockGetActiveRule).toHaveBeenCalledTimes(4);
    });

    it('adds 0 and logs a warning when calculateCommission throws for a malformed rule', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-26T05:00:00.000Z'));

      mockUserCount.mockResolvedValue(1);
      mockProfileCount.mockResolvedValue(1);
      mockTxCount.mockResolvedValue(1);
      mockTxFindMany.mockResolvedValue([
        { id: 'tx-bad-rule', type: ServiceType.RECHARGE, amountInPaise: 10000n },
      ]);
      mockGetActiveRule.mockResolvedValue({
        type: 'PERCENTAGE',
        value: { percent: 0.555 },
      });

      const result = await service.getOverview();

      expect(result.totalTransactionVolumeInPaise).toBe('10000');
      expect(result.totalCommissionPaidInPaise).toBe('0');
      expect(loggerWarnSpy).toHaveBeenCalledWith(expect.stringContaining('tx-bad-rule'));
    });

    it('skips commission (adds 0) and logs a warning when a single row exceeds MAX_SAFE_INTEGER', async () => {
      jest.useFakeTimers().setSystemTime(new Date('2026-12-26T05:00:00.000Z'));

      const hugeAmount = BigInt(Number.MAX_SAFE_INTEGER) + 10n;
      mockUserCount.mockResolvedValue(1);
      mockProfileCount.mockResolvedValue(1);
      mockTxCount.mockResolvedValue(2);
      mockTxFindMany.mockResolvedValue([
        { id: 'tx-huge', type: ServiceType.RECHARGE, amountInPaise: hugeAmount },
        { id: 'tx-normal', type: ServiceType.RECHARGE, amountInPaise: 10000n },
      ]);
      mockGetActiveRule.mockResolvedValue({ type: 'FIXED', value: { amountPaise: 500 } });

      const result = await service.getOverview();

      expect(result.totalTransactionVolumeInPaise).toBe((hugeAmount + 10000n).toString());
      expect(result.totalCommissionPaidInPaise).toBe('500');
      expect(loggerWarnSpy).toHaveBeenCalledWith(expect.stringContaining('tx-huge'));
    });
  });

  describe('getTransactions', () => {
    it('builds where clause for from/to/serviceType, paginates, and maps allowed fields only', async () => {
      const createdAt = new Date('2026-12-26T06:00:00.000Z');
      mockTxFindMany.mockResolvedValue([
        {
          id: 'tx-1',
          type: 'RECHARGE',
          status: 'SUCCESS',
          amountInPaise: 10000n,
          description: 'Debit: RECHARGE',
          createdAt,
          wallet: {
            user: {
              id: 'user-1',
              name: 'Test Retailer',
              phone: '8888888888',
              retailerProfile: { shopName: 'Padmavati Telecom' },
            },
          },
        },
        {
          id: 'tx-2',
          type: 'MOCK_CREDIT',
          status: 'SUCCESS',
          amountInPaise: 500000n,
          description: 'Mock wallet credit',
          createdAt,
          wallet: {
            user: {
              id: 'user-2',
              name: 'No Profile User',
              phone: '7777777777',
              retailerProfile: null,
            },
          },
        },
      ]);
      mockTxCount.mockResolvedValue(42);

      const result = await service.getTransactions({
        page: 2,
        limit: 20,
        from: '2026-12-20',
        to: '2026-12-26',
        serviceType: ServiceType.RECHARGE,
      });

      expect(mockTxFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            createdAt: {
              gte: new Date('2026-12-19T18:30:00.000Z'),
              lt: new Date('2026-12-26T18:30:00.000Z'),
            },
            type: ServiceType.RECHARGE,
          },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          skip: 20,
          take: 20,
        }),
      );
      expect(result).toEqual({
        items: [
          {
            id: 'tx-1',
            type: 'RECHARGE',
            status: 'SUCCESS',
            amountInPaise: '10000',
            description: 'Debit: RECHARGE',
            createdAt,
            retailer: {
              userId: 'user-1',
              name: 'Test Retailer',
              phone: '8888888888',
              shopName: 'Padmavati Telecom',
            },
          },
          {
            id: 'tx-2',
            type: 'MOCK_CREDIT',
            status: 'SUCCESS',
            amountInPaise: '500000',
            description: 'Mock wallet credit',
            createdAt,
            retailer: {
              userId: 'user-2',
              name: 'No Profile User',
              phone: '7777777777',
              shopName: null,
            },
          },
        ],
        page: 2,
        limit: 20,
        total: 42,
        totalPages: 3,
      });

      expect(Object.keys(result.items[0])).toEqual([
        'id',
        'type',
        'status',
        'amountInPaise',
        'description',
        'createdAt',
        'retailer',
      ]);
      expect(Object.keys(result.items[0].retailer)).toEqual([
        'userId',
        'name',
        'phone',
        'shopName',
      ]);
    });

    it('returns empty items for a page beyond the end and totalPages 0 when total is 0', async () => {
      mockTxFindMany.mockResolvedValue([]);
      mockTxCount.mockResolvedValue(0);

      const result = await service.getTransactions({ page: 5, limit: 20 });

      expect(mockTxFindMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
          skip: 80,
          take: 20,
        }),
      );
      expect(result).toEqual({
        items: [],
        page: 5,
        limit: 20,
        total: 0,
        totalPages: 0,
      });
    });

    it('rejects bad date, impossible date, and from after to with BadRequestException (400)', async () => {
      await expect(
        service.getTransactions({ page: 1, limit: 20, from: '26-12-01' }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getTransactions({ page: 1, limit: 20, to: '2026-02-30' }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.getTransactions({
          page: 1,
          limit: 20,
          from: '2026-12-27',
          to: '2026-12-26',
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
