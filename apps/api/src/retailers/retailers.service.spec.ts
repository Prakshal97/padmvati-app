import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Prisma } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import {
  KycStatus,
  RETAILER_PROFILE_SELECT,
  RETAILER_PROFILE_WITH_USER_SELECT,
} from './retailers.constants';
import { RetailersService } from './retailers.service';

describe('RetailersService', () => {
  let service: RetailersService;

  const mockFindUnique = jest.fn();
  const mockFindMany = jest.fn();
  const mockCreate = jest.fn();
  const mockUpdate = jest.fn();

  const baseProfile = {
    id: 'profile-uuid-1',
    userId: 'user-uuid-1',
    shopName: 'Padmavati Telecom',
    address: '123 Main Bazaar, Jaipur',
    kycStatus: KycStatus.PENDING,
    createdAt: new Date('2026-12-24T10:00:00.000Z'),
    updatedAt: new Date('2026-12-24T10:00:00.000Z'),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RetailersService,
        {
          provide: PrismaService,
          useValue: {
            client: {
              retailerProfile: {
                findUnique: mockFindUnique,
                findMany: mockFindMany,
                create: mockCreate,
                update: mockUpdate,
              },
            },
          },
        },
      ],
    }).compile();

    service = module.get<RetailersService>(RetailersService);
  });

  describe('createProfile', () => {
    it('creates a retailer profile with kycStatus PENDING', async () => {
      mockFindUnique.mockResolvedValue(null);
      mockCreate.mockResolvedValue(baseProfile);

      const result = await service.createProfile(baseProfile.userId, {
        shopName: baseProfile.shopName,
        address: baseProfile.address,
      });

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { userId: baseProfile.userId },
        select: { id: true },
      });
      expect(mockCreate).toHaveBeenCalledWith({
        data: {
          userId: baseProfile.userId,
          shopName: baseProfile.shopName,
          address: baseProfile.address,
          kycStatus: KycStatus.PENDING,
        },
        select: RETAILER_PROFILE_SELECT,
      });
      expect(result).toEqual(baseProfile);
    });

    it('throws ConflictException (409) if profile already exists', async () => {
      mockFindUnique.mockResolvedValue({ id: baseProfile.id });

      await expect(
        service.createProfile(baseProfile.userId, {
          shopName: baseProfile.shopName,
          address: baseProfile.address,
        }),
      ).rejects.toThrow(ConflictException);
      expect(mockCreate).not.toHaveBeenCalled();
    });

    it('converts Prisma P2002 unique-constraint error into ConflictException (409)', async () => {
      mockFindUnique.mockResolvedValue(null);
      const uniqueError = new Prisma.PrismaClientKnownRequestError('Unique constraint failed', {
        code: 'P2002',
        clientVersion: '7.10.1',
      });
      mockCreate.mockRejectedValue(uniqueError);

      await expect(
        service.createProfile(baseProfile.userId, {
          shopName: baseProfile.shopName,
          address: baseProfile.address,
        }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('getMyProfile', () => {
    it('returns the retailer profile for the caller', async () => {
      mockFindUnique.mockResolvedValue(baseProfile);

      const result = await service.getMyProfile(baseProfile.userId);

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { userId: baseProfile.userId },
        select: RETAILER_PROFILE_SELECT,
      });
      expect(result).toEqual(baseProfile);
    });

    it('throws NotFoundException (404) when no profile exists', async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(service.getMyProfile('missing-user')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findAll', () => {
    it('lists all retailer profiles ordered by createdAt ascending when no filter is given', async () => {
      const list = [{ ...baseProfile, user: { name: 'Test Retailer', phone: '8888888888' } }];
      mockFindMany.mockResolvedValue(list);

      const result = await service.findAll();

      expect(mockFindMany).toHaveBeenCalledWith({
        where: undefined,
        select: RETAILER_PROFILE_WITH_USER_SELECT,
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toEqual(list);
    });

    it('filters retailer profiles by kycStatus when provided', async () => {
      const verified = [
        {
          ...baseProfile,
          kycStatus: KycStatus.VERIFIED,
          user: { name: 'Test Retailer', phone: '8888888888' },
        },
      ];
      mockFindMany.mockResolvedValue(verified);

      const result = await service.findAll(KycStatus.VERIFIED);

      expect(mockFindMany).toHaveBeenCalledWith({
        where: { kycStatus: KycStatus.VERIFIED },
        select: RETAILER_PROFILE_WITH_USER_SELECT,
        orderBy: { createdAt: 'asc' },
      });
      expect(result).toEqual(verified);
    });
  });

  describe('updateKycStatus', () => {
    it('updates kycStatus to VERIFIED and REJECTED', async () => {
      const verifiedProfile = { ...baseProfile, kycStatus: KycStatus.VERIFIED };
      const rejectedProfile = { ...baseProfile, kycStatus: KycStatus.REJECTED };

      mockFindUnique.mockResolvedValue({ id: baseProfile.id });
      mockUpdate.mockResolvedValueOnce(verifiedProfile).mockResolvedValueOnce(rejectedProfile);

      await expect(service.updateKycStatus(baseProfile.id, KycStatus.VERIFIED)).resolves.toEqual(
        verifiedProfile,
      );
      await expect(service.updateKycStatus(baseProfile.id, KycStatus.REJECTED)).resolves.toEqual(
        rejectedProfile,
      );

      expect(mockUpdate).toHaveBeenNthCalledWith(1, {
        where: { id: baseProfile.id },
        data: { kycStatus: KycStatus.VERIFIED },
        select: RETAILER_PROFILE_SELECT,
      });
      expect(mockUpdate).toHaveBeenNthCalledWith(2, {
        where: { id: baseProfile.id },
        data: { kycStatus: KycStatus.REJECTED },
        select: RETAILER_PROFILE_SELECT,
      });
    });

    it('throws NotFoundException (404) for an unknown profile id', async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(service.updateKycStatus('unknown-id', KycStatus.VERIFIED)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockUpdate).not.toHaveBeenCalled();
    });
  });

  describe('getKycStatusByUserId', () => {
    it('returns the kycStatus when a profile exists', async () => {
      mockFindUnique.mockResolvedValue({ kycStatus: KycStatus.VERIFIED });

      await expect(service.getKycStatusByUserId(baseProfile.userId)).resolves.toBe(
        KycStatus.VERIFIED,
      );
      expect(mockFindUnique).toHaveBeenCalledWith({
        where: { userId: baseProfile.userId },
        select: { kycStatus: true },
      });
    });

    it('returns null when no profile exists', async () => {
      mockFindUnique.mockResolvedValue(null);

      await expect(service.getKycStatusByUserId('missing-user')).resolves.toBeNull();
    });
  });
});
