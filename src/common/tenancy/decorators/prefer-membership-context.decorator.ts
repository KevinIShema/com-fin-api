import { SetMetadata } from '@nestjs/common';

export const PREFER_MEMBERSHIP_CONTEXT_KEY = 'preferMembershipContext';

/**
 * OrgSelectedGuard's default is to resolve a staff assignment over a plain
 * membership when the caller has both in the same org (admin-portal officers
 * who also save as members). Member-portal routes need the opposite: the
 * Membership row, so `roleKey` stays `'member'` and `membershipId` is a real
 * membership FK — otherwise `assertMemberCaller` 403s and member-scoped
 * lists leak the whole org.
 */
export const PreferMembershipContext = (): MethodDecorator & ClassDecorator =>
  SetMetadata(PREFER_MEMBERSHIP_CONTEXT_KEY, true);
