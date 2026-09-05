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
 * One organisation-staff assignment (org_admin/treasurer/secretary). An
 * account can hold any number of these at once — `organisation_staff` is
 * unique per (org_id, user_id), the same shape as `membership` — so
 * `staffOrgs` is an array, mirroring `memberships` above. Independent of
 * `memberships`: the same account can hold staff claims AND separately appear
 * in `memberships` (be a plain member somewhere too).
 */
export interface StaffClaim {
  orgId: string;
  staffId: string;
  roleKey: string;
}

export interface JwtAccessPayload {
  sub: string; // user id
  memberships: MembershipClaim[];
  staffOrgs: StaffClaim[];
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
  staffOrgs: StaffClaim[];
  platformRole: string | null;
}

/**
 * `membershipId` is the id of whichever row actually granted access to this
 * org for the current request — a `Membership` row when the match came from
 * `memberships`, or an `OrganisationStaff` row when it came from `staffOrgs`.
 * Callers that need to tell those apart should check `roleKey` ('member' vs
 * org_admin/treasurer/secretary) rather than assuming the table. When the
 * account holds both, OrgSelectedGuard prefers staff unless the route is
 * marked @PreferMembershipContext().
 */
export interface TenantRequestContext {
  orgId: string;
  membershipId: string;
  roleKey: string;
}
