import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@padmavati/database';
import { RolesGuard } from '../auth/guards/roles.guard';
import { KycStatus } from './retailers.constants';
import { RetailersController } from './retailers.controller';
import type { RetailersService } from './retailers.service';

describe('RetailersController', () => {
  const mockCreateProfile = jest.fn();
  const mockGetMyProfile = jest.fn();
  const mockFindAll = jest.fn();
  const mockUpdateKycStatus = jest.fn();

  const mockRetailersService = {
    createProfile: mockCreateProfile,
    getMyProfile: mockGetMyProfile,
    findAll: mockFindAll,
    updateKycStatus: mockUpdateKycStatus,
  } as unknown as RetailersService;

  const controller = new RetailersController(mockRetailersService);
  const rolesGuard = new RolesGuard(new Reflector());

  const createContextForHandler = (
    handler: (...args: never[]) => unknown,
    role: Role,
  ): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => RetailersController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: 'user-1', phone: '8888888888', role },
        }),
      }),
    }) as unknown as ExecutionContext;

  const baseProfile = {
    id: 'profile-1',
    userId: 'user-1',
    shopName: 'Padmavati Telecom',
    address: '123 Main Bazaar',
    kycStatus: KycStatus.PENDING,
    createdAt: new Date('2026-12-24T10:00:00.000Z'),
    updatedAt: new Date('2026-12-24T10:00:00.000Z'),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows RETAILER to call POST /retailers/me/profile and GET /retailers/me/profile', async () => {
    const createCtx = createContextForHandler(
      RetailersController.prototype.createMyProfile as (...args: never[]) => unknown,
      Role.RETAILER,
    );
    const getCtx = createContextForHandler(
      RetailersController.prototype.getMyProfile as (...args: never[]) => unknown,
      Role.RETAILER,
    );

    expect(rolesGuard.canActivate(createCtx)).toBe(true);
    expect(rolesGuard.canActivate(getCtx)).toBe(true);

    mockCreateProfile.mockResolvedValue(baseProfile);
    mockGetMyProfile.mockResolvedValue(baseProfile);

    const user = { sub: 'user-1', phone: '8888888888', role: Role.RETAILER };
    await expect(
      controller.createMyProfile(
        { shopName: baseProfile.shopName, address: baseProfile.address },
        user,
      ),
    ).resolves.toEqual(baseProfile);
    await expect(controller.getMyProfile(user)).resolves.toEqual(baseProfile);
  });

  it('rejects ADMIN with ForbiddenException (403) on me/profile routes', () => {
    const createCtx = createContextForHandler(
      RetailersController.prototype.createMyProfile as (...args: never[]) => unknown,
      Role.ADMIN,
    );
    const getCtx = createContextForHandler(
      RetailersController.prototype.getMyProfile as (...args: never[]) => unknown,
      Role.ADMIN,
    );

    expect(() => rolesGuard.canActivate(createCtx)).toThrow(ForbiddenException);
    expect(() => rolesGuard.canActivate(getCtx)).toThrow(ForbiddenException);
  });

  it('rejects RETAILER with ForbiddenException (403) on GET /retailers and PATCH /retailers/:id/kyc', () => {
    const findAllCtx = createContextForHandler(
      RetailersController.prototype.findAll as (...args: never[]) => unknown,
      Role.RETAILER,
    );
    const updateCtx = createContextForHandler(
      RetailersController.prototype.updateKycStatus as (...args: never[]) => unknown,
      Role.RETAILER,
    );

    expect(() => rolesGuard.canActivate(findAllCtx)).toThrow(ForbiddenException);
    expect(() => rolesGuard.canActivate(updateCtx)).toThrow(ForbiddenException);
  });

  it('allows ADMIN on GET /retailers and PATCH /retailers/:id/kyc', async () => {
    const findAllCtx = createContextForHandler(
      RetailersController.prototype.findAll as (...args: never[]) => unknown,
      Role.ADMIN,
    );
    const updateCtx = createContextForHandler(
      RetailersController.prototype.updateKycStatus as (...args: never[]) => unknown,
      Role.ADMIN,
    );

    expect(rolesGuard.canActivate(findAllCtx)).toBe(true);
    expect(rolesGuard.canActivate(updateCtx)).toBe(true);

    const list = [{ ...baseProfile, user: { name: 'Test Retailer', phone: '8888888888' } }];
    const updated = { ...baseProfile, kycStatus: KycStatus.VERIFIED };
    mockFindAll.mockResolvedValue(list);
    mockUpdateKycStatus.mockResolvedValue(updated);

    await expect(controller.findAll({ kycStatus: KycStatus.PENDING })).resolves.toEqual(list);
    await expect(
      controller.updateKycStatus(baseProfile.id, { kycStatus: KycStatus.VERIFIED }),
    ).resolves.toEqual(updated);
  });
});
