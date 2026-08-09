/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as argon2 from 'argon2';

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

const PLATFORM_ROLES = [
  { key: 'platform_admin', name: 'Platform Admin' },
  { key: 'platform_support', name: 'Platform Support' },
  { key: 'platform_compliance', name: 'Platform Compliance' },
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
  attendance: ['create', 'read', 'update'],
  receipt: ['create', 'read'],
  payment_claim: ['create', 'read', 'update'],
  loan_application: ['create', 'read', 'update'],
  loan_repayment: ['create', 'read', 'update'],
  notification: ['read', 'update'],
  audit_log: ['read'],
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
    'membership:read',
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
    // Staff only review — comment/approve/reject.
    'loan_application:read',
    'loan_application:update',
    // Same reasoning as loan_application:create's absence, one line up —
    // repayments are member-submitted only.
    'loan_repayment:read',
    'loan_repayment:update',
    'notification:read',
    'notification:update',
    'audit_log:read',
  ],
  secretary: [
    'organisation:read',
    'membership:read',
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
    'notification:read',
    'notification:update',
  ],
  member: [
    'organisation:read',
    'membership:read',
    'contribution_schedule:read',
    'group:read',
    'rotation_queue:read',
    'meeting:read',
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
  ],
};

/**
 * Login-testable seed accounts, one per role — same password for all, so the
 * only thing that varies between logins is which role/portal you're exercising.
 * Admin-portal accounts (org_admin/treasurer/secretary/member) are memberships on
 * SEED_ORG_NAME. Platform-portal accounts (platform_admin/platform_support/
 * platform_compliance) are platform_membership rows — no organisation involved.
 */
const SEED_PASSWORD = 'Passw0rd!123';
const SEED_ORG_NAME = 'Seed Test Ibimina';
const SEED_PENDING_ORG_NAME = 'Seed Pending Ibimina';
const SEED_EMAIL_DOMAIN = 'seed.test';

// The nav-bearing module keys from com-fin-admin's MODULE_CATALOGUE (the rest
// are reserved keys with no Phase-1 UI yet). Registration never enables these
// automatically — platform staff must explicitly toggle each one — so without
// this the admin portal's nav has nothing to show at all.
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
  let orgAdminUserId: string | undefined;
  // membership/organisation_staff RLS FORCEs even on the migrate/owner role,
  // and their WITH CHECK clauses (unlike USING) have no missing_ok fallback —
  // app.current_org_id must be set for the duration of the insert/update,
  // same as TenantContextService.withOrgScope() does per-request.
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.current_org_id', ${orgId}, true)`;
    for (const role of ORG_ROLES) {
      const email = `${role.key}@${SEED_EMAIL_DOMAIN}`;
      const user = await prisma.user.upsert({
        where: { email },
        // Explicit here (not just relying on the column default) so re-running
        // seed against a DB seeded before the 'en' default lands still fixes
        // these test accounts — preferredLanguage is otherwise strictly
        // self-service, never assigned on a real user's behalf.
        update: { passwordHash, preferredLanguage: 'en' },
        create: { email, passwordHash, fullName: `Seed ${role.name}`, preferredLanguage: 'en' },
      });
      const roleRow = await prisma.role.findUniqueOrThrow({ where: { key: role.key } });

      // The staff/member split: org_admin/treasurer/secretary are
      // organisation_staff (one org per account, com-fin-admin); plain
      // 'member' stays a Membership row (multi-org, com-fin-member-app).
      if (role.key === 'member') {
        await tx.membership.upsert({
          where: { orgId_userId: { orgId, userId: user.id } },
          update: { roleId: roleRow.id, status: 'active' },
          create: { orgId, userId: user.id, roleId: roleRow.id },
        });
      } else {
        if (role.key === 'org_admin') orgAdminUserId = user.id;
        await tx.organisationStaff.upsert({
          where: { userId: user.id },
          update: { orgId, roleId: roleRow.id, status: 'active' },
          create: { orgId, userId: user.id, roleId: roleRow.id },
        });
      }
      console.log(`  Admin portal — ${role.key}: ${email} / ${SEED_PASSWORD}`);
    }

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

  for (const role of PLATFORM_ROLES) {
    const email = `${role.key}@${SEED_EMAIL_DOMAIN}`;
    const user = await prisma.user.upsert({
      where: { email },
      update: { passwordHash, preferredLanguage: 'en' },
      create: { email, passwordHash, fullName: `Seed ${role.name}`, preferredLanguage: 'en' },
    });
    const roleRow = await prisma.role.findUniqueOrThrow({ where: { key: role.key } });
    await prisma.platformMembership.upsert({
      where: { userId: user.id },
      update: { roleId: roleRow.id, status: 'active' },
      create: { userId: user.id, roleId: roleRow.id },
    });
    console.log(`  Platform portal — ${role.key}: ${email} / ${SEED_PASSWORD}`);
  }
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
