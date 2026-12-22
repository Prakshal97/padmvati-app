import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Role } from '@padmavati/database';
import type { PrismaService } from '../../prisma/prisma.service';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const mockVerifyAsync = jest.fn();
  const mockGetOrThrow = jest.fn().mockReturnValue('test-secret');
  const mockUserFindUnique = jest.fn();

  const mockJwtService = { verifyAsync: mockVerifyAsync } as unknown as JwtService;
  const mockConfigService = { getOrThrow: mockGetOrThrow } as unknown as ConfigService;
  const mockPrismaService = {
    user: { findUnique: mockUserFindUnique },
  } as unknown as PrismaService;

  const guard = new JwtAuthGuard(mockJwtService, mockConfigService, mockPrismaService);

  beforeEach(() => {
    jest.clearAllMocks();
    mockGetOrThrow.mockReturnValue('test-secret');
  });

  it('rejects a request with a missing Authorization header', async () => {
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {} }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(mockContext)).rejects.toThrow(UnauthorizedException);
    expect(mockVerifyAsync).not.toHaveBeenCalled();
    expect(mockUserFindUnique).not.toHaveBeenCalled();
  });

  it('rejects a deactivated user with UnauthorizedException (401)', async () => {
    const payload = { sub: 'user-uuid-1', phone: '8888888888', role: Role.RETAILER };
    const request: { headers: Record<string, string>; user?: unknown } = {
      headers: { authorization: 'Bearer valid-token' },
    };
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    mockVerifyAsync.mockResolvedValue(payload);
    mockUserFindUnique.mockResolvedValue({ id: payload.sub, isActive: false });

    await expect(guard.canActivate(mockContext)).rejects.toThrow(UnauthorizedException);
    expect(mockUserFindUnique).toHaveBeenCalledWith({
      where: { id: payload.sub },
      select: { id: true, isActive: true },
    });
    expect(request.user).toBeUndefined();
  });

  it('rejects a deleted user with UnauthorizedException (401)', async () => {
    const payload = { sub: 'deleted-user', phone: '8888888888', role: Role.RETAILER };
    const request: { headers: Record<string, string>; user?: unknown } = {
      headers: { authorization: 'Bearer valid-token' },
    };
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    mockVerifyAsync.mockResolvedValue(payload);
    mockUserFindUnique.mockResolvedValue(null);

    await expect(guard.canActivate(mockContext)).rejects.toThrow(UnauthorizedException);
    expect(request.user).toBeUndefined();
  });

  it('attaches payload to request.user for an active user', async () => {
    const payload = { sub: 'user-uuid-1', phone: '9999999999', role: Role.ADMIN };
    const request: { headers: Record<string, string>; user?: unknown } = {
      headers: { authorization: 'Bearer valid-token' },
    };
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as unknown as ExecutionContext;

    mockVerifyAsync.mockResolvedValue(payload);
    mockUserFindUnique.mockResolvedValue({ id: payload.sub, isActive: true });

    await expect(guard.canActivate(mockContext)).resolves.toBe(true);
    expect(request.user).toEqual(payload);
  });
});
