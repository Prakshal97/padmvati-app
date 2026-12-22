import { type ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Role } from '@padmavati/database';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const mockGetAllAndOverride = jest.fn();
  const mockReflector = { getAllAndOverride: mockGetAllAndOverride } as unknown as Reflector;
  const guard = new RolesGuard(mockReflector);

  const createContext = (role?: Role): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: role ? { sub: 'u1', phone: '9999999999', role } : undefined }),
      }),
    }) as unknown as ExecutionContext;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('allows ADMIN when ADMIN role is required', () => {
    mockGetAllAndOverride.mockReturnValue([Role.ADMIN]);

    expect(guard.canActivate(createContext(Role.ADMIN))).toBe(true);
  });

  it('rejects RETAILER with ForbiddenException (403) when ADMIN role is required', () => {
    mockGetAllAndOverride.mockReturnValue([Role.ADMIN]);

    expect(() => guard.canActivate(createContext(Role.RETAILER))).toThrow(ForbiddenException);
  });
});
