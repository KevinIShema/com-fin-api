/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';
import { generateMemberCode } from '../../common/identity/member-code';

/**
 * Phase 1 seed: the EXACT role list from com-fin-docs (data-model/table-definitions.md)
 * — no other roles exist. Permission keys are this build's own catalogue (not
 * documented — docs only give illustrative examples like 'transaction:create',
 * 'ledger_entry:read', 'meeting:update'); role_permission grants drive
 * CaslAbilityFactory's base "can this role touch this subject at all" checks.
 * Structural refinements (member's own-account ledger read, secretary's
 * finalized-meeting restriction, ledger append-only) live in code, not here.
 *
 * Run via `npm run prisma:seed`. Idempotent — safe to re-run (upserts throughout).
 */

const prisma = new PrismaClient({ datasources: { db: { url: process.env.DATABASE_MIGRATE_URL } } });

const ORG_ROLES = [
  { key: 'org_admin', name: 'Organisation Admin' },
  { key: 'treasurer', name: 'Treasurer' },
  { key: 'secretary', name: 'Secretary' },
  { key: 'member', name: 'Member' },
] as const;

// Three platform-scope roles now exist (see com-fin-api-sdk's PlatformRoleKey/
// PLATFORM_ROLE_LABELS, which already committed to this split). Still zero
// role_permission grants for platform scope (see below) — access comes purely
// from the coarse @RequiresPlatformRole()/@RequiresPlatformRole('platform_admin')
// guard split already in place on each controller, not a permission matrix.
const PLATFORM_ROLES = [
  { key: 'platform_admin', name: 'Super Admin' },
  { key: 'platform_support', name: 'Support' },
  { key: 'platform_compliance', name: 'Compliance' },
] as const;

const ALL_SUBJECT_ACTIONS: Record<string, string[]> = {
  organisation: ['read', 'update'],
  organisation_module: ['read', 'update'],
  membership: ['create', 'read', 'update', 'delete'],
  membership_invite: ['create', 'read', 'update', 'delete'],
  account: ['read'],
  transaction: ['create', 'read'],
  ledger_entry: ['read'],
  contribution_schedule: ['create', 'read', 'update', 'delete'],
  group: ['create', 'read', 'update', 'delete'],
  rotation_queue: ['create', 'read', 'update'],
  meeting: ['create', 'read', 'update', 'delete'],
  meeting_rsvp: ['create', 'read', 'update'],
  notification: ['create', 'read', 'update'],
  notification_device: ['create', 'delete'],
  notification_preference: ['read', 'update'],
  attendance: ['create', 'read', 'update'],
  receipt: ['create', 'read'],
  payment_claim: ['create', 'read', 'update'],
  loan_application: ['create', 'read', 'update', 'vote'],
  loan_repayment: ['create', 'read', 'update'],
  member_obligation: ['create', 'read', 'update'],
  member_message: ['create', 'read', 'update'],
  audit_log: ['read'],
  enquiry: ['create', 'read'],
};

const ROLE_PERMISSION_GRANTS: Record<(typeof ORG_ROLES)[number]['key'], string[]> = {
  // org_admin gets the full Phase 1 permission catalogue — the org's
  // superuser — plus transaction:read/reverse explicitly: `transaction` was
  // never a key in ALL_SUBJECT_ACTIONS (it's handled structurally in
  // CaslAbilityFactory, not via the generic per-subject grant loop), so the
  // org superuser needs these listed by hand, same as treasurer already does.
  org_admin: [
    ...Object.entries(ALL_SUBJECT_ACTIONS).flatMap(([subject, actions]) => actions.map((action) => `${subject}:${action}`)),
    'transaction:read',
    'transaction:reverse',
  ],
  treasurer: [
    'organisation:read',
    'organisation_module:read',
    'membership:create',
    'membership:read',
    'membership_invite:create',
    'membership_invite:read',
    'account:read',
    'transaction:create',
    'transaction:read',
    // Reversal is dangerous enough that it's worth calling out separately
    // from create/read even though treasurer already has both — see
    // ability.types.ts's Action type doc comment for why this is a distinct
    // grant rather than implied by update/create.
    'transaction:reverse',
    'ledger_entry:read',
    'contribution_schedule:create',
    'contribution_schedule:read',
    'contribution_schedule:update',
    'group:create',
    'group:read',
    'group:update',
    'rotation_queue:create',
    'rotation_queue:read',
    'rotation_queue:update',
    'meeting:read',
    'attendance:read',
    'receipt:create',
    'receipt:read',
    'payment_claim:create',
    'payment_claim:read',
    'payment_claim:update',
    // No loan_application:create — unlike payment_claim, there is no
    // officer-submitted loan path (LoanApplicationsService.create rejects any
    // non-member caller: a staff account's tenant membershipId is actually
    // its OrganisationStaff row, which the loan_application FK can't accept).
    // Staff only review — comment/vote/approve/reject/disburse.
    'loan_application:read',
    'loan_application:update',
    'loan_application:vote',
    // Same reasoning as loan_application:create's absence, one line up —
    // repayments are member-submitted only.
    'loan_repayment:read',
    'loan_repayment:update',
    'member_obligation:read',
    'member_obligation:update',
    'member_message:read',
    'member_message:update',
    'notification:read',
    'notification:update',
    'audit_log:read',
    'enquiry:create',
    'enquiry:read',
  ],
  secretary: [
    'organisation:read',
    'membership:create',
    'membership:read',
    'membership_invite:create',
    'membership_invite:read',
    'meeting:create',
    'meeting:read',
    'meeting:update',
    'attendance:create',
    'attendance:read',
    'attendance:update',
    'contribution_schedule:read',
    'group:read',
    'rotation_queue:read',
    'receipt:read',
    // Secretary sits on the loan committee: can read and vote, but not
    // disburse (that's loan_application:update — treasurer/org_admin).
    'loan_application:read',
    'loan_application:vote',
    'member_message:read',
    'member_message:update',
    'notification:read',
    'notification:update',
    'enquiry:create',
    'enquiry:read',
  ],
  member: [
    'organisation:read',
    'membership:read',
    'account:read',
    'transaction:read',
    'ledger_entry:read',
    'contribution_schedule:read',
    'group:read',
    'rotation_queue:read',
    'meeting:read',
    'meeting_rsvp:update',
    'notification:read',
    'notification_preference:read',
    'notification_preference:update',
    'notification_device:create',
    'notification_device:delete',
    'attendance:read',
    'receipt:read',
    'notification:read',
    'notification:update',
    'payment_claim:create',
    'payment_claim:read',
    'loan_application:create',
    'loan_application:read',
    'loan_repayment:create',
    'loan_repayment:read',
    'member_obligation:read',
    'member_obligation:update',
    'member_message:create',
    'member_message:read',
  ],
};

/**
 * Login-testable seed accounts for local/dev use.
 * Admin portal: admin@gmail.com (org_admin)
 * Platform portal: admin1@gmail.com (platform_admin)
 * Member app: user@gmail.com (member)
 */
const SEED_PASSWORD = 'Rwanda123@';
const SEED_ORG_NAME = 'Seed Test Ibimina';
const SEED_PENDING_ORG_NAME = 'Seed Pending Ibimina';

const SEED_ACCOUNTS = {
  orgAdmin: { email: 'admin@gmail.com', fullName: 'Organisation Admin' },
  platformAdmin: { email: 'admin1@gmail.com', fullName: 'Platform Admin' },
  platformAdmin2: { email: 'platform@gmail.com', fullName: 'Platform Admin Two' },
  member: { email: 'user@gmail.com', fullName: 'Test Member' },
} as const;

// The nav-bearing module keys from com-fin-admin's MODULE_CATALOGUE (the rest
// are reserved keys with no Phase-1 UI yet). Must stay in sync with
// DEFAULT_ORG_MODULE_KEYS — registration now enables this same set so a newly
// registered org is not gated as "module not enabled" in the admin portal.
const SEED_ORG_MODULE_KEYS = ['members', 'savings', 'meetings', 'rotation_queue', 'loans'] as const;

async function seedTestAccounts(): Promise<void> {
  const passwordHash = await argon2.hash(SEED_PASSWORD);

  let org = await prisma.organisation.findFirst({ where: { name: SEED_ORG_NAME } });
  if (!org) {
    org = await prisma.organisation.create({
      data: {
        name: SEED_ORG_NAME,
        groupType: 'ibimina',
        district: 'Gasabo',
        status: 'active',
      },
    });
  }
  console.log(`Seed organisation: ${org.name} (${org.id})`);

  const orgId = org.id;
  const orgAdminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'org_admin' } });
  const memberRole = await prisma.role.findUniqueOrThrow({ where: { key: 'member' } });

  // membership/organisation_staff RLS FORCEs even on the migrate/owner role,
  // and their WITH CHECK clauses (unlike USING) have no missing_ok fallback —
  // app.current_org_id must be set for the duration of the insert/update,
  // same as TenantContextService.withOrgScope() does per-request.
  let orgAdminUserId: string | undefined;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_org_id', ${orgId}, true)`;

    const orgAdminUser = await prisma.user.upsert({
      where: { email: SEED_ACCOUNTS.orgAdmin.email },
      update: { passwordHash, preferredLanguage: 'en', fullName: SEED_ACCOUNTS.orgAdmin.fullName },
      create: {
        memberCode: generateMemberCode(),
        email: SEED_ACCOUNTS.orgAdmin.email,
        passwordHash,
        fullName: SEED_ACCOUNTS.orgAdmin.fullName,
        preferredLanguage: 'en',
      },
    });
    orgAdminUserId = orgAdminUser.id;
    await tx.organisationStaff.upsert({
      where: { orgId_userId: { orgId, userId: orgAdminUser.id } },
      update: { roleId: orgAdminRole.id, status: 'active' },
      create: { orgId, userId: orgAdminUser.id, roleId: orgAdminRole.id },
    });
    console.log(`  Admin portal — org_admin: ${SEED_ACCOUNTS.orgAdmin.email} / ${SEED_PASSWORD}`);

    const memberUser = await prisma.user.upsert({
      where: { email: SEED_ACCOUNTS.member.email },
      update: { passwordHash, preferredLanguage: 'en', fullName: SEED_ACCOUNTS.member.fullName },
      create: {
        memberCode: generateMemberCode(),
        email: SEED_ACCOUNTS.member.email,
        passwordHash,
        fullName: SEED_ACCOUNTS.member.fullName,
        preferredLanguage: 'en',
      },
    });
    await tx.membership.upsert({
      where: { orgId_userId: { orgId, userId: memberUser.id } },
      update: { roleId: memberRole.id, status: 'active' },
      create: { orgId, userId: memberUser.id, roleId: memberRole.id },
    });
    console.log(`  Member app — member: ${SEED_ACCOUNTS.member.email} / ${SEED_PASSWORD}`);

    // organisation_module FORCEs RLS same as membership — app.current_org_id
    // must be set for this connection, same set_config call covers both.
    for (const moduleKey of SEED_ORG_MODULE_KEYS) {
      await tx.organisationModule.upsert({
        where: { orgId_moduleKey: { orgId, moduleKey } },
        update: { enabled: true, enabledAt: new Date(), enabledBy: orgAdminUserId },
        create: { orgId, moduleKey, enabled: true, enabledAt: new Date(), enabledBy: orgAdminUserId },
      });
    }
  });
  console.log(`  Enabled modules: ${SEED_ORG_MODULE_KEYS.join(', ')}`);

  await seedRotationDemoData(orgId, orgAdminUserId);

  // A second, unapproved organisation purely so platform staff have something
  // to exercise the approve/reject lifecycle against (organisations start
  // 'pending' and stay invisible to the admin portal until platform_admin
  // approves them).
  const pendingOrg = await prisma.organisation.findFirst({ where: { name: SEED_PENDING_ORG_NAME } });
  if (!pendingOrg) {
    const created = await prisma.organisation.create({
      data: { name: SEED_PENDING_ORG_NAME, groupType: 'ibimina', district: 'Kicukiro' },
    });
    console.log(`Seed pending organisation: ${created.name} (${created.id}) — awaiting platform approval`);
  } else {
    console.log(`Seed pending organisation: ${pendingOrg.name} (${pendingOrg.id}) — awaiting platform approval`);
  }

  const platformAdminRole = await prisma.role.findUniqueOrThrow({ where: { key: 'platform_admin' } });
  for (const account of [SEED_ACCOUNTS.platformAdmin, SEED_ACCOUNTS.platformAdmin2]) {
    const platformAdminUser = await prisma.user.upsert({
      where: { email: account.email },
      update: { passwordHash, preferredLanguage: 'en', fullName: account.fullName },
      create: {
        memberCode: generateMemberCode(),
        email: account.email,
        passwordHash,
        fullName: account.fullName,
        preferredLanguage: 'en',
      },
    });
    await prisma.platformMembership.upsert({
      where: { userId: platformAdminUser.id },
      update: { roleId: platformAdminRole.id, status: 'active' },
      create: { userId: platformAdminUser.id, roleId: platformAdminRole.id },
    });
    console.log(`  Platform portal — platform_admin: ${account.email} / ${SEED_PASSWORD}`);
  }
}

/** Demo schedule, queue entry, and rotation-pool balance for exercising /rotation in dev. */
async function seedRotationDemoData(orgId: string, initiatedByUserId: string | undefined): Promise<void> {
  if (!initiatedByUserId) return;

  const memberUser = await prisma.user.findUnique({ where: { email: SEED_ACCOUNTS.member.email } });
  if (!memberUser) return;

  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_org_id', ${orgId}, true)`;

    const membership = await tx.membership.findUnique({
      where: { orgId_userId: { orgId, userId: memberUser.id } },
    });
    if (!membership) return;

    const schedule =
      (await tx.contributionSchedule.findFirst({ where: { orgId, name: 'Seed Weekly ROSCA' } })) ??
      (await tx.contributionSchedule.create({
        data: {
          orgId,
          name: 'Seed Weekly ROSCA',
          frequency: 'weekly',
          amountExpected: 50_000n,
          startDate: new Date('2026-01-01'),
        },
      }));

    const existingEntry = await tx.rotationQueue.findFirst({
      where: { orgId, contributionScheduleId: schedule.id, position: 1 },
    });
    if (!existingEntry) {
      await tx.rotationQueue.create({
        data: {
          orgId,
          contributionScheduleId: schedule.id,
          membershipId: membership.id,
          position: 1,
          scheduledPeriod: new Date('2026-08-01'),
          status: 'pending',
        },
      });
    }

    const poolAccount =
      (await tx.account.findFirst({ where: { orgId, accountType: 'rotation_pool', ownerMembershipId: null } })) ??
      (await tx.account.create({
        data: {
          orgId,
          accountType: 'rotation_pool',
          normalBalanceSide: 'credit',
          currency: 'RWF',
        },
      }));

    const cashAccount =
      (await tx.account.findFirst({ where: { orgId, accountType: 'organisation_cash', ownerMembershipId: null } })) ??
      (await tx.account.create({
        data: {
          orgId,
          accountType: 'organisation_cash',
          normalBalanceSide: 'debit',
          currency: 'RWF',
        },
      }));

    const existingSeedTxn = await tx.transaction.findFirst({
      where: { orgId, idempotencyKey: 'seed-rotation-pool-funding' },
    });
    if (!existingSeedTxn) {
      const txn = await tx.transaction.create({
        data: {
          orgId,
          transactionType: 'manual_adjustment',
          description: 'Seed funding for rotation pool demo',
          idempotencyKey: 'seed-rotation-pool-funding',
          initiatedBy: initiatedByUserId,
        },
      });
      const amount = 500_000n;
      await tx.ledgerEntry.createMany({
        data: [
          { orgId, transactionId: txn.id, accountId: cashAccount.id, direction: 'debit', amount },
          { orgId, transactionId: txn.id, accountId: poolAccount.id, direction: 'credit', amount },
        ],
      });
    }
  });

  console.log('  Rotation demo: schedule, queue entry, and pool funding seeded.');
}

async function main(): Promise<void> {
  const allPermissionKeys = new Set(Object.values(ROLE_PERMISSION_GRANTS).flat());

  for (const key of allPermissionKeys) {
    await prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
  }
  console.log(`Seeded ${allPermissionKeys.size} permissions.`);

  for (const role of ORG_ROLES) {
    const roleRow = await prisma.role.upsert({
      where: { key: role.key },
      update: { name: role.name, scope: 'organisation' },
      create: { key: role.key, name: role.name, scope: 'organisation' },
    });

    const grants = ROLE_PERMISSION_GRANTS[role.key];
    for (const permissionKey of grants) {
      const permission = await prisma.permission.findUniqueOrThrow({ where: { key: permissionKey } });
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: roleRow.id, permissionId: permission.id } },
        update: {},
        create: { roleId: roleRow.id, permissionId: permission.id },
      });
    }
    console.log(`Seeded role ${role.key} with ${grants.length} permission grants.`);
  }

  for (const role of PLATFORM_ROLES) {
    await prisma.role.upsert({
      where: { key: role.key },
      update: { name: role.name, scope: 'platform' },
      create: { key: role.key, name: role.name, scope: 'platform' },
    });
  }
  console.log(`Seeded ${PLATFORM_ROLES.length} platform roles (no role_permission grants in Phase 1).`);

  await seedTestAccounts();
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
