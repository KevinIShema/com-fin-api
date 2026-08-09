import { Injectable } from '@nestjs/common';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { ContributionScheduleRepository } from '../contribution-schedules/repositories/contribution-schedule.repository';
import { MeetingRepository } from '../meetings/repositories/meeting.repository';
import { AttendanceRepository } from '../meetings/repositories/attendance.repository';
import { MembershipRepository } from '../memberships/repositories/membership.repository';
import { RotationSummaryRepository } from './repositories/rotation-summary.repository';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import type { ContributionScheduleRecord } from '../contribution-schedules/domain/contribution-schedule.types';
import type { LedgerEntryRecord } from '../ledger/domain/ledger.types';
import type {
  AttendanceSummaryDto,
  DashboardSnapshotResponseDto,
  DashboardTransactionDto,
  NextContributionDto,
  NextMeetingDto,
  RotationQueueSummaryDto,
  SavingsSummaryDto,
} from './dto/dashboard-snapshot.response.dto';

const RECENT_TRANSACTIONS_LIMIT = 5;

@Injectable()
export class MemberDashboardService {
  constructor(
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly contributionScheduleRepository: ContributionScheduleRepository,
    private readonly meetingRepository: MeetingRepository,
    private readonly attendanceRepository: AttendanceRepository,
    private readonly membershipRepository: MembershipRepository,
    private readonly rotationSummaryRepository: RotationSummaryRepository,
    private readonly tenantContext: TenantContextService,
  ) {}

  async getSnapshot(orgId: string, membershipId: string): Promise<DashboardSnapshotResponseDto> {
    const tx = this.tenantContext.getClient();
    const membership = await this.membershipRepository.findById(tx, orgId, membershipId);

    const [savingsAccount, loanAccount, nextContribution, nextMeeting, attendance, rotationEnabled] = await Promise.all([
      this.accountService.ensureMemberSavingsAccount(orgId, membershipId),
      this.accountService.ensureMemberLoanAccount(orgId, membershipId),
      this.getNextContribution(orgId, membership?.groupId ?? null),
      this.getNextMeeting(orgId),
      this.getAttendanceSummary(orgId, membershipId),
      this.isModuleEnabled(orgId, 'rotation_queue'),
    ]);

    const [savingsBalance, recentTransactions, rotation] = await Promise.all([
      this.accountService.getBalance(orgId, savingsAccount.id),
      this.getRecentTransactions(orgId, [savingsAccount.id, loanAccount.id]),
      rotationEnabled && nextContribution
        ? this.rotationSummaryRepository.summaryForSchedule(orgId, nextContribution.id, membershipId)
        : Promise.resolve(null),
    ]);

    const savings: SavingsSummaryDto = {
      accountId: savingsAccount.id,
      balance: Number(savingsBalance),
      currency: savingsAccount.currency,
      asOf: new Date().toISOString(),
    };

    return {
      savings,
      nextContribution: nextContribution ? this.toNextContributionDto(nextContribution) : null,
      nextMeeting,
      rotation: rotation
        ? ({
            currentMemberPosition: rotation.currentMemberPosition,
            totalPositions: rotation.totalPositions,
            nextPayoutPeriod: rotation.nextPayoutPeriod ? rotation.nextPayoutPeriod.toISOString().slice(0, 10) : null,
            queue: rotation.queue.map((entry) => ({
              membershipId: entry.membershipId,
              memberName: entry.memberName,
              position: entry.position,
              status: entry.status,
              scheduledPeriod: entry.scheduledPeriod.toISOString().slice(0, 10),
              isCurrentMember: entry.isCurrentMember,
            })),
          } satisfies RotationQueueSummaryDto)
        : null,
      attendance,
      recentTransactions,
      // No Announcement model exists in the schema — see this module's design
      // note (Phase 1 data model doesn't include announcements; the Member
      // App's own type comment admits this shape was invented ahead of any
      // backend). Always empty until that's built, deliberately deferred.
      announcements: [],
    };
  }

  private async getNextContribution(orgId: string, groupId: string | null): Promise<ContributionScheduleRecord | null> {
    const scoped = await this.contributionScheduleRepository.listActiveForGroup(orgId, groupId);
    if (scoped.length > 0) return scoped[0];
    if (groupId === null) return null;
    const orgWide = await this.contributionScheduleRepository.listActiveForGroup(orgId, null);
    return orgWide[0] ?? null;
  }

  private toNextContributionDto(schedule: ContributionScheduleRecord): NextContributionDto {
    return {
      id: schedule.id,
      name: schedule.name,
      frequency: schedule.frequency,
      amountExpected: Number(schedule.amountExpected),
      nextDueDate: computeNextDueDate(schedule.startDate, schedule.frequency, new Date()).toISOString().slice(0, 10),
      status: schedule.status,
    };
  }

  private async getNextMeeting(orgId: string): Promise<NextMeetingDto | null> {
    const meeting = await this.meetingRepository.findNextScheduled(orgId);
    if (!meeting) return null;
    return {
      id: meeting.id,
      orgId: meeting.orgId,
      scheduledAt: meeting.scheduledAt.toISOString(),
      location: meeting.location,
      agenda: meeting.agenda,
      minutes: meeting.minutes,
      status: meeting.status,
      finalizedAt: meeting.finalizedAt ? meeting.finalizedAt.toISOString() : null,
    };
  }

  private async getAttendanceSummary(orgId: string, membershipId: string): Promise<AttendanceSummaryDto> {
    const { attendedCount, totalMeetings } = await this.attendanceRepository.summaryForMembership(orgId, membershipId);
    return {
      attendedCount,
      totalMeetings,
      percentage: totalMeetings === 0 ? 0 : Math.round((attendedCount / totalMeetings) * 100),
    };
  }

  private async getRecentTransactions(orgId: string, accountIds: string[]): Promise<DashboardTransactionDto[]> {
    const entryLists = await Promise.all(
      accountIds.map((accountId) =>
        this.ledgerService.listAccountEntries(orgId, accountId, { page: 1, pageSize: RECENT_TRANSACTIONS_LIMIT }),
      ),
    );
    const merged: LedgerEntryRecord[] = entryLists.flatMap((r) => r.items);
    merged.sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime());
    return merged.slice(0, RECENT_TRANSACTIONS_LIMIT).map((entry) => ({
      id: entry.transactionId,
      orgId,
      transactionType: entry.transactionType,
      description: entry.transactionDescription,
      amount: Number(entry.amount),
      // Every transaction that reaches the ledger has already been posted
      // (see LedgerService.postTransaction) — there's no "pending" ledger
      // transaction state, unlike PaymentClaim/LoanRepayment upstream of it.
      status: 'completed',
      occurredAt: entry.occurredAt.toISOString(),
    }));
  }

  private async isModuleEnabled(orgId: string, moduleKey: string): Promise<boolean> {
    const tx = this.tenantContext.getClient();
    const row = await tx.organisationModule.findUnique({
      where: { orgId_moduleKey: { orgId, moduleKey } },
      select: { enabled: true },
    });
    return row?.enabled ?? false;
  }
}

/** Walks forward from startDate by `frequency` increments until reaching a date >= `now`. */
function computeNextDueDate(startDate: Date, frequency: string, now: Date): Date {
  let due = new Date(startDate);
  const stepDays = frequency === 'weekly' ? 7 : frequency === 'biweekly' ? 14 : null;
  if (stepDays) {
    if (due >= now) return due;
    const elapsedDays = Math.ceil((now.getTime() - due.getTime()) / (24 * 60 * 60 * 1000));
    const steps = Math.ceil(elapsedDays / stepDays);
    due.setDate(due.getDate() + steps * stepDays);
    return due;
  }
  // monthly
  while (due < now) {
    due = new Date(due.getFullYear(), due.getMonth() + 1, due.getDate());
  }
  return due;
}
