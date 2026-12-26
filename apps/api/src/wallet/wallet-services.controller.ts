import { Body, Controller, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { BbpsDto } from './dto/bbps.dto';
import { DmtDto } from './dto/dmt.dto';
import { RechargeDto } from './dto/recharge.dto';
import { AepsDto } from './dto/aeps.dto';
import { WalletServicesService } from './wallet-services.service';
import type { AepsResponse, ServiceTransactionResponse } from './wallet-services.service';

@Controller('services')
@UseGuards(JwtAuthGuard)
export class WalletServicesController {
  constructor(private readonly walletServicesService: WalletServicesService) {}

  @Post('recharge')
  async recharge(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Body() dto: RechargeDto,
  ): Promise<ServiceTransactionResponse> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletServicesService.recharge(currentUser.sub, dto);
  }

  @Post('bbps')
  async payBbps(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Body() dto: BbpsDto,
  ): Promise<ServiceTransactionResponse> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletServicesService.payBbps(currentUser.sub, dto);
  }

  @Post('dmt')
  async transferDmt(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Body() dto: DmtDto,
  ): Promise<ServiceTransactionResponse> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletServicesService.transferDmt(currentUser.sub, dto);
  }

  @Post('aeps')
  async aeps(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Body() dto: AepsDto,
  ): Promise<AepsResponse> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletServicesService.aeps(currentUser.sub, dto);
  }
}
