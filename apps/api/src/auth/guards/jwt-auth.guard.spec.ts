import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const mockJwtService = {
    verifyAsync: jest.fn(),
  } as unknown as JwtService;

  const mockConfigService = {
    getOrThrow: jest.fn().mockReturnValue('test-secret'),
  } as unknown as ConfigService;

  const guard = new JwtAuthGuard(mockJwtService, mockConfigService);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('rejects a request with a missing Authorization header', async () => {
    const mockContext = {
      switchToHttp: () => ({
        getRequest: () => ({ headers: {} }),
      }),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(mockContext)).rejects.toThrow(UnauthorizedException);
    expect(mockJwtService.verifyAsync).not.toHaveBeenCalled();
  });
});
