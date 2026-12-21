import { Injectable, NotFoundException } from '@nestjs/common';
import type { User } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';

export type PublicUser = Pick<User, 'id' | 'phone' | 'name' | 'role' | 'createdAt'>;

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
}
