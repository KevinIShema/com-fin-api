export type ScheduleFrequency = 'weekly' | 'biweekly' | 'monthly';

export function addSchedulePeriod(date: Date, frequency: string): Date {
  const next = new Date(date);
  switch (frequency) {
    case 'weekly':
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case 'biweekly':
      next.setUTCDate(next.getUTCDate() + 14);
      break;
    case 'monthly':
    default:
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
  }
  return next;
}

/** Next due date on or after today for an active schedule. */
export function computeNextDueDate(startDate: Date, frequency: string, endDate: Date | null, asOf = new Date()): Date {
  let cursor = new Date(startDate);
  cursor.setUTCHours(0, 0, 0, 0);
  const today = new Date(asOf);
  today.setUTCHours(0, 0, 0, 0);
  while (cursor < today) {
    const next = addSchedulePeriod(cursor, frequency);
    if (endDate && next > endDate) return cursor;
    cursor = next;
  }
  return cursor;
}

export interface SchedulePeriod {
  periodStart: Date;
  periodEnd: Date;
}

/** Walk expected contribution periods from schedule start up to (but not including) the current period. */
export function listPastSchedulePeriods(
  startDate: Date,
  frequency: string,
  endDate: Date | null,
  asOf = new Date(),
): SchedulePeriod[] {
  const periods: SchedulePeriod[] = [];
  let periodStart = new Date(startDate);
  periodStart.setUTCHours(0, 0, 0, 0);
  const today = new Date(asOf);
  today.setUTCHours(0, 0, 0, 0);

  while (periodStart < today) {
    const periodEnd = addSchedulePeriod(periodStart, frequency);
    if (endDate && periodStart > endDate) break;
    if (periodEnd <= today) {
      periods.push({ periodStart: new Date(periodStart), periodEnd: new Date(periodEnd) });
    }
    periodStart = periodEnd;
    if (endDate && periodStart > endDate) break;
  }
  return periods;
}
