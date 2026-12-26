import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@padmavati/database';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ReportingTransactionsQueryDto } from './dto/reporting-transactions-query.dto';
import { ReportingController } from './reporting.controller';
import type { ReportingService } from './reporting.service';

describe('ReportingController', () => {
  const mockGetOverview = jest.fn();
  const mockGetTransactions = jest.fn();

  const mockReportingService = {
    getOverview: mockGetOverview,
    getTransactions: mockGetTransactions,
  } as unknown as ReportingService;

  const controller = new ReportingController(mockReportingService);
  const rolesGuard = new RolesGuard(new Reflector());
  const validationPipe = new ValidationPipe({ whitelist: true, transform: true });

  const createContextForHandler = (
    handler: (...args: never[]) => unknown,
    role: Role,
  ): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => ReportingController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: 'user-1', phone: '9999999999', role },
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects RETAILER with ForbiddenException (403) on both routes', () => {
    const overviewCtx = createContextForHandler(
      ReportingController.prototype.getOverview as (...args: never[]) => unknown,
      Role.RETAILER,
    );
    const txCtx = createContextForHandler(
      ReportingController.prototype.getTransactions as (...args: never[]) => unknown,
      Role.RETAILER,
    );

    expect(() => rolesGuard.canActivate(overviewCtx)).toThrow(ForbiddenException);
    expect(() => rolesGuard.canActivate(txCtx)).toThrow(ForbiddenException);
  });

  it('allows ADMIN on both routes', async () => {
    const overviewCtx = createContextForHandler(
      ReportingController.prototype.getOverview as (...args: never[]) => unknown,
      Role.ADMIN,
    );
    const txCtx = createContextForHandler(
      ReportingController.prototype.getTransactions as (...args: never[]) => unknown,
      Role.ADMIN,
    );

    expect(rolesGuard.canActivate(overviewCtx)).toBe(true);
    expect(rolesGuard.canActivate(txCtx)).toBe(true);

    const overview = {
      date: '2026-12-26',
      timezone: 'Asia/Kolkata',
      totalRetailers: 2,
      totalVerifiedRetailers: 1,
      transactions: { totalCount: 0, successfulCount: 0 },
      totalTransactionVolumeInPaise: '0',
      totalCommissionPaidInPaise: '0',
      commissionBasis: 'RECOMPUTED_FROM_ACTIVE_RULES',
    };
    const txResponse = { items: [], page: 1, limit: 20, total: 0, totalPages: 0 };

    mockGetOverview.mockResolvedValue(overview);
    mockGetTransactions.mockResolvedValue(txResponse);

    await expect(controller.getOverview()).resolves.toEqual(overview);
    await expect(controller.getTransactions({ page: 1, limit: 20 })).resolves.toEqual(txResponse);
  });

  it('rejects invalid query params with BadRequestException (400)', async () => {
    await expect(
      validationPipe.transform(
        { page: '0' },
        { type: 'query', metatype: ReportingTransactionsQueryDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      validationPipe.transform(
        { limit: '101' },
        { type: 'query', metatype: ReportingTransactionsQueryDto },
      ),
    ).rejects.toThrow(BadRequestException);

    await expect(
      validationPipe.transform(
        { serviceType: 'UNKNOWN' },
        { type: 'query', metatype: ReportingTransactionsQueryDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
