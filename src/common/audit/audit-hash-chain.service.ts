import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import stringify from 'fast-json-stable-stringify';

export interface AuditHashPayload {
  action: string;
  subjectType: string;
  subjectId: string;
  orgId: string | null;
  actorUserId: string | null;
  metadata: unknown;
  occurredAt: string;
}

@Injectable()
export class AuditHashChainService {
  /**
   * hash = sha256(prevHash || canonicalJSON(payload)). Canonical (deterministically
   * key-ordered) JSON is required — plain JSON.stringify's key order is
   * insertion-order-dependent, which would make the hash unreproducible by an
   * auditor recomputing the chain from stored rows.
   */
  computeHash(prevHash: string | null, payload: AuditHashPayload): string {
    const canonical = stringify(payload);
    return createHash('sha256').update((prevHash ?? '') + canonical).digest('hex');
  }
}
