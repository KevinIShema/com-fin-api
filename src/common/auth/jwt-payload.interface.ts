/**
 * The JWT `memberships` claim: every active organisation membership the user had
 * at token-issue time. Resolving which one is "active" for a given request happens
 * per-request via the X-Org-Id header (see OrgSelectedGuard) — never embedded as a
 * single "active org" claim in the token itself, so a client can't spoof which
 * organisation it's acting on by only controlling a header value that must also
 * match something the server itself put in a signed token.
 */
export interface MembershipClaim {
  orgId: string;
  membershipId: string;
  roleKey: string;
}

/**
 * A user's single organisation-staff assignment (org_admin/treasurer/
 * secretary), if any — deliberately singular, not an array: `organisation_staff.user_id`
 * is globally unique, so a given account is staff at at most one organisation.
 * Independent of `memberships` — the same account can hold a staff claim AND
 * separately appear in `memberships` (be a plain member somewhere too).
 */
export interface StaffClaim {
  orgId: string;
  staffId: string;
  roleKey: string;
}

export interface JwtAccessPayload {
  sub: string; // user id
  memberships: MembershipClaim[];
  staffOrg: StaffClaim | null;
  /** The user's platform-scope role (platform_admin/support/compliance), if any. */
  platformRole: string | null;
  type: 'access';
}

export interface JwtRefreshPayload {
  sub: string;
  type: 'refresh';
  /** Random per-token id, allows server-side revocation/rotation tracking. */
  jti: string;
  /** Set once an organisation has been selected; carried forward across refreshes. */
  orgId?: string;
}

export interface AuthenticatedUser {
  id: string;
  memberships: MembershipClaim[];
  staffOrg: StaffClaim | null;
  platformRole: string | null;
}

/**
 * `membershipId` is the id of whichever row actually granted access to this
 * org for the current request — a `Membership` row when the match came from
 * `memberships`, or an `OrganisationStaff` row when it came from `staffOrg`.
 * Callers that need to tell those apart should check `roleKey` ('member' vs
 * org_admin/treasurer/secretary) rather than assuming the table.
 */
export interface TenantRequestContext {
  orgId: string;
  membershipId: string;
  roleKey: string;
}
