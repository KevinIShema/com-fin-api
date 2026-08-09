import { Module } from '@nestjs/common';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { MeetingRepository } from './repositories/meeting.repository';

@Module({
  controllers: [MeetingsController],
  providers: [MeetingsService, MeetingRepository],
  exports: [MeetingsService],
})
export class MeetingsModule {}
