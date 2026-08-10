import { Injectable } from '@nestjs/common';
import { PendingContributionsService } from '../pending-contributions/pending-contributions.service';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import type { MemberPaymentProvider } from './dto/member-contribution-claim.dto';

const PROVIDER_TO_BACKEND: Record<MemberPaymentProvider, { method: string; notes: string }> = {
  mtn_momo: { method: 'mobile_money', notes: 'provider:mtn_momo' },
  airtel_money: { method: 'mobile_money', notes: 'provider:airtel_money' },
  bank_transfer: { method: 'bank_transfer', notes: 'provider:bank_transfer' },
  linked_account: { method: 'bank_transfer', notes: 'provider:linked_account' },
};

const PROVIDER_FEES: Record<MemberPaymentProvider, number> = {
  mtn_momo: 100,
  airtel_money: 100,
  bank_transfer: 0,
  linked_account: 0,
};

@Injectable()
export class MemberContributionsService {
  constructor(private readonly pendingContributionsService: PendingContributionsService) {}

  getPaymentMethods() {
    return {
      methods: (Object.keys(PROVIDER_TO_BACKEND) as MemberPaymentProvider[]).map((id) => ({
        id,
        backendMethod: PROVIDER_TO_BACKEND[id].method,
        fee: PROVIDER_FEES[id],
        linkedAccountHint: id === 'linked_account' ? '*4829' : null,
      })),
    };
  }

  async claim(
    orgId: string,
    tenant: TenantRequestContext,
    userId: string,
    input: {
      contributionScheduleId?: string;
      amount: number;
      provider: MemberPaymentProvider;
      reference?: string;
    },
    idempotencyKey: string,
  ) {
    const mapped = PROVIDER_TO_BACKEND[input.provider];
    return this.pendingContributionsService.claim(
      orgId,
      { userId, membershipId: tenant.membershipId, roleKey: tenant.roleKey },
      {
        contributionScheduleId: input.contributionScheduleId,
        amount: input.amount,
        method: mapped.method,
        reference: input.reference,
        notes: mapped.notes,
      },
      idempotencyKey,
    );
  }

  async getClaim(orgId: string, tenant: TenantRequestContext, userId: string, claimId: string) {
    return this.pendingContributionsService.get(
      orgId,
      { userId, membershipId: tenant.membershipId, roleKey: tenant.roleKey },
      claimId,
    );
  }
}
