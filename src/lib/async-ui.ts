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
  const nl = locale === 'nl';
  switch (code) {
    case 'revoked':
      return nl ? 'Deze uitnodiging is ingetrokken.' : 'This invitation was revoked.';
    case 'expired':
      return nl ? 'Deze uitnodiging is verlopen.' : 'This invitation has expired.';
    case 'locked':
      return nl ? 'Bijdragen zijn op dit moment gesloten.' : 'Contributions are closed for now.';
    case 'incomplete':
      return nl ? 'Deze uitnodigingslink ontbreekt of is onvolledig.' : 'This invitation link is missing or incomplete.';
    default:
      return nl ? 'We konden deze uitnodiging niet openen.' : 'We could not open this invitation.';
  }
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
  const nl = locale === 'nl';
  switch (code) {
    case 'expired':
      return nl ? 'Deze kijklink is verlopen.' : 'This private viewing link has expired.';
    case 'revoked':
      return nl ? 'Deze kijklink is ingetrokken.' : 'This private viewing link was revoked.';
    case 'not_found':
      return nl ? 'Deze kijklink bestaat niet.' : 'This private viewing link was not found.';
    case 'unavailable':
      return nl ? 'Bekijken is tijdelijk niet mogelijk.' : 'Private viewing is temporarily unavailable.';
    case 'incomplete':
      return nl ? 'Deze kijklink ontbreekt of is onvolledig.' : 'This private viewing link is missing or incomplete.';
    default:
      return nl ? 'Deze kijklink is niet beschikbaar.' : 'This private viewing link is unavailable.';
  }
}
