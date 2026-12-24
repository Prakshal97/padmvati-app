import { Body, Controller, Get, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { MockCreditDto } from './dto/mock-credit.dto';
import { WalletService } from './wallet.service';
import type { MockCreditResult, WalletBalance } from './wallet.service';

@Controller('wallet/me')
@UseGuards(JwtAuthGuard)
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('balance')
  async getBalance(@CurrentUser() currentUser: JwtPayload | undefined): Promise<WalletBalance> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletService.getBalance(currentUser.sub);
  }

  @Post('mock-credit')
  async mockCredit(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Body() dto: MockCreditDto,
  ): Promise<MockCreditResult> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletService.mockCredit(currentUser.sub, dto.amountInPaise);
  }
}
