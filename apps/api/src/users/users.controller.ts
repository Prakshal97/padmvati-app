import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@padmavati/database';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { UpdateUserStatusDto } from './dto/update-user-status.dto';
import { type AdminUserView, type PublicUser, UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async getMe(@CurrentUser() currentUser: JwtPayload | undefined): Promise<PublicUser> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.usersService.findById(currentUser.sub);
  }

  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async findAll(): Promise<AdminUserView[]> {
    return this.usersService.findAll();
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.ADMIN)
  async updateActiveStatus(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @CurrentUser() currentUser: JwtPayload | undefined,
  ): Promise<AdminUserView> {
    if (!currentUser?.sub) {
      throw new UnauthorizedException('Invalid authorization token');
    }

    return this.usersService.updateActiveStatus(id, dto.isActive, currentUser.sub);
  }
}
