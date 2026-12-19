import { Platform, Text, View } from 'react-native';

/**
 * A thin strip on the dev site (svc:cal-dev) so it can't be mistaken for the real calendar.
 * Dev holds made-up events only (DECISIONS.md, 2026-12-18). Production and local checks don't show it.
 */
const IS_DEV_SITE = Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hostname.startsWith('cal-dev.');

export function DevStrip() {
  if (!IS_DEV_SITE) return null;
  return (
    <View style={{ backgroundColor: '#C9A24D', paddingVertical: 2, alignItems: 'center' }}>
      <Text style={{ color: '#231A0E', fontSize: 12, fontWeight: '600' }}>Dev: made-up data</Text>
    </View>
  );
}
