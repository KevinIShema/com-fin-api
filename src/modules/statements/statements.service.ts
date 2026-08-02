import { Injectable } from '@nestjs/common';
import { AccountService } from '../ledger/account.service';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { StatementRepository } from './repositories/statement.repository';
import { StatementAccessDeniedError } from './domain/statement.errors';

export interface GenerateStatementInput {
  membershipId: string;
  periodStart: string;
  periodEnd: string;
}

export interface CallerContext {
  membershipId: string;
  roleKey: string;
}

export interface StatementLineView {
  date: Date;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
  transaction: { id: string; transactionType: string };
}

@Injectable()
export class StatementsService {
  constructor(
    private readonly repository: StatementRepository,
    private readonly accountService: AccountService,
  ) {}

  async generate(orgId: string, caller: CallerContext, input: GenerateStatementInput): Promise<StatementLineView[]> {
    if (caller.roleKey === 'member' && input.membershipId !== caller.membershipId) {
      throw new StatementAccessDeniedError();
    }

    const account = await this.accountService.ensureMemberSavingsAccount(orgId, input.membershipId);
    const periodStart = new Date(`${input.periodStart}T00:00:00.000Z`);
    const periodEnd = new Date(`${input.periodEnd}T23:59:59.999Z`);

    const opening = await this.repository.sumEntriesBeforeByDirection(account.id, periodStart);
    const creditNormal = account.normalBalanceSide === 'credit';
    let runningBalance = creditNormal ? opening.credit - opening.debit : opening.debit - opening.credit;

    const entries = await this.repository.listEntriesInWindow(account.id, periodStart, periodEnd);
    return entries.map((entry) => {
      const signedDelta = entry.direction === (creditNormal ? 'credit' : 'debit') ? entry.amount : -entry.amount;
      runningBalance += signedDelta;
      return {
        date: entry.createdAt,
        description: entry.description ?? entry.transactionType,
        debit: entry.direction === 'debit' ? bigintToSafeNumber(entry.amount) : 0,
        credit: entry.direction === 'credit' ? bigintToSafeNumber(entry.amount) : 0,
        runningBalance: bigintToSafeNumber(runningBalance),
        transaction: { id: entry.transactionId, transactionType: entry.transactionType },
      };
    });
  }
}
