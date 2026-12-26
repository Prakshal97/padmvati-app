import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CommissionModule } from '../commission/commission.module';
import { ReportingController } from './reporting.controller';
import { ReportingService } from './reporting.service';

@Module({
  imports: [AuthModule, CommissionModule],
  controllers: [ReportingController],
  providers: [ReportingService],
})
export class ReportingModule {}
