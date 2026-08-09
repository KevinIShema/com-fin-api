import { Body, Controller, Get, NotFoundException, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { UserRepository } from './repositories/user.repository';
import { UpdateLanguageDto } from './dto/update-language.dto';
import { UserProfileResponseDto } from './dto/user-profile.response.dto';

@ApiTags('profile')
@ApiBearerAuth('access-token')
@SkipOrgContext()
@Controller({ path: 'me', version: '1' })
export class ProfileController {
  constructor(private readonly userRepository: UserRepository) {}

  @Get()
  @ApiOkResponse({ type: UserProfileResponseDto })
  async getProfile(@CurrentUser() user: AuthenticatedUser): Promise<UserProfileResponseDto> {
    return this.loadProfileOrThrow(user.id);
  }

  @Patch('language')
  @ApiOkResponse({ type: UserProfileResponseDto })
  async updateLanguage(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateLanguageDto,
  ): Promise<UserProfileResponseDto> {
    const updated = await this.userRepository.updatePreferredLanguage(user.id, dto.language);
    if (!updated) {
      throw new NotFoundException('User not found.');
    }
    return this.toProfile(updated);
  }

  private async loadProfileOrThrow(userId: string): Promise<UserProfileResponseDto> {
    const record = await this.userRepository.findById(userId);
    if (!record) {
      throw new NotFoundException('User not found.');
    }
    return this.toProfile(record);
  }

  private toProfile(record: {
    id: string;
    email: string | null;
    phone: string | null;
    fullName: string;
    preferredLanguage: 'en' | 'rw';
    status: 'active' | 'suspended' | 'deactivated';
    createdAt: Date;
    updatedAt: Date;
  }): UserProfileResponseDto {
    return {
      id: record.id,
      email: record.email,
      phone: record.phone,
      fullName: record.fullName,
      preferredLanguage: record.preferredLanguage,
      status: record.status,
      createdAt: record.createdAt,
      updatedAt: record.updatedAt,
    };
  }
}
