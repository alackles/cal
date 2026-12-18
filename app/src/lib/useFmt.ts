/** Date and time labels in the signed-in user's own clock (12h or 24h). */
import { useMemo } from 'react';

import { useAuth } from './auth';
import { clockFmt, fmt } from './dates';

export function useFmt() {
  const auth = useAuth();
  const clock = auth.status === 'signedIn' ? auth.me.clock : '12h';
  return useMemo(() => ({ ...fmt, ...clockFmt(clock) }), [clock]);
}
