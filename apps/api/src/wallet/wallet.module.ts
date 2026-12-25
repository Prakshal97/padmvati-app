import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LedgerModule } from '../ledger/ledger.module';
import { WalletController } from './wallet.controller';
import { WalletServicesController } from './wallet-services.controller';
import { WalletService } from './wallet.service';
import { WalletServicesService } from './wallet-services.service';

@Module({
  imports: [AuthModule, LedgerModule],
  controllers: [WalletController, WalletServicesController],
  providers: [WalletService, WalletServicesService],
})
export class WalletModule {}
