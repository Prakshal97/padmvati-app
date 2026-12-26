import {
  Body,
  Controller,
  Get,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { MockCreditDto } from './dto/mock-credit.dto';
import { TransactionHistoryQueryDto } from './dto/transaction-history-query.dto';
import { WalletStatementQueryDto } from './dto/wallet-statement-query.dto';
import { WalletService } from './wallet.service';
import type {
  MockCreditResult,
  TransactionHistory,
  WalletBalance,
  WalletStatement,
} from './wallet.service';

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

  @Get('transactions')
  async getTransactions(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Query() query: TransactionHistoryQueryDto,
  ): Promise<TransactionHistory> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletService.getTransactions(currentUser.sub, query.page, query.limit);
  }

  @Get('statement')
  async getStatement(
    @CurrentUser() currentUser: JwtPayload | undefined,
    @Query() query: WalletStatementQueryDto,
  ): Promise<WalletStatement> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.walletService.getStatement(currentUser.sub, query);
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
