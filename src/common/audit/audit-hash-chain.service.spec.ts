import { AuditHashChainService } from './audit-hash-chain.service';

describe('AuditHashChainService', () => {
  const service = new AuditHashChainService();

  const basePayload = {
    action: 'transaction.create',
    subjectType: 'Transaction',
    subjectId: 'txn-1',
    orgId: 'org-1',
    actorUserId: 'user-1',
    metadata: { amount: 5000 },
    occurredAt: '2026-01-01T00:00:00.000Z',
  };

  it('is deterministic for the same prevHash and payload', () => {
    const a = service.computeHash('prev-hash', basePayload);
    const b = service.computeHash('prev-hash', basePayload);
    expect(a).toBe(b);
  });

  it('is independent of the object key insertion order (canonical JSON)', () => {
    const reordered = {
      occurredAt: basePayload.occurredAt,
      metadata: basePayload.metadata,
      actorUserId: basePayload.actorUserId,
      orgId: basePayload.orgId,
      subjectId: basePayload.subjectId,
      subjectType: basePayload.subjectType,
      action: basePayload.action,
    };
    expect(service.computeHash('prev-hash', basePayload)).toBe(service.computeHash('prev-hash', reordered));
  });

  it('changes when prevHash changes', () => {
    const a = service.computeHash('prev-a', basePayload);
    const b = service.computeHash('prev-b', basePayload);
    expect(a).not.toBe(b);
  });

  it('changes when any payload field changes', () => {
    const a = service.computeHash('prev-hash', basePayload);
    const b = service.computeHash('prev-hash', { ...basePayload, subjectId: 'txn-2' });
    expect(a).not.toBe(b);
  });

  it('treats a null prevHash (chain genesis) as an empty prefix', () => {
    const withNull = service.computeHash(null, basePayload);
    const withEmptyString = service.computeHash('', basePayload);
    expect(withNull).toBe(withEmptyString);
  });

  it('produces a 64-character lowercase hex sha256 digest', () => {
    const hash = service.computeHash(null, basePayload);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
