import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import {
  KycStatus,
  RETAILER_PROFILE_SELECT,
  RETAILER_PROFILE_WITH_USER_SELECT,
  type ReviewableKycStatus,
} from './retailers.constants';
import type { CreateRetailerProfileDto } from './dto/create-retailer-profile.dto';

export interface RetailerProfileView {
  id: string;
  userId: string;
  shopName: string;
  address: string;
  kycStatus: KycStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface RetailerProfileWithUserView extends RetailerProfileView {
  user: {
    name: string;
    phone: string;
  };
}

@Injectable()
export class RetailersService {
  constructor(private readonly prisma: PrismaService) {}

  async createProfile(userId: string, dto: CreateRetailerProfileDto): Promise<RetailerProfileView> {
    const existing = await this.prisma.client.retailerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException('Retailer profile already exists for this user');
    }

    try {
      return await this.prisma.client.retailerProfile.create({
        data: {
          userId,
          shopName: dto.shopName,
          address: dto.address,
          kycStatus: KycStatus.PENDING,
        },
        select: RETAILER_PROFILE_SELECT,
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('Retailer profile already exists for this user');
      }
      throw error;
    }
  }

  async getMyProfile(userId: string): Promise<RetailerProfileView> {
    const profile = await this.prisma.client.retailerProfile.findUnique({
      where: { userId },
      select: RETAILER_PROFILE_SELECT,
    });

    if (!profile) {
      throw new NotFoundException('Retailer profile not found');
    }

    return profile;
  }

  async findAll(kycStatus?: KycStatus): Promise<RetailerProfileWithUserView[]> {
    return this.prisma.client.retailerProfile.findMany({
      where: kycStatus ? { kycStatus } : undefined,
      select: RETAILER_PROFILE_WITH_USER_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  async updateKycStatus(id: string, kycStatus: ReviewableKycStatus): Promise<RetailerProfileView> {
    const existing = await this.prisma.client.retailerProfile.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('Retailer profile not found');
    }

    return this.prisma.client.retailerProfile.update({
      where: { id },
      data: { kycStatus },
      select: RETAILER_PROFILE_SELECT,
    });
  }

  async getKycStatusByUserId(userId: string): Promise<KycStatus | null> {
    const profile = await this.prisma.client.retailerProfile.findUnique({
      where: { userId },
      select: { kycStatus: true },
    });

    return profile ? profile.kycStatus : null;
  }
}
