import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { Role } from '@padmavati/database';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { type CommissionRuleView, CommissionService } from './commission.service';
import { CreateCommissionRuleDto } from './dto/create-commission-rule.dto';
import { ListCommissionRulesQueryDto } from './dto/list-commission-rules-query.dto';
import { UpdateCommissionRuleDto } from './dto/update-commission-rule.dto';

@Controller('commission')
export class CommissionController {
  constructor(private readonly commissionService: CommissionService) {}

  @Post('rules')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async createRule(@Body() dto: CreateCommissionRuleDto): Promise<CommissionRuleView> {
    return this.commissionService.createRule(dto);
  }

  @Get('rules')
  @UseGuards(JwtAuthGuard)
  async findAll(@Query() query: ListCommissionRulesQueryDto): Promise<CommissionRuleView[]> {
    return this.commissionService.findAll(query.serviceType);
  }

  @Patch('rules/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async updateRule(
    @Param('id') id: string,
    @Body() dto: UpdateCommissionRuleDto,
  ): Promise<CommissionRuleView> {
    return this.commissionService.updateRule(id, dto);
  }
}
