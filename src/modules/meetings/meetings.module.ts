import { Module } from '@nestjs/common';
import { MeetingsController } from './meetings.controller';
import { MeetingsService } from './meetings.service';
import { MeetingRepository } from './repositories/meeting.repository';
import { AttendanceRepository } from './repositories/attendance.repository';

@Module({
  controllers: [MeetingsController],
  providers: [MeetingsService, MeetingRepository, AttendanceRepository],
  exports: [MeetingRepository, AttendanceRepository],
})
export class MeetingsModule {}
