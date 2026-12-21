import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import { Role } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  const mockFindUnique = jest.fn();
  const mockSignAsync = jest.fn();
  const mockConfigGet = jest.fn();

  const mockUser = {
    id: 'user-uuid-1',
    phone: '8888888888',
    name: 'Test Retailer',
    role: Role.RETAILER,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockConfigGet.mockReturnValue('123456');

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: mockFindUnique,
            },
          },
        },
        {
          provide: JwtService,
          useValue: {
            signAsync: mockSignAsync,
          },
        },
        {
          provide: ConfigService,
          useValue: {
            get: mockConfigGet,
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('returns an accessToken for a valid phone and matching STUB_OTP', async () => {
    mockFindUnique.mockResolvedValue(mockUser);
    mockSignAsync.mockResolvedValue('signed-jwt-token');

    const result = await service.verifyOtp({ phone: '8888888888', code: '123456' });

    expect(mockFindUnique).toHaveBeenCalledWith({ where: { phone: '8888888888' } });
    expect(mockSignAsync).toHaveBeenCalledWith({
      sub: mockUser.id,
      phone: mockUser.phone,
      role: mockUser.role,
    });
    expect(result).toEqual({ accessToken: 'signed-jwt-token' });
  });

  it('throws BadRequestException with generic message for wrong OTP code', async () => {
    mockFindUnique.mockResolvedValue(mockUser);

    await expect(service.verifyOtp({ phone: '8888888888', code: '000000' })).rejects.toThrow(
      new BadRequestException('Invalid phone number or OTP'),
    );
    expect(mockSignAsync).not.toHaveBeenCalled();
  });

  it('throws BadRequestException with the same generic message for unknown phone', async () => {
    mockFindUnique.mockResolvedValue(null);

    await expect(service.verifyOtp({ phone: '7777777777', code: '123456' })).rejects.toThrow(
      new BadRequestException('Invalid phone number or OTP'),
    );
    expect(mockSignAsync).not.toHaveBeenCalled();
  });
});
