import { type ComponentRef, useRef, useState } from 'react';
import { KeyboardAvoidingView, StyleSheet, Text, TextInput, View } from 'react-native';

import { Button } from '@/components/Button';
import { ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { radius, space, type } from '@/theme/tokens';
import { usePalette } from '@/theme/useTheme';

export default function Login() {
  const { login } = useAuth();
  const p = usePalette();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (!email || !password || busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(email.trim(), password);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't reach the calendar. Is the server up?");
      setBusy(false);
    }
  }

  const input = [styles.input, { color: p.ink, borderColor: p.line, backgroundColor: p.bg }];
  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.page, { backgroundColor: p.bg }]}>
      <View style={[styles.card, { backgroundColor: p.surface, borderColor: p.line }]}>
        <Text style={[styles.wordmark, { color: p.ink }]}>cal</Text>
        <Text style={[styles.tagline, { color: p.inkMuted }]}>Acacia, Katie, and Charlie</Text>

        <Text style={[styles.label, { color: p.inkMuted }]}>Email</Text>
        <TextInput
          style={input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
          inputMode="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          accessibilityLabel="Email"
        />
        <Text style={[styles.label, { color: p.inkMuted }]}>Password</Text>
        <TextInput
          ref={passwordRef}
          style={input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={submit}
          accessibilityLabel="Password"
        />
        {error && (
          <Text accessibilityRole="alert" style={[styles.error, { color: p.danger }]}>
            {error}
          </Text>
        )}
        <Button label={busy ? 'Logging in…' : 'Log in'} onPress={submit} disabled={busy || !email || !password} style={{ marginTop: space(4) }} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space(4) },
  card: { width: '100%', maxWidth: 360, padding: space(6), borderRadius: radius.lg, borderWidth: 1 },
  wordmark: { fontSize: type.display, fontWeight: '700', letterSpacing: -0.5 },
  tagline: { fontSize: type.body, marginBottom: space(5) },
  label: { fontSize: type.small, marginTop: space(3), marginBottom: space(1) },
  input: { minHeight: 44, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space(3), fontSize: type.body },
  error: { marginTop: space(3), fontSize: type.body },
});
