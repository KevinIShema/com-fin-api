# com-fin-api

Multi-tenant backend for community finance groups (ROSCA/Ibimina, savings groups). This is the **MVP**, scoped to small informal groups run by an elected volunteer committee. A separate backend is planned later for cooperatives/SACCOs, whose governance (hired manager, elected board, independent supervisory committee, dedicated loan committee) doesn't fit this MVP's simpler role model — see "Roles" below.

## Architecture, in five points

**1. Multi-tenancy is enforced by Postgres, not app code.** Every tenant-owned table has an `org_id` column with a **Row-Level Security** policy on it — the database refuses to return rows outside the caller's current org, not just an app-level `WHERE org_id = ...`. This is why there are three separate DB connection roles (see [Environment variables](#environment-variables)):

| Role | Used by | RLS applies? |
|---|---|---|
| migrate/owner (e.g. your own Postgres user) | Prisma CLI only, never the running app | No — owners bypass RLS by default, so this role must never serve a request |
| `com_fin_app` | Every ordinary request | Yes, in full |
| `platform_bypass` | Audit log writes and a few named cross-org platform-panel operations | No (`BYPASSRLS`), used deliberately and narrowly |

**2. Every request passes through a fixed guard chain** ([app.module.ts](src/app.module.ts)):
`ThrottlerGuard` → `JwtAuthGuard` → `RequiresPlatformRoleGuard` → `OrgSelectedGuard` → `OrganisationActiveGuard` → `RequiresModuleGuard` → `RequiresPermissionGuard` — rate limit, then auth, then (if applicable) platform-staff check, then "which org are you acting in," then "is that org active," then "is this feature module on for that org," then "do you have permission for this specific action." Each guard is a no-op for routes that don't declare metadata it cares about.

**3. Auth has two separate worlds.** A `User` can have an org **Membership** (role: `member`, via the member-facing app) and/or be **OrganisationStaff** (role: `org_admin`/`treasurer`/`secretary`, via the admin app, one org per account) — that's the tenant side. Separately, a `User` can have a **PlatformMembership** (role: `platform_admin`) for internal staff managing every tenant — no organisation involved.

**4. RBAC is data, not code.** `Role`, `Permission`, and `RolePermission` are database tables, seeded by [seed.ts](src/database/prisma/seed.ts). [CaslAbilityFactory](src/common/rbac/casl-ability.factory.ts) builds a per-request CASL ability from those grants; `@RequiresPermission('read', 'LedgerEntry')`-style decorators on controllers check against it. Adding or narrowing a role is a seed-data change, not a controller rewrite.

**5. Versioning is explicit.** [src/v1.module.ts](src/v1.module.ts) aggregates every current feature module — the single answer to "what ships under `/api/v1`". A future v2 is a sibling `v2.module.ts` imported alongside it in `app.module.ts`; existing v1 routes and behaviour don't change.

### Roles (MVP)

| Role | Scope | Core job |
|---|---|---|
| `org_admin` | organisation | Runs the group — full access |
| `treasurer` | organisation | Handles the money — transactions, contributions, loan review |
| `secretary` | organisation | Handles the records — meetings, attendance |
| `member` | organisation | Self-service — own contributions, own loan applications |
| `platform_admin` | platform | Manages every tenant — approves orgs, manages platform staff |

## Local setup

Prerequisites: Postgres running locally, Node 20+.

1. **Create a dedicated database and enable required extensions:**
   ```bash
   psql -d postgres -c "CREATE DATABASE com_fin_dev;"
   psql -d com_fin_dev -c "CREATE EXTENSION IF NOT EXISTS citext; CREATE EXTENSION IF NOT EXISTS pgcrypto;"
   ```

2. **Copy `.env.example` to `.env`** and fill in `DATABASE_MIGRATE_URL` (your own Postgres role, password-auth over `localhost:5432`), `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` (`openssl rand -base64 32` each). `DATABASE_URL` and `DATABASE_PLATFORM_BYPASS_URL` can keep the example's `com_fin_app`/`platform_bypass` credentials — the next step creates those roles with exactly those passwords.

3. **Install dependencies and bootstrap the app-specific DB roles:**
   ```bash
   npm install
   npm run db:bootstrap-roles
   ```

4. **Run migrations, then seed:**
   ```bash
   npx prisma migrate deploy --schema src/database/prisma/schema.prisma
   npm run prisma:seed
   ```
   The seed creates one organisation ("Seed Test Ibimina") with one login per org role, plus one platform_admin account — all password `Passw0rd!123`:

   | Email | Role |
   |---|---|
   | org_admin@seed.test | org_admin |
   | treasurer@seed.test | treasurer |
   | secretary@seed.test | secretary |
   | member@seed.test | member |
   | platform_admin@seed.test | platform_admin (platform portal) |

5. **Start the dev server:**
   ```bash
   npm run start:dev
   ```
   API on `http://localhost:4000/api/v1`, Swagger docs at `http://localhost:4000/api/docs`.

6. **Sanity check:**
   ```bash
   curl http://localhost:4000/api/v1/health/readiness

   curl -X POST http://localhost:4000/api/v1/auth/login \
     -H "Content-Type: application/json" \
     -d '{"identifier":"org_admin@seed.test","password":"Passw0rd!123"}'
   ```
   Use the returned `accessToken` as a `Bearer` token, and the org id from the response's `staffOrg.orgId` as an `X-Org-Id` header, to call org-scoped endpoints (e.g. `GET /api/v1/organisations/:orgId/memberships`).

## Testing

```bash
npm test                # unit tests — no DB required
npm run test:integration  # spins up a real Postgres via testcontainers, runs migrations against it
```

`test/critical-invariants/` holds tests marked "MUST NEVER REGRESS" — tenant isolation (RLS), ledger balance invariants, audit hash-chain integrity under concurrency. These exist specifically to catch a change that looks correct in application code but breaks a database-enforced guarantee.
