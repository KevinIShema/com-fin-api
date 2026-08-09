import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { MemberMembershipResponseDto } from './dto/member-membership.response.dto';
import { MemberMembershipsService } from './member-memberships.service';

@ApiTags('auth')
@Controller({ path: 'auth/member-memberships', version: '1' })
export class MemberAuthController {
  constructor(private readonly membershipsService: MemberMembershipsService) {}

  @SkipOrgContext()
  @Get()
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: [MemberMembershipResponseDto] })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<MemberMembershipResponseDto[]> {
    return this.membershipsService.listForUser(user.id);
  }
}
