import { randomInt } from 'node:crypto';
import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { INVALID_CREDENTIALS_MESSAGE, OTP_TTL_MS } from './auth.constants';
import type { RequestOtpDto } from './dto/request-otp.dto';
import type { VerifyOtpDto } from './dto/verify-otp.dto';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async requestOtp(dto: RequestOtpDto): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
      select: { id: true, isActive: true },
    });

    if (user && user.isActive) {
      const now = new Date();
      const code = randomInt(100000, 1000000).toString();
      const expiresAt = new Date(now.getTime() + OTP_TTL_MS);

      await this.prisma.client.otpCode.updateMany({
        where: {
          phone: dto.phone,
          consumedAt: null,
        },
        data: {
          consumedAt: now,
        },
      });

      await this.prisma.client.otpCode.create({
        data: {
          phone: dto.phone,
          code,
          expiresAt,
        },
      });

      this.logger.log(`OTP for ${dto.phone}: ${code}`);
    }

    return { message: 'OTP sent' };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<{ accessToken: string }> {
    const now = new Date();

    const otpRecord = await this.prisma.client.otpCode.findFirst({
      where: {
        phone: dto.phone,
        code: dto.code,
        consumedAt: null,
        expiresAt: {
          gt: now,
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (!otpRecord) {
      throw new BadRequestException(INVALID_CREDENTIALS_MESSAGE);
    }

    const consumed = await this.prisma.client.otpCode.updateMany({
      where: {
        id: otpRecord.id,
        consumedAt: null,
      },
      data: {
        consumedAt: now,
      },
    });

    if (consumed.count !== 1) {
      throw new BadRequestException(INVALID_CREDENTIALS_MESSAGE);
    }

    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
      select: {
        id: true,
        phone: true,
        role: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new BadRequestException(INVALID_CREDENTIALS_MESSAGE);
    }

    const payload: JwtPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload);
    return { accessToken };
  }
}
