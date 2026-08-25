import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Delete, ConflictException } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPlatformRole } from '../../common/rbac/decorators/requires-platform-role.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import { AuditLogRepository } from '../../common/audit/audit-log.repository';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { PlatformStaffService } from './platform-staff.service';
import { InvitePlatformStaffDto, AssignPlatformRoleDto } from './dto/invite-platform-staff.dto';
import { InvitePlatformStaffResponseDto, PlatformStaffMemberResponseDto } from './dto/platform-staff-member.response.dto';
import {
  InvalidPlatformRoleKeyError,
  PlatformStaffEmailRequiredError,
  PlatformStaffFullNameRequiredError,
  PlatformStaffIdentifierMustBeEmailError,
  PlatformStaffNotFoundError,
} from './domain/platform-staff.errors';

@ApiTags('platform-staff')
@ApiBearerAuth('access-token')
@SkipOrgContext()
@Controller({ path: 'platform/staff', version: '1' })
export class PlatformStaffController {
  constructor(
    private readonly platformStaffService: PlatformStaffService,
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  @Get()
  @RequiresPlatformRole()
  @ApiOkResponse({ type: [PlatformStaffMemberResponseDto] })
  list(): Promise<PlatformStaffMemberResponseDto[]> {
    return this.platformStaffService.list();
  }

  @Post()
  @RequiresPlatformRole('platform_admin')
  @ApiCreatedResponse({ type: InvitePlatformStaffResponseDto })
  async invite(
    @CurrentUser() actor: AuthenticatedUser,
    @Body() dto: InvitePlatformStaffDto,
  ): Promise<InvitePlatformStaffResponseDto> {
    try {
      const { staffMember, temporaryPassword } = await this.platformStaffService.invite(dto.identifier, dto.roleKey, dto.fullName);
      await this.auditLogRepository.writePlatformScoped({
        actorUserId: actor.id,
        action: temporaryPassword ? 'platform_staff.created_and_granted' : 'platform_staff.granted',
        subjectType: 'User',
        subjectId: staffMember.userId,
        metadata: { roleKey: staffMember.roleKey },
      });
      return { ...staffMember, temporaryPassword };
    } catch (err) {
      if (err instanceof InvalidPlatformRoleKeyError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof PlatformStaffEmailRequiredError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof PlatformStaffFullNameRequiredError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof PlatformStaffIdentifierMustBeEmailError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  @Patch(':userId')
  @RequiresPlatformRole('platform_admin')
  @ApiOkResponse({ type: PlatformStaffMemberResponseDto })
  async assignRole(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: AssignPlatformRoleDto,
  ): Promise<PlatformStaffMemberResponseDto> {
    try {
      const staffMember = await this.platformStaffService.assignRole(userId, dto.roleKey);
      await this.auditLogRepository.writePlatformScoped({
        actorUserId: actor.id,
        action: 'platform_staff.role_changed',
        subjectType: 'User',
        subjectId: userId,
        metadata: { roleKey: dto.roleKey },
      });
      return staffMember;
    } catch (err) {
      if (err instanceof PlatformStaffNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof InvalidPlatformRoleKeyError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  @Delete(':userId')
  @RequiresPlatformRole('platform_admin')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(@CurrentUser() actor: AuthenticatedUser, @Param('userId', ParseUUIDPipe) userId: string): Promise<void> {
    try {
      await this.platformStaffService.revoke(userId);
      await this.auditLogRepository.writePlatformScoped({
        actorUserId: actor.id,
        action: 'platform_staff.revoked',
        subjectType: 'User',
        subjectId: userId,
        metadata: null,
      });
    } catch (err) {
      if (err instanceof PlatformStaffNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
