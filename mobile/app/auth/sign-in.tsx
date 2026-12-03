import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/lib/session';
import { Button, Field, success } from '../../src/ui/kit';
import { AuthScaffold, FormError, SwitchLink } from '../../src/ui/AuthScaffold';
import { color, type } from '../../src/theme';

export default function SignIn() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    if (!email.includes('@') || !password) {
      setError('Enter your email and password.');
      return;
    }
    setBusy(true);
    setError(null);
    const err = await signIn(email, password);
    setBusy(false);
    if (err) setError(err);
    else success(); // The root layout moves the member on once the session lands.
  };

  return (
    <AuthScaffold
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      footer={<SwitchLink prompt="New to WeFit?" action="Create an account" onPress={() => router.replace('/auth/sign-up')} />}
    >
      <Field
        label="Email"
        icon="mail-outline"
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        placeholder="you@example.com"
      />
      <Field
        ref={passwordRef}
        label="Password"
        icon="lock-closed-outline"
        secure
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        placeholder="Your password"
      />
      <Pressable accessibilityRole="button" onPress={() => router.push('/auth/forgot')} style={{ alignSelf: 'flex-end' }} hitSlop={8}>
        <Text style={[type.small, { color: color.brand, fontWeight: '700' }]}>Forgot password?</Text>
      </Pressable>
      <FormError message={error} />
      <Button label="Sign in" onPress={submit} loading={busy} />
    </AuthScaffold>
  );
}
