import { Module } from '@nestjs/common';
import { PlatformDashboardController } from './platform-dashboard.controller';
import { PlatformDashboardRepository } from './repositories/platform-dashboard.repository';

@Module({
  controllers: [PlatformDashboardController],
  providers: [PlatformDashboardRepository],
})
export class PlatformDashboardModule {}
