import { ConfigService } from '@nestjs/config';
import type { ThrottlerModuleOptions } from '@nestjs/throttler';
import type { AppConfig } from '../../config/configuration';

/**
 * `ThrottlerModule.forRootAsync()`'s factory. No `storage` option is set,
 * which means @nestjs/throttler's default in-memory storage: correct and
 * effective on a single warm instance, but NOT shared across multiple
 * instances or serverless cold starts — each new instance starts counting
 * from zero, so a distributed attacker can get more than `limit` requests
 * through in aggregate. Confirmed as the deliberate choice for now (no Redis
 * infrastructure required); upgrading later is a one-line change here
 * (`storage: new ThrottlerStorageRedisService(...)`), not a rewrite of
 * anything that consumes this module.
 */
export function throttlerConfigFactory(config: ConfigService<AppConfig, true>): ThrottlerModuleOptions {
  const throttle = config.get('throttle', { infer: true });
  return {
    throttlers: [{ ttl: throttle.ttlMs, limit: throttle.limit }],
  };
}
