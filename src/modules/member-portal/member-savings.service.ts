import { Injectable } from '@nestjs/common';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { AccountService } from '../ledger/account.service';
import { LedgerRepository } from '../ledger/repositories/ledger.repository';
import { ContributionSchedulesService } from '../contribution-schedules/contribution-schedules.service';
import { PaymentClaimRepository } from '../pending-contributions/repositories/payment-claim.repository';
import { StatementsService } from '../statements/statements.service';
import { computeNextDueDate, listPastSchedulePeriods } from './utils/schedule-dates';

export interface MemberSavingsSummaryView {
  accountId: string;
  accountNumber?: string;
  balance: number;
  currency: string;
  asOf: Date;
}

export interface MemberContributionView {
  id: string;
  orgId: string;
  transactionType: string;
  description: string | null;
  amount: number;
  status: string;
  occurredAt: Date;
}

export interface MemberScheduleView {
  id: string;
  name: string;
  frequency: string;
  amountExpected: number;
  nextDueDate: Date;
  status: string;
}

export interface MemberMissedContributionView {
  scheduleId: string;
  scheduleName: string;
  periodStart: Date;
  periodEnd: Date;
  amountExpected: number;
}

@Injectable()
export class MemberSavingsService {
  constructor(
    private readonly accountService: AccountService,
    private readonly ledgerRepository: LedgerRepository,
    private readonly schedulesService: ContributionSchedulesService,
    private readonly paymentClaimRepository: PaymentClaimRepository,
    private readonly statementsService: StatementsService,
  ) {}

  async getSummary(orgId: string, membershipId: string): Promise<MemberSavingsSummaryView> {
    const account = await this.accountService.ensureMemberSavingsAccount(orgId, membershipId);
    const balance = await this.accountService.getBalance(orgId, account.id);
    return {
      accountId: account.id,
      accountNumber: account.accountNumber,
      balance: bigintToSafeNumber(balance),
      currency: account.currency,
      asOf: new Date(),
    };
  }

  async getContributionHistory(orgId: string, membershipId: string, limit = 20): Promise<MemberContributionView[]> {
    const account = await this.accountService.ensureMemberSavingsAccount(orgId, membershipId);
    const ledgerItems = await this.ledgerRepository.listMemberContributionTransactions(orgId, account.id, limit);
    const pendingClaims = await this.paymentClaimRepository.list(orgId, {
      membershipId,
      page: 1,
      pageSize: limit,
    });
    const pendingItems: MemberContributionView[] = pendingClaims.items
      .filter((c) => c.status === 'pending')
      .map((c) => ({
        id: c.id,
        orgId,
        transactionType: 'contribution',
        description: c.notes ?? 'Contribution pending verification',
        amount: bigintToSafeNumber(c.claimedAmount),
        status: 'pending',
        occurredAt: c.createdAt,
      }));
    const merged = [...ledgerItems, ...pendingItems].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
    return merged.slice(0, limit);
  }

  async getSchedule(orgId: string): Promise<MemberScheduleView[]> {
    const { items } = await this.schedulesService.list(orgId, { page: 1, pageSize: 100 });
    return items
      .filter((schedule) => schedule.status === 'active')
      .map((schedule) => ({
      id: schedule.id,
      name: schedule.name,
      frequency: schedule.frequency,
      amountExpected: schedule.amountExpected,
      nextDueDate: computeNextDueDate(schedule.startDate, schedule.frequency, schedule.endDate),
      status: schedule.status,
    }));
  }

  async getMissedContributions(orgId: string, membershipId: string): Promise<MemberMissedContributionView[]> {
    const { items: schedules } = await this.schedulesService.list(orgId, { page: 1, pageSize: 100 });
    const activeSchedules = schedules.filter((s) => s.status === 'active');
    const { items: claims } = await this.paymentClaimRepository.list(orgId, { membershipId, page: 1, pageSize: 500 });
    const verifiedClaims = claims.filter((c) => c.status === 'verified');
    const missed: MemberMissedContributionView[] = [];

    for (const schedule of activeSchedules) {
      const periods = listPastSchedulePeriods(schedule.startDate, schedule.frequency, schedule.endDate);
      for (const period of periods) {
        const covered = verifiedClaims.some(
          (c) =>
            c.contributionScheduleId === schedule.id &&
            c.reviewedAt &&
            c.reviewedAt >= period.periodStart &&
            c.reviewedAt < period.periodEnd,
        );
        if (!covered) {
          missed.push({
            scheduleId: schedule.id,
            scheduleName: schedule.name,
            periodStart: period.periodStart,
            periodEnd: period.periodEnd,
            amountExpected: schedule.amountExpected,
          });
        }
      }
    }
    return missed;
  }

  async exportStatement(
    orgId: string,
    tenant: TenantRequestContext,
    periodStart: string,
    periodEnd: string,
  ): Promise<{ csv: string; filename: string }> {
    const lines = await this.statementsService.generate(orgId, tenant, {
      membershipId: tenant.membershipId,
      periodStart,
      periodEnd,
    });
    const header = 'Date,Type,Description,Debit (RWF),Credit (RWF),Running Balance (RWF)';
    const rows = lines.map((line) =>
      [
        line.date.toISOString().slice(0, 10),
        line.transaction.transactionType,
        csvEscape(line.description),
        String(line.debit),
        String(line.credit),
        String(line.runningBalance),
      ].join(','),
    );
    const csv = [header, ...rows].join('\n');
    const filename = `statement-${periodStart.slice(0, 10)}-to-${periodEnd.slice(0, 10)}.csv`;
    return { csv, filename };
  }
}

function csvEscape(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}
