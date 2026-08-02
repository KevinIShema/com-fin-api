import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class AddLoanCommentDto {
  @ApiProperty({ example: 'Can you share the fee invoice from the school?' })
  @IsString()
  @MinLength(1)
  body!: string;
}
