import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { RetailersController } from './retailers.controller';
import { RetailersService } from './retailers.service';

@Module({
  imports: [AuthModule],
  controllers: [RetailersController],
  providers: [RetailersService],
  exports: [RetailersService],
})
export class RetailersModule {}
