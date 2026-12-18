/**
 * The household, read off the calendars: exactly two users, forever. Your wife
 * is the owner of the one owned calendar that isn't yours; Charlie's calendar
 * is the one with no owner.
 */
import type { Calendar } from './types';

export type Person = { id: number; name: string };

export function wifeOf(calendars: Calendar[] | undefined, myId: number | null): Person | null {
  const c = calendars?.find((c) => c.owner_user_id !== null && c.owner_user_id !== myId);
  return c && c.owner_user_id !== null ? { id: c.owner_user_id, name: c.name } : null;
}

/** Words for a screen reader about who's taking Charlie, from your treatment of one of her events. */
export function takersCue(treatment: string): string | null {
  if (treatment === 'undecided') return 'nobody’s taking her yet';
  if (treatment === 'fyi') return 'your wife is taking her';
  if (treatment === 'full') return 'you’re taking her';
  return null;
}

/** "You're taking her", "Katie is taking her", "Both of you", "Nobody yet". */
export function takingCharlie(takers: number[], myId: number | null, wife: Person | null): string {
  const me = myId !== null && takers.includes(myId);
  const her = wife !== null && takers.includes(wife.id);
  if (me && her) return 'Both of you are taking her.';
  if (me) return 'You’re taking her.';
  if (her) return `${wife.name} is taking her.`;
  return 'Nobody’s taking her yet.';
}
