import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@padmavati/database';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { CreateRetailerProfileDto } from './dto/create-retailer-profile.dto';
import { ListRetailersQueryDto } from './dto/list-retailers-query.dto';
import { UpdateRetailerKycDto } from './dto/update-retailer-kyc.dto';
import {
  type RetailerProfileView,
  type RetailerProfileWithUserView,
  RetailersService,
} from './retailers.service';

@Controller('retailers')
export class RetailersController {
  constructor(private readonly retailersService: RetailersService) {}

  @Post('me/profile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RETAILER)
  async createMyProfile(
    @Body() dto: CreateRetailerProfileDto,
    @CurrentUser() currentUser: JwtPayload | undefined,
  ): Promise<RetailerProfileView> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.retailersService.createProfile(currentUser.sub, dto);
  }

  @Get('me/profile')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.RETAILER)
  async getMyProfile(
    @CurrentUser() currentUser: JwtPayload | undefined,
  ): Promise<RetailerProfileView> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.retailersService.getMyProfile(currentUser.sub);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async findAll(@Query() query: ListRetailersQueryDto): Promise<RetailerProfileWithUserView[]> {
    return this.retailersService.findAll(query.kycStatus);
  }

  @Patch(':id/kyc')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async updateKycStatus(
    @Param('id') id: string,
    @Body() dto: UpdateRetailerKycDto,
  ): Promise<RetailerProfileView> {
    return this.retailersService.updateKycStatus(id, dto.kycStatus);
  }
}
