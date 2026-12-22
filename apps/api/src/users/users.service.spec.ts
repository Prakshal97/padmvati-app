import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { Role } from '@padmavati/database';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let service: UsersService;

  const mockFindUnique = jest.fn();
  const mockFindMany = jest.fn();
  const mockUpdate = jest.fn();

  const adminUser = {
    id: 'admin-uuid',
    phone: '9999999999',
    name: 'Admin User',
    role: Role.ADMIN,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    isActive: true,
  };

  const retailerUser = {
    id: 'retailer-uuid',
    phone: '8888888888',
    name: 'Test Retailer',
    role: Role.RETAILER,
    createdAt: new Date('2026-01-02T00:00:00.000Z'),
    isActive: true,
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: mockFindUnique,
              findMany: mockFindMany,
              update: mockUpdate,
            },
          },
        },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('findById returns public user fields without isActive', async () => {
    const publicUser = {
      id: retailerUser.id,
      phone: retailerUser.phone,
      name: retailerUser.name,
      role: retailerUser.role,
      createdAt: retailerUser.createdAt,
    };
    mockFindUnique.mockResolvedValue(publicUser);

    const result = await service.findById(retailerUser.id);

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { id: retailerUser.id },
      select: {
        id: true,
        phone: true,
        name: true,
        role: true,
        createdAt: true,
      },
    });
    expect(result).toEqual(publicUser);
    expect('isActive' in result).toBe(false);
  });

  it('findAll returns all users with isActive ordered by createdAt ascending', async () => {
    mockFindMany.mockResolvedValue([adminUser, retailerUser]);

    const result = await service.findAll();

    expect(mockFindMany).toHaveBeenCalledWith({
      select: {
        id: true,
        phone: true,
        name: true,
        role: true,
        createdAt: true,
        isActive: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    expect(result).toEqual([adminUser, retailerUser]);
  });

  it('updateActiveStatus updates isActive and returns the updated user view', async () => {
    const updatedUser = { ...retailerUser, isActive: false };
    mockFindUnique.mockResolvedValue({ id: retailerUser.id });
    mockUpdate.mockResolvedValue(updatedUser);

    const result = await service.updateActiveStatus(retailerUser.id, false, adminUser.id);

    expect(mockFindUnique).toHaveBeenCalledWith({
      where: { id: retailerUser.id },
      select: { id: true },
    });
    expect(mockUpdate).toHaveBeenCalledWith({
      where: { id: retailerUser.id },
      data: { isActive: false },
      select: {
        id: true,
        phone: true,
        name: true,
        role: true,
        createdAt: true,
        isActive: true,
      },
    });
    expect(result).toEqual(updatedUser);
  });

  it('updateActiveStatus throws NotFoundException (404) for an unknown id', async () => {
    mockFindUnique.mockResolvedValue(null);

    await expect(service.updateActiveStatus('unknown-id', false, adminUser.id)).rejects.toThrow(
      NotFoundException,
    );
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('updateActiveStatus throws BadRequestException (400) for self-deactivation', async () => {
    await expect(service.updateActiveStatus(adminUser.id, false, adminUser.id)).rejects.toThrow(
      BadRequestException,
    );
    expect(mockFindUnique).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
