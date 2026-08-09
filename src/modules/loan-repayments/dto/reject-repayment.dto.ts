import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RejectRepaymentDto {
  @ApiProperty({ example: 'No matching mobile money transaction found.' })
  @IsString()
  @MinLength(1)
  rejectionReason!: string;
}
