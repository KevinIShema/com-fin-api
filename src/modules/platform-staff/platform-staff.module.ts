import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformStaffController } from './platform-staff.controller';
import { PlatformStaffService } from './platform-staff.service';
import { PlatformStaffRepository } from './repositories/platform-staff.repository';

@Module({
  imports: [AuthModule],
  controllers: [PlatformStaffController],
  providers: [PlatformStaffService, PlatformStaffRepository],
})
export class PlatformStaffModule {}
