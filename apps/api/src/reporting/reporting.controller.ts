import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Role } from '@padmavati/database';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ReportingTransactionsQueryDto } from './dto/reporting-transactions-query.dto';
import {
  type ReportingOverviewResponse,
  ReportingService,
  type ReportingTransactionsResponse,
} from './reporting.service';

@Controller('reporting')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class ReportingController {
  constructor(private readonly reportingService: ReportingService) {}

  @Get('overview')
  async getOverview(): Promise<ReportingOverviewResponse> {
    return this.reportingService.getOverview();
  }

  @Get('transactions')
  async getTransactions(
    @Query() query: ReportingTransactionsQueryDto,
  ): Promise<ReportingTransactionsResponse> {
    return this.reportingService.getTransactions(query);
  }
}
