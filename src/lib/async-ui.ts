import { asLaunchLanguage } from '@/lib/client-locale';
import { creatorT } from '@/lib/creator-ui-messages';
/** Classify redeem / fetch failures for retryable vs terminal UI. */

export type FailureKind = 'terminal' | 'retryable';

export function classifyInviteRedeemFailure(code: string | undefined): FailureKind {
  switch (code) {
    case 'revoked':
    case 'expired':
    case 'locked':
    case 'incomplete':
      return 'terminal';
    default:
      return 'retryable';
  }
}

export function inviteRedeemMessage(code: string | undefined, locale: string = 'en'): string {
  const key =
    code === 'revoked'
      ? 'creator.invite.err.revoked'
      : code === 'expired'
        ? 'creator.invite.err.expired'
        : code === 'locked'
          ? 'creator.invite.err.closed'
          : code === 'incomplete'
            ? 'creator.invite.err.missing'
            : 'creator.invite.err.unknown';
  return creatorT(asLaunchLanguage(locale), key);
}

export function classifyShareRedeemFailure(code: string | undefined): FailureKind {
  switch (code) {
    case 'revoked':
    case 'expired':
    case 'not_found':
    case 'incomplete':
      return 'terminal';
    default:
      return 'retryable';
  }
}

export function shareRedeemMessage(code: string | undefined, locale: string = 'en'): string {
  const key =
    code === 'expired'
      ? 'creator.viewLink.err.expired'
      : code === 'revoked'
        ? 'creator.viewLink.err.revoked'
        : code === 'not_found'
          ? 'creator.viewLink.err.notFound'
          : code === 'unavailable'
            ? 'creator.viewLink.err.unavailable'
            : code === 'incomplete'
              ? 'creator.viewLink.err.missing'
              : 'creator.viewLink.err.unknown';
  return creatorT(asLaunchLanguage(locale), key);
}
