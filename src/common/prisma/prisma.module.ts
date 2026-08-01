import { Global, Module } from '@nestjs/common';
import { PrismaService } from './prisma.service';
import { PlatformBypassPrismaService } from './platform-bypass-prisma.service';

@Global()
@Module({
  providers: [PrismaService, PlatformBypassPrismaService],
  exports: [PrismaService, PlatformBypassPrismaService],
})
export class PrismaModule {}
