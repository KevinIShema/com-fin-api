import { Module } from '@nestjs/common';
import { EnquiriesController } from './enquiries.controller';
import { PlatformEnquiriesController } from './platform-enquiries.controller';
import { EnquiriesService } from './enquiries.service';
import { EnquiryRepository } from './repositories/enquiry.repository';

@Module({
  controllers: [EnquiriesController, PlatformEnquiriesController],
  providers: [EnquiriesService, EnquiryRepository],
})
export class EnquiriesModule {}
