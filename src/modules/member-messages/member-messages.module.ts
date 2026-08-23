import { Module } from '@nestjs/common';
import { MemberMessagesController } from './member-messages.controller';
import { MemberMessagesService } from './member-messages.service';
import { MemberMessageRepository } from './repositories/member-message.repository';

@Module({
  controllers: [MemberMessagesController],
  providers: [MemberMessagesService, MemberMessageRepository],
  exports: [MemberMessageRepository, MemberMessagesService],
})
export class MemberMessagesModule {}
