import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@padmavati/database';
import { RolesGuard } from '../auth/guards/roles.guard';
import { UsersController } from './users.controller';
import type { UsersService } from './users.service';

describe('UsersController', () => {
  const mockFindById = jest.fn();
  const mockFindAll = jest.fn();
  const mockUpdateActiveStatus = jest.fn();

  const mockUsersService = {
    findById: mockFindById,
    findAll: mockFindAll,
    updateActiveStatus: mockUpdateActiveStatus,
  } as unknown as UsersService;

  const controller = new UsersController(mockUsersService);
  const rolesGuard = new RolesGuard(new Reflector());

  const createContextForHandler = (
    handler: (...args: never[]) => unknown,
    role: Role,
  ): ExecutionContext =>
    ({
      getHandler: () => handler,
      getClass: () => UsersController,
      switchToHttp: () => ({
        getRequest: () => ({
          user: { sub: 'user-1', phone: '8888888888', role },
        }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns all users with isActive from GET /users for an ADMIN', async () => {
    const users = [
      {
        id: 'admin-1',
        phone: '9999999999',
        name: 'Admin User',
        role: Role.ADMIN,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        isActive: true,
      },
      {
        id: 'retailer-1',
        phone: '8888888888',
        name: 'Test Retailer',
        role: Role.RETAILER,
        createdAt: new Date('2026-01-02T00:00:00.000Z'),
        isActive: false,
      },
    ];
    mockFindAll.mockResolvedValue(users);

    const ctx = createContextForHandler(
      UsersController.prototype.findAll as (...args: never[]) => unknown,
      Role.ADMIN,
    );
    expect(rolesGuard.canActivate(ctx)).toBe(true);

    const result = await controller.findAll();
    expect(result).toEqual(users);
  });

  it('rejects a RETAILER with ForbiddenException (403) on GET /users and PATCH /users/:id', () => {
    const findAllCtx = createContextForHandler(
      UsersController.prototype.findAll as (...args: never[]) => unknown,
      Role.RETAILER,
    );
    const updateCtx = createContextForHandler(
      UsersController.prototype.updateActiveStatus as (...args: never[]) => unknown,
      Role.RETAILER,
    );

    expect(() => rolesGuard.canActivate(findAllCtx)).toThrow(ForbiddenException);
    expect(() => rolesGuard.canActivate(updateCtx)).toThrow(ForbiddenException);
  });

  it('delegates PATCH /users/:id to UsersService.updateActiveStatus', async () => {
    const updated = {
      id: 'retailer-1',
      phone: '8888888888',
      name: 'Test Retailer',
      role: Role.RETAILER,
      createdAt: new Date('2026-01-02T00:00:00.000Z'),
      isActive: false,
    };
    mockUpdateActiveStatus.mockResolvedValue(updated);

    const result = await controller.updateActiveStatus(
      'retailer-1',
      { isActive: false },
      { sub: 'admin-1', phone: '9999999999', role: Role.ADMIN },
    );

    expect(mockUpdateActiveStatus).toHaveBeenCalledWith('retailer-1', false, 'admin-1');
    expect(result).toEqual(updated);
  });
});
