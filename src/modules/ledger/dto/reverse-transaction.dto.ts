import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class ReverseTransactionDto {
  @ApiProperty({ example: 'Recorded against the wrong member — reversing to re-post correctly.' })
  @IsString()
  @MinLength(1)
  reason!: string;
}
