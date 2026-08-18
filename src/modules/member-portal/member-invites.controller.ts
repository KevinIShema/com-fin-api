import { BadRequestException, Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { MembershipsService } from '../memberships/memberships.service';
import { MembershipSummaryResponseDto } from '../memberships/dto/membership.response.dto';
import {
  MembershipAlreadyExistsError,
  MembershipInviteExpiredError,
  MembershipInviteNotFoundError,
  TermsNotAgreedError,
} from '../memberships/domain/membership.errors';
import { AcceptMemberInviteDto, MemberPendingInviteResponseDto } from './dto/member-invite.response.dto';

/**
 * Identity-based, not RBAC — the caller has no org context yet (that's the
 * whole point of a pending invite), so these mirror MemberAuthController's
 * @SkipOrgContext()/@CurrentUser() shape rather than @RequiresPermission.
 */
@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@Controller({ path: 'auth/member-invites', version: '1' })
export class MemberInvitesController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @SkipOrgContext()
  @Get()
  @ApiOkResponse({ type: [MemberPendingInviteResponseDto] })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<MemberPendingInviteResponseDto[]> {
    const invites = await this.membershipsService.listPendingInvitesForUser(user.id);
    return invites.map((invite) => ({
      id: invite.id,
      orgId: invite.orgId,
      orgName: invite.orgName,
      roleKey: invite.roleKey,
      expiresAt: invite.expiresAt,
      termsSnapshot: invite.termsSnapshot,
      createdAt: invite.createdAt,
    }));
  }

  @SkipOrgContext()
  @Post(':inviteId/accept')
  @ApiOkResponse({ type: MembershipSummaryResponseDto })
  async accept(
    @CurrentUser() user: AuthenticatedUser,
    @Param('inviteId', ParseUUIDPipe) inviteId: string,
    @Body() dto: AcceptMemberInviteDto,
  ): Promise<MembershipSummaryResponseDto> {
    try {
      return await this.membershipsService.acceptInvite(user.id, inviteId, dto.agreedToTerms === true);
    } catch (err) {
      if (err instanceof MembershipInviteNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof MembershipInviteExpiredError) throw new BadRequestException(err.message, { cause: err });
      if (err instanceof TermsNotAgreedError) throw new BadRequestException(err.message, { cause: err });
      if (err instanceof MembershipAlreadyExistsError) throw new BadRequestException(err.message, { cause: err });
      throw err;
    }
  }

  @SkipOrgContext()
  @Post(':inviteId/decline')
  @ApiOkResponse()
  async decline(@CurrentUser() user: AuthenticatedUser, @Param('inviteId', ParseUUIDPipe) inviteId: string): Promise<{ status: 'declined' }> {
    try {
      await this.membershipsService.declineInvite(user.id, inviteId);
      return { status: 'declined' };
    } catch (err) {
      if (err instanceof MembershipInviteNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
