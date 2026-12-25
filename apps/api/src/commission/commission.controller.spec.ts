import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@padmavati/database';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CommissionType, ServiceType } from './commission.constants';
import { CommissionController } from './commission.controller';
import type { CommissionService } from './commission.service';
import { ListCommissionRulesQueryDto } from './dto/list-commission-rules-query.dto';

describe('CommissionController', () => {
  const mockCreateRule = jest.fn();
  const mockFindAll = jest.fn();
  const mockUpdateRule = jest.fn();

  const mockCommissionService = {
    createRule: mockCreateRule,
    findAll: mockFindAll,
    updateRule: mockUpdateRule,
  } as unknown as CommissionService;

  const controller = new CommissionController(mockCommissionService);
  const rolesGuard = new RolesGuard(new Reflector());

  const createContextForHandler = (
    handler: (...args: never[]) => unknown,
    role: Role,
  ): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => CommissionController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: 'user-1', phone: '9999999999', role },
        }),
      }),
    }) as unknown as ExecutionContext;

  const baseRule = {
    id: 'rule-1',
    serviceType: ServiceType.RECHARGE,
    type: CommissionType.FIXED,
    value: { amountPaise: 500 },
    isActive: true,
    createdAt: new Date('2026-12-25T08:00:00.000Z'),
    updatedAt: new Date('2026-12-25T08:00:00.000Z'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects RETAILER with ForbiddenException (403) on POST and PATCH routes', () => {
    const createCtx = createContextForHandler(
      CommissionController.prototype.createRule as (...args: never[]) => unknown,
      Role.RETAILER,
    );
    const updateCtx = createContextForHandler(
      CommissionController.prototype.updateRule as (...args: never[]) => unknown,
      Role.RETAILER,
    );

    expect(() => rolesGuard.canActivate(createCtx)).toThrow(ForbiddenException);
    expect(() => rolesGuard.canActivate(updateCtx)).toThrow(ForbiddenException);
  });

  it('allows ADMIN on POST and PATCH routes', async () => {
    const createCtx = createContextForHandler(
      CommissionController.prototype.createRule as (...args: never[]) => unknown,
      Role.ADMIN,
    );
    const updateCtx = createContextForHandler(
      CommissionController.prototype.updateRule as (...args: never[]) => unknown,
      Role.ADMIN,
    );

    expect(rolesGuard.canActivate(createCtx)).toBe(true);
    expect(rolesGuard.canActivate(updateCtx)).toBe(true);

    mockCreateRule.mockResolvedValue(baseRule);
    mockUpdateRule.mockResolvedValue({ ...baseRule, isActive: false });

    await expect(
      controller.createRule({
        serviceType: ServiceType.RECHARGE,
        type: CommissionType.FIXED,
        value: { amountPaise: 500 },
      }),
    ).resolves.toEqual(baseRule);
    await expect(controller.updateRule(baseRule.id, { isActive: false })).resolves.toEqual({
      ...baseRule,
      isActive: false,
    });
  });

  it('allows both ADMIN and RETAILER on GET /commission/rules', async () => {
    const adminCtx = createContextForHandler(
      CommissionController.prototype.findAll as (...args: never[]) => unknown,
      Role.ADMIN,
    );
    const retailerCtx = createContextForHandler(
      CommissionController.prototype.findAll as (...args: never[]) => unknown,
      Role.RETAILER,
    );

    expect(rolesGuard.canActivate(adminCtx)).toBe(true);
    expect(rolesGuard.canActivate(retailerCtx)).toBe(true);

    mockFindAll.mockResolvedValue([baseRule]);
    await expect(controller.findAll({ serviceType: ServiceType.RECHARGE })).resolves.toEqual([
      baseRule,
    ]);
  });

  it('rejects an invalid serviceType query parameter with BadRequestException (400)', async () => {
    const pipe = new ValidationPipe({ whitelist: true, transform: true });

    await expect(
      pipe.transform(
        { serviceType: 'INVALID_SERVICE' },
        { type: 'query', metatype: ListCommissionRulesQueryDto },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
