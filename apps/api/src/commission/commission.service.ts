import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import {
  COMMISSION_RULE_SELECT,
  type CommissionType,
  type ServiceType,
} from './commission.constants';
import { validateCommissionValue } from './commission-value.validator';
import type { CreateCommissionRuleDto } from './dto/create-commission-rule.dto';
import type { UpdateCommissionRuleDto } from './dto/update-commission-rule.dto';

export interface CommissionRuleView {
  id: string;
  serviceType: ServiceType;
  type: CommissionType;
  value: Prisma.JsonValue;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class CommissionService {
  constructor(private readonly prisma: PrismaService) {}

  async createRule(dto: CreateCommissionRuleDto): Promise<CommissionRuleView> {
    const validation = validateCommissionValue(dto.type, dto.value);
    if (!validation.valid) {
      throw new BadRequestException(validation.errors);
    }

    const isActive = dto.isActive ?? true;
    const normalizedValue = validation.value as unknown as Prisma.InputJsonValue;

    if (!isActive) {
      return this.prisma.client.commissionRule.create({
        data: {
          serviceType: dto.serviceType,
          type: dto.type,
          value: normalizedValue,
          isActive: false,
        },
        select: COMMISSION_RULE_SELECT,
      });
    }

    return this.prisma.client.$transaction(async (tx) => {
      await tx.commissionRule.updateMany({
        where: {
          serviceType: dto.serviceType,
          isActive: true,
        },
        data: {
          isActive: false,
        },
      });

      return tx.commissionRule.create({
        data: {
          serviceType: dto.serviceType,
          type: dto.type,
          value: normalizedValue,
          isActive: true,
        },
        select: COMMISSION_RULE_SELECT,
      });
    });
  }

  async findAll(serviceType?: ServiceType): Promise<CommissionRuleView[]> {
    return this.prisma.client.commissionRule.findMany({
      where: serviceType ? { serviceType } : undefined,
      select: COMMISSION_RULE_SELECT,
      orderBy: { createdAt: 'desc' },
    });
  }

  async updateRule(id: string, dto: UpdateCommissionRuleDto): Promise<CommissionRuleView> {
    if (dto.type === undefined && dto.value === undefined && dto.isActive === undefined) {
      throw new BadRequestException('At least one of type, value, or isActive must be provided');
    }

    if (dto.type !== undefined && dto.value === undefined) {
      throw new BadRequestException('value is required when changing type');
    }

    const existing = await this.prisma.client.commissionRule.findUnique({
      where: { id },
      select: {
        id: true,
        serviceType: true,
        type: true,
      },
    });

    if (!existing) {
      throw new NotFoundException('Commission rule not found');
    }

    const updateData: Prisma.CommissionRuleUpdateInput = {};

    if (dto.value !== undefined) {
      const effectiveType = dto.type ?? existing.type;
      const validation = validateCommissionValue(effectiveType, dto.value);
      if (!validation.valid) {
        throw new BadRequestException(validation.errors);
      }

      if (dto.type !== undefined) {
        updateData.type = dto.type;
      }
      updateData.value = validation.value as unknown as Prisma.InputJsonValue;
    }

    if (dto.isActive !== undefined) {
      updateData.isActive = dto.isActive;
    }

    if (dto.isActive === true) {
      return this.prisma.client.$transaction(async (tx) => {
        await tx.commissionRule.updateMany({
          where: {
            serviceType: existing.serviceType,
            isActive: true,
            id: { not: id },
          },
          data: {
            isActive: false,
          },
        });

        return tx.commissionRule.update({
          where: { id },
          data: updateData,
          select: COMMISSION_RULE_SELECT,
        });
      });
    }

    return this.prisma.client.commissionRule.update({
      where: { id },
      data: updateData,
      select: COMMISSION_RULE_SELECT,
    });
  }

  async getActiveRule(serviceType: ServiceType): Promise<CommissionRuleView | null> {
    return this.prisma.client.commissionRule.findFirst({
      where: {
        serviceType,
        isActive: true,
      },
      orderBy: { createdAt: 'desc' },
      select: COMMISSION_RULE_SELECT,
    });
  }
}
