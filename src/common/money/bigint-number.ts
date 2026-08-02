/**
 * The ledger stores every amount as a BigInt (whole RWF, never a float) — see
 * ledger.md. Several newer API contracts (PendingContribution.amount,
 * ContributionSchedule.amountExpected, LoanApplication.requestedAmount)
 * serialize amounts as a plain `number` instead of the string convention used
 * by AccountBalanceResponseDto, to match what com-fin-admin's generated SDK
 * client already consumes (see the contribution-schedules milestone plan,
 * decision #8) — this bounds-checks at that one serialization boundary rather
 * than silently truncating on overflow.
 */
export function bigintToSafeNumber(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new RangeError(`Amount ${value} exceeds the safe integer range for numeric serialization.`);
  }
  return Number(value);
}
