import { Module } from '@nestjs/common';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { MeetingRepository } from './repositories/meeting.repository';
import { MemberMeetingsService } from '../member-portal/member-meetings.service';

@Module({
  controllers: [MeetingsController],
  providers: [MeetingsService, MeetingRepository, MemberMeetingsService],
  exports: [MeetingsService, MeetingRepository, MemberMeetingsService],
})
export class MeetingsModule {}
