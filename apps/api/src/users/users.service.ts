import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';

export type PublicUser = Pick<User, 'id' | 'phone' | 'name' | 'role' | 'createdAt'>;
export type AdminUserView = Pick<User, 'id' | 'phone' | 'name' | 'role' | 'createdAt' | 'isActive'>;

const ADMIN_USER_SELECT = {
  id: true,
  phone: true,
  name: true,
  role: true,
  createdAt: true,
  isActive: true,
} as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<PublicUser> {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        phone: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return user;
  }

  async findAll(): Promise<AdminUserView[]> {
    return this.prisma.user.findMany({
      select: ADMIN_USER_SELECT,
      orderBy: { createdAt: 'asc' },
    });
  }

  async updateActiveStatus(id: string, isActive: boolean, actorId: string): Promise<AdminUserView> {
    if (id === actorId) {
      throw new BadRequestException('An admin cannot deactivate themselves');
    }

    const existing = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existing) {
      throw new NotFoundException('User not found');
    }

    return this.prisma.user.update({
      where: { id },
      data: { isActive },
      select: ADMIN_USER_SELECT,
    });
  }
}
