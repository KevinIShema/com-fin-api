import { ApiProperty } from '@nestjs/swagger';

class DistrictCountDto {
  @ApiProperty()
  district!: string;

  @ApiProperty()
  count!: number;
}

class GroupTypeCountDto {
  @ApiProperty()
  groupType!: string;

  @ApiProperty()
  count!: number;
}

class MonthlyGrowthCountDto {
  @ApiProperty({ description: 'YYYY-MM' })
  month!: string;

  @ApiProperty()
  count!: number;
}

export class PlatformDashboardBreakdownResponseDto {
  @ApiProperty({ type: [DistrictCountDto] })
  byDistrict!: DistrictCountDto[];

  @ApiProperty({ type: [GroupTypeCountDto] })
  byGroupType!: GroupTypeCountDto[];

  @ApiProperty({ type: [MonthlyGrowthCountDto], description: 'New organisations per month, last 12 months.' })
  monthlyGrowth!: MonthlyGrowthCountDto[];
}
