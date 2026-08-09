import { Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { NotificationsService } from './notifications.service';
import { RegisterDeviceDto } from './dto/register-device.dto';
import { NotificationPreferencesDto } from './dto/notification-preferences.dto';
import { NotificationResponseDto } from './dto/notification.response.dto';
import { NotificationNotFoundError } from './domain/notification.errors';

@ApiTags('notifications')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/notifications', version: '1' })
export class NotificationsController {
  constructor(private readonly service: NotificationsService) {}

  @Get()
  @RequiresPermission('read', 'Notification')
  @ApiOkResponse({ type: [NotificationResponseDto] })
  async list(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string): Promise<NotificationResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    return this.service.list(orgId, tenant.membershipId);
  }

  @Patch(':id/read')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'Notification')
  @ApiOkResponse({ type: NotificationResponseDto })
  async markRead(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.service.markRead(orgId, tenant.membershipId, id);
    } catch (err) {
      if (err instanceof NotificationNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Get('preferences')
  @RequiresPermission('read', 'Notification')
  @ApiOkResponse({ type: NotificationPreferencesDto })
  async getPreferences(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<NotificationPreferencesDto> {
    assertOrgMatch(orgId, tenant);
    return this.service.getPreferences(orgId, tenant.membershipId);
  }

  @Patch('preferences')
  @RequiresPermission('update', 'Notification')
  @ApiOkResponse({ type: NotificationPreferencesDto })
  async updatePreferences(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: NotificationPreferencesDto,
  ): Promise<NotificationPreferencesDto> {
    assertOrgMatch(orgId, tenant);
    return this.service.updatePreferences(orgId, tenant.membershipId, dto);
  }

  @Post('devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresPermission('update', 'Notification')
  async registerDevice(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: RegisterDeviceDto,
  ): Promise<void> {
    assertOrgMatch(orgId, tenant);
    await this.service.registerDevice(orgId, tenant.membershipId, dto.expoPushToken);
  }

  @Delete('devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresPermission('update', 'Notification')
  async unregisterDevice(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string): Promise<void> {
    assertOrgMatch(orgId, tenant);
    await this.service.unregisterDevice(orgId, tenant.membershipId);
  }
}
