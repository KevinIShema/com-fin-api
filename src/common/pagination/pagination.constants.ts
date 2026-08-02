/**
 * The single source of truth for pagination defaults. Not env-driven (there's
 * no realistic operational need to change these without a deploy, and
 * class-validator decorator defaults below must be static values evaluated
 * once at class-definition time — a DTO class cannot inject ConfigService),
 * but centralized here rather than as magic numbers duplicated between the
 * DTO and configuration.ts's `pagination` section.
 */
export const PAGINATION_DEFAULTS = {
  defaultPage: 1,
  defaultPageSize: 20,
  maxPageSize: 100,
} as const;
