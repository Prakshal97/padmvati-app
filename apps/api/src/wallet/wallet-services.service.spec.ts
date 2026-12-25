import { ForbiddenException, InternalServerErrorException } from '@nestjs/common';
import { Test, type TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { WalletService } from './wallet.service';
import type { BbpsDto } from './dto/bbps.dto';
import type { DmtDto } from './dto/dmt.dto';
import type { RechargeDto } from './dto/recharge.dto';
import { WalletServicesService } from './wallet-services.service';

describe('WalletServicesService', () => {
  let service: WalletServicesService;

  const queryKyc = jest.fn();
  const applyTransaction = jest.fn();

  beforeEach(async () => {
    jest.clearAllMocks();
    queryKyc.mockResolvedValue([{ kycStatus: 'VERIFIED' }]);
    applyTransaction.mockResolvedValue({
      transactionId: 'transaction-1',
      amountInPaise: '1000',
      balanceInPaise: '4000',
      status: 'SUCCESS',
    });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WalletServicesService,
        {
          provide: PrismaService,
          useValue: {
            client: {
              $queryRaw: queryKyc,
            },
          },
        },
        {
          provide: WalletService,
          useValue: { applyTransaction },
        },
      ],
    }).compile();

    service = module.get<WalletServicesService>(WalletServicesService);
  });

  it('checks KYC before debiting for recharge, BBPS, and DMT', async () => {
    const recharge: RechargeDto = {
      operator: 'Jio',
      phoneNumber: '9876543210',
      amountInPaise: 1000,
    };
    const bbps: BbpsDto = { billerId: 'ELECTRICITY_001', amountInPaise: 1000 };
    const dmt: DmtDto = {
      beneficiaryAccountNumber: '123456789012',
      beneficiaryIfsc: 'HDFC0001234',
      amountInPaise: 1000,
    };

    await expect(service.recharge('user-1', recharge)).resolves.toMatchObject({
      success: true,
      data: {
        transactionId: 'transaction-1',
        type: 'RECHARGE',
        status: 'SUCCESS',
        operator: 'Jio',
        phoneNumber: '9876543210',
      },
    });
    await expect(service.payBbps('user-1', bbps)).resolves.toMatchObject({
      success: true,
      data: { type: 'BBPS', billerId: 'ELECTRICITY_001', status: 'SUCCESS' },
    });
    await expect(service.transferDmt('user-1', dmt)).resolves.toMatchObject({
      success: true,
      data: { type: 'DMT', status: 'SUCCESS' },
    });

    expect(queryKyc).toHaveBeenCalledTimes(3);
    expect(applyTransaction).toHaveBeenNthCalledWith(1, 'user-1', 'RECHARGE', 1000n, 'DEBIT');
    expect(applyTransaction).toHaveBeenNthCalledWith(2, 'user-1', 'BBPS', 1000n, 'DEBIT');
    expect(applyTransaction).toHaveBeenNthCalledWith(3, 'user-1', 'DMT', 1000n, 'DEBIT');
  });

  it.each([
    { profiles: [] as Array<{ kycStatus: string }> },
    { profiles: [{ kycStatus: 'PENDING' }] },
    { profiles: [{ kycStatus: 'REJECTED' }] },
  ])(
    'rejects absent or unverified KYC before calling the wallet pipeline',
    async ({ profiles }) => {
      queryKyc.mockResolvedValueOnce(profiles);

      await expect(
        service.payBbps('user-1', { billerId: 'BILLER', amountInPaise: 1000 }),
      ).rejects.toThrow(ForbiddenException);
      expect(applyTransaction).not.toHaveBeenCalled();
    },
  );

  it('does not expose KYC database errors', async () => {
    queryKyc.mockRejectedValueOnce(new Error('database connection details'));

    await expect(
      service.recharge('user-1', {
        operator: 'Jio',
        phoneNumber: '9876543210',
        amountInPaise: 1000,
      }),
    ).rejects.toThrow(InternalServerErrorException);
    expect(applyTransaction).not.toHaveBeenCalled();
  });
});
