import path from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { CommissionModule } from './commission/commission.module';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { ReportingModule } from './reporting/reporting.module';
import { RetailersModule } from './retailers/retailers.module';
import { UsersModule } from './users/users.module';
import { WalletModule } from './wallet/wallet.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: path.resolve(__dirname, '../../../.env'),
    }),
    PrismaModule,
    HealthModule,
    AuthModule,
    UsersModule,
    RetailersModule,
    CommissionModule,
    ReportingModule,
    WalletModule,
  ],
})
export class AppModule {}
