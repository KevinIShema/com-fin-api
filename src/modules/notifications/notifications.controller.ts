import { Body, Controller, Delete, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { assertMemberCaller } from '../member-portal/member-memberships.service';
import { RegisterNotificationDeviceDto, UnregisterNotificationDeviceDto } from './dto/register-notification-device.dto';
import { NotificationPreferenceDto, NotificationResponseDto } from './dto/notification.response.dto';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/notifications', version: '1' })
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @RequiresPermission('read', 'Notification')
  @ApiOkResponse({ type: [NotificationResponseDto] })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<NotificationResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.notificationsService.list(orgId, tenant.membershipId);
  }

  @Patch(':notificationId/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresPermission('update', 'Notification')
  async markAsRead(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('notificationId', ParseUUIDPipe) notificationId: string,
  ): Promise<void> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    const updated = await this.notificationsService.markAsRead(orgId, tenant.membershipId, notificationId);
    if (!updated) throw new NotFoundException('Notification not found.');
  }

  @Post('mark-all-read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresPermission('update', 'Notification')
  async markAllAsRead(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<void> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    await this.notificationsService.markAllAsRead(orgId, tenant.membershipId);
  }

  @Get('preferences')
  @RequiresPermission('read', 'NotificationPreference')
  @ApiOkResponse({ type: NotificationPreferenceDto })
  async getPreferences(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<NotificationPreferenceDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.notificationsService.getPreferences(orgId, tenant.membershipId);
  }

  @Put('preferences')
  @RequiresPermission('update', 'NotificationPreference')
  @ApiOkResponse({ type: NotificationPreferenceDto })
  async updatePreferences(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: NotificationPreferenceDto,
  ): Promise<NotificationPreferenceDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.notificationsService.updatePreferences(orgId, tenant.membershipId, dto);
  }

  @Post('devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresPermission('create', 'NotificationDevice')
  async registerDevice(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: RegisterNotificationDeviceDto,
  ): Promise<void> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    await this.notificationsService.registerDevice(orgId, tenant.membershipId, dto.expoPushToken);
  }

  @Delete('devices')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresPermission('delete', 'NotificationDevice')
  async unregisterDevice(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: UnregisterNotificationDeviceDto,
  ): Promise<void> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    await this.notificationsService.unregisterDevice(orgId, tenant.membershipId, dto.expoPushToken);
  }
}
