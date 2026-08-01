import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PlatformUsersController } from './platform-users.controller';
import { PlatformUsersService } from './platform-users.service';
import { PlatformUserRepository } from './repositories/platform-user.repository';

@Module({
  imports: [AuthModule],
  controllers: [PlatformUsersController],
  providers: [PlatformUsersService, PlatformUserRepository],
})
export class PlatformUsersModule {}
