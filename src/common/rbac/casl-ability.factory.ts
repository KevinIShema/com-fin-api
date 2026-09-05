import { Injectable } from '@nestjs/common';
import { AbilityBuilder, createMongoAbility } from '@casl/ability';
import type { AbilityBuilder as AbilityBuilderType } from '@casl/ability';
import { PermissionRepository } from './permission.repository';
import type { Action, AppAbility, Subject } from './ability.types';
import { isStaffOrgRoleKey } from './role-permission.grants';

/**
 * CASL v6's AbilityBuilder infers the `conditions` parameter's type from the
 * subject's "instance shape" — which only works when at least one subject in the
 * union is backed by a class/tagged-interface, not plain string literals like
 * ours. With purely string subjects that inference collapses to `never`,
 * rejecting any conditions object at the type level even though it's fine at
 * runtime (CASL matches conditions against plain objects regardless). Rather than
 * introduce marker classes for every subject just to satisfy that inference, this
 * thin wrapper casts at the one narrow point where it's needed.
 */
function grant(
  builder: Pick<AbilityBuilderType<AppAbility>, 'can'>,
  action: Action | Action[],
  subject: Subject,
  conditions?: Record<string, unknown>,
): void {
  (builder.can as (a: unknown, s: unknown, c?: unknown) => void)(action, subject, conditions);
}

export interface AbilitySubject {
  orgId: string;
  userId: string;
  membershipId: string;
  roleKey: string;
  /** Additional roles the same user holds in this org (typically a staff key when
   *  `roleKey` resolved to `'member'` because they also save as a member). */
  extraRoleKeys?: string[];
}

/**
 * Builds a CASL ability per-request from the active membership's role. Base grants
 * ("can this role touch this subject at all") come from the role_permission seed
 * data; structural conditions that can't be expressed as stored data (docs example:
 * "a secretary can update Meeting for their org only while not finalized", "a
 * member may only read their own LedgerEntry rows") are layered on in code here —
 * the one centralised, authoritative place for "what can a <role> do".
 */
@Injectable()
export class CaslAbilityFactory {
  constructor(private readonly permissionRepository: PermissionRepository) {}

  async createForMembership(subject: AbilitySubject): Promise<AppAbility> {
    const { can, cannot, build } = new AbilityBuilder<AppAbility>(createMongoAbility);
    const roleKeys = uniqueRoleKeys([subject.roleKey, ...(subject.extraRoleKeys ?? [])]);
    const grantedKeys = new Set<string>();
    for (const roleKey of roleKeys) {
      const keys = await this.permissionRepository.findPermissionKeysForRoleKey(roleKey);
      for (const key of keys) grantedKeys.add(key);
    }

    for (const key of grantedKeys) {
      const [subjectKey, actionKey] = key.split(':');
      // Transaction/LedgerEntry are handled structurally below — the ledger's
      // append-only + own-account-only-for-members rules are financial-integrity
      // invariants, not ordinary CRUD grants.
      if (subjectKey === 'transaction' || subjectKey === 'ledger_entry') continue;
      grant({ can }, actionKey as Action, toPascalSubject(subjectKey), { orgId: subject.orgId });
    }

    if (grantedKeys.has('transaction:create')) {
      grant({ can }, 'create', 'Transaction', { orgId: subject.orgId });
    }
    if (grantedKeys.has('transaction:read')) {
      grant({ can }, 'read', 'Transaction', { orgId: subject.orgId });
    }
    // The ledger is append-only for every role, regardless of granted permissions —
    // corrections are new reversing transactions, never edits or deletes.
    cannot(['update', 'delete'], 'Transaction');
    cannot(['update', 'delete'], 'LedgerEntry');

    if (subject.roleKey === 'member') {
      grant({ can }, 'read', 'LedgerEntry', { orgId: subject.orgId, accountOwnerMembershipId: subject.membershipId });
    } else if (grantedKeys.has('ledger_entry:read')) {
      grant({ can }, 'read', 'LedgerEntry', { orgId: subject.orgId });
    }

    if (subject.roleKey === 'secretary') {
      grant({ can }, 'update', 'Meeting', { orgId: subject.orgId, finalizedAt: null });
    }

    // A member's own claims/applications only — mirrors the LedgerEntry rule
    // above. Like that rule, this condition is documentation of intent (and
    // available for client-side ability serialization); RequiresPermissionGuard
    // only checks the bare subject type (see assert-org-match.ts's doc comment),
    // so the actual instance-scoped enforcement happens in the owning service
    // (PendingContributionsService, LoanApplicationsService), which filters
    // list/get queries and fixes create's membershipId from the tenant context
    // rather than trusting the request body.
    if (subject.roleKey === 'member') {
      grant({ can }, ['read', 'create'], 'PaymentClaim', { orgId: subject.orgId, membershipId: subject.membershipId });
      grant({ can }, ['read', 'create'], 'LoanApplication', { orgId: subject.orgId, membershipId: subject.membershipId });
      grant({ can }, 'update', 'MeetingRsvp', { orgId: subject.orgId, membershipId: subject.membershipId });
      grant({ can }, ['read', 'update'], 'MemberObligation', { orgId: subject.orgId, membershipId: subject.membershipId });
    }

    // Support (Enquiry) and member-to-staff messages are infra, not a toggleable
    // module. Officers always get these even when role_permission is stale
    // (environments that boarded orgs without re-running seed after the
    // enquiry/member_message grants landed).
    if (roleKeys.some((key) => isStaffOrgRoleKey(key))) {
      grant({ can }, ['create', 'read'], 'Enquiry', { orgId: subject.orgId });
      grant({ can }, ['read', 'update'], 'MemberMessage', { orgId: subject.orgId });
    }

    return build();
  }
}

function toPascalSubject(snakeCaseSubject: string): Subject {
  return snakeCaseSubject
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('') as Subject;
}

function uniqueRoleKeys(roleKeys: Array<string | undefined>): string[] {
  return [...new Set(roleKeys.filter((key): key is string => Boolean(key)))];
}
