import { StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/Button';
import { useAuth } from '@/lib/auth';
import { space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

/** Placeholder until the week view (Step 6). */
export default function Home() {
  const auth = useAuth();
  const p = usePalette();
  const name = auth.status === 'signedIn' ? auth.me.name : '';
  return (
    <View style={[styles.page, { backgroundColor: p.bg }]}>
      <Text style={[styles.hello, { color: p.ink }]}>Hello, {name}.</Text>
      <Button label="Log out" kind="quiet" onPress={auth.logout} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space(4) },
  hello: { fontSize: type.heading, fontWeight: '600' },
});
