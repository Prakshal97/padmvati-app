import { BadRequestException, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, type TestingModule } from '@nestjs/testing';
import { Role } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import { INVALID_CREDENTIALS_MESSAGE, OTP_TTL_MS } from './auth.constants';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let service: AuthService;
  let loggerLogSpy: jest.SpyInstance;

  const mockUserFindUnique = jest.fn();
  const mockOtpFindFirst = jest.fn();
  const mockOtpUpdateMany = jest.fn();
  const mockOtpCreate = jest.fn();
  const mockSignAsync = jest.fn();

  const activeUser = {
    id: 'user-uuid-1',
    phone: '8888888888',
    role: Role.RETAILER,
    isActive: true,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    loggerLogSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: mockUserFindUnique,
            },
            client: {
              otpCode: {
                findFirst: mockOtpFindFirst,
                updateMany: mockOtpUpdateMany,
                create: mockOtpCreate,
              },
            },
          },
        },
        {
          provide: JwtService,
          useValue: {
            signAsync: mockSignAsync,
          },
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    loggerLogSpy.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
    loggerLogSpy.mockRestore();
  });

  describe('requestOtp', () => {
    it('consumes prior unconsumed OTPs, stores a new 6-digit OTP expiring in 5 minutes, and logs it for an active user', async () => {
      const fixedNow = new Date('2026-12-22T12:00:00.000Z');
      jest.useFakeTimers().setSystemTime(fixedNow);

      mockUserFindUnique.mockResolvedValue({ id: activeUser.id, isActive: true });
      mockOtpUpdateMany.mockResolvedValue({ count: 1 });
      mockOtpCreate.mockResolvedValue({ id: 'otp-1' });

      const result = await service.requestOtp({ phone: activeUser.phone });

      expect(result).toEqual({ message: 'OTP sent' });
      expect(mockOtpUpdateMany).toHaveBeenCalledWith({
        where: { phone: activeUser.phone, consumedAt: null },
        data: { consumedAt: fixedNow },
      });
      expect(mockOtpCreate).toHaveBeenCalledTimes(1);

      const createArg = mockOtpCreate.mock.calls[0][0];
      expect(createArg.data.phone).toBe(activeUser.phone);
      expect(createArg.data.code).toMatch(/^\d{6}$/);
      expect(createArg.data.expiresAt).toEqual(new Date(fixedNow.getTime() + OTP_TTL_MS));
      expect(loggerLogSpy).toHaveBeenCalledWith(
        `OTP for ${activeUser.phone}: ${createArg.data.code}`,
      );
    });

    it('stores nothing and logs nothing for an unknown phone while returning 200 message', async () => {
      mockUserFindUnique.mockResolvedValue(null);

      const result = await service.requestOtp({ phone: '7777777777' });

      expect(result).toEqual({ message: 'OTP sent' });
      expect(mockOtpUpdateMany).not.toHaveBeenCalled();
      expect(mockOtpCreate).not.toHaveBeenCalled();
      expect(loggerLogSpy).not.toHaveBeenCalled();
    });

    it('stores nothing and logs nothing for an inactive user while returning 200 message', async () => {
      mockUserFindUnique.mockResolvedValue({ id: activeUser.id, isActive: false });

      const result = await service.requestOtp({ phone: activeUser.phone });

      expect(result).toEqual({ message: 'OTP sent' });
      expect(mockOtpUpdateMany).not.toHaveBeenCalled();
      expect(mockOtpCreate).not.toHaveBeenCalled();
      expect(loggerLogSpy).not.toHaveBeenCalled();
    });
  });

  describe('verifyOtp', () => {
    it('consumes a valid OTP and returns an accessToken for an active user', async () => {
      const fixedNow = new Date('2026-12-22T12:00:00.000Z');
      jest.useFakeTimers().setSystemTime(fixedNow);

      mockOtpFindFirst.mockResolvedValue({ id: 'otp-valid-1' });
      mockOtpUpdateMany.mockResolvedValue({ count: 1 });
      mockUserFindUnique.mockResolvedValue(activeUser);
      mockSignAsync.mockResolvedValue('signed-jwt-token');

      const result = await service.verifyOtp({ phone: activeUser.phone, code: '123456' });

      expect(mockOtpFindFirst).toHaveBeenCalledWith({
        where: {
          phone: activeUser.phone,
          code: '123456',
          consumedAt: null,
          expiresAt: { gt: fixedNow },
        },
        orderBy: { createdAt: 'desc' },
      });
      expect(mockOtpUpdateMany).toHaveBeenCalledWith({
        where: { id: 'otp-valid-1', consumedAt: null },
        data: { consumedAt: fixedNow },
      });
      expect(mockSignAsync).toHaveBeenCalledWith({
        sub: activeUser.id,
        phone: activeUser.phone,
        role: activeUser.role,
      });
      expect(result).toEqual({ accessToken: 'signed-jwt-token' });
    });

    it('throws generic BadRequestException for wrong OTP code', async () => {
      mockOtpFindFirst.mockResolvedValue(null);

      await expect(service.verifyOtp({ phone: activeUser.phone, code: '000000' })).rejects.toThrow(
        new BadRequestException(INVALID_CREDENTIALS_MESSAGE),
      );
      expect(mockOtpUpdateMany).not.toHaveBeenCalled();
      expect(mockSignAsync).not.toHaveBeenCalled();
    });

    it('throws generic BadRequestException for expired OTP code', async () => {
      const fixedNow = new Date('2026-12-22T12:06:00.000Z');
      jest.useFakeTimers().setSystemTime(fixedNow);
      mockOtpFindFirst.mockResolvedValue(null);

      await expect(service.verifyOtp({ phone: activeUser.phone, code: '123456' })).rejects.toThrow(
        new BadRequestException(INVALID_CREDENTIALS_MESSAGE),
      );
      expect(mockOtpFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            expiresAt: { gt: fixedNow },
          }),
        }),
      );
      expect(mockSignAsync).not.toHaveBeenCalled();
    });

    it('throws generic BadRequestException for already consumed OTP code', async () => {
      mockOtpFindFirst.mockResolvedValue(null);

      await expect(service.verifyOtp({ phone: activeUser.phone, code: '123456' })).rejects.toThrow(
        new BadRequestException(INVALID_CREDENTIALS_MESSAGE),
      );
      expect(mockOtpFindFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            consumedAt: null,
          }),
        }),
      );
      expect(mockSignAsync).not.toHaveBeenCalled();
    });

    it('throws generic BadRequestException when OTP was concurrently consumed', async () => {
      mockOtpFindFirst.mockResolvedValue({ id: 'otp-race-1' });
      mockOtpUpdateMany.mockResolvedValue({ count: 0 });

      await expect(service.verifyOtp({ phone: activeUser.phone, code: '123456' })).rejects.toThrow(
        new BadRequestException(INVALID_CREDENTIALS_MESSAGE),
      );
      expect(mockSignAsync).not.toHaveBeenCalled();
    });

    it('throws generic BadRequestException for unknown phone', async () => {
      mockOtpFindFirst.mockResolvedValue({ id: 'otp-orphan-1' });
      mockOtpUpdateMany.mockResolvedValue({ count: 1 });
      mockUserFindUnique.mockResolvedValue(null);

      await expect(service.verifyOtp({ phone: '7777777777', code: '123456' })).rejects.toThrow(
        new BadRequestException(INVALID_CREDENTIALS_MESSAGE),
      );
      expect(mockSignAsync).not.toHaveBeenCalled();
    });

    it('throws generic BadRequestException for inactive user', async () => {
      mockOtpFindFirst.mockResolvedValue({ id: 'otp-valid-1' });
      mockOtpUpdateMany.mockResolvedValue({ count: 1 });
      mockUserFindUnique.mockResolvedValue({ ...activeUser, isActive: false });

      await expect(service.verifyOtp({ phone: activeUser.phone, code: '123456' })).rejects.toThrow(
        new BadRequestException(INVALID_CREDENTIALS_MESSAGE),
      );
      expect(mockSignAsync).not.toHaveBeenCalled();
    });
  });
});
