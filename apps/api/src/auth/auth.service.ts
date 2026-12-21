import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestOtpDto } from './dto/request-otp.dto';
import type { VerifyOtpDto } from './dto/verify-otp.dto';
import type { JwtPayload } from './interfaces/jwt-payload.interface';

const INVALID_CREDENTIALS_MESSAGE = 'Invalid phone number or OTP';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  requestOtp(dto: RequestOtpDto): { message: string } {
    void dto;
    return { message: 'OTP sent' };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<{ accessToken: string }> {
    const stubOtp = this.configService.get<string>('STUB_OTP');
    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });

    if (!stubOtp || !user || dto.code !== stubOtp) {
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
