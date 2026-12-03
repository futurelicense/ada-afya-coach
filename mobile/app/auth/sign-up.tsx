import { type ComponentRef, useRef, useState } from 'react';
import { Linking, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '../../src/lib/session';
import { WEB_URL } from '../../src/lib/supabase';
import { Button, Empty, Field, success } from '../../src/ui/kit';
import { AuthScaffold, FormError, SwitchLink } from '../../src/ui/AuthScaffold';
import { color, type } from '../../src/theme';

export default function SignUp() {
  const { signUp } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    if (!name.trim()) return setError('Tell us your first name.');
    if (!email.includes('@')) return setError('Enter a valid email address.');
    if (password.length < 8) return setError('Use at least 8 characters for your password.');
    setBusy(true);
    setError(null);
    const result = await signUp(name, email, password);
    setBusy(false);
    if (result.error) return setError(result.error);
    success();
    if (result.needsConfirmation) setSentTo(email.trim());
  };

  if (sentTo) {
    return (
      <AuthScaffold title="Check your inbox" subtitle={`We sent a confirmation link to ${sentTo}.`}>
        <Empty
          icon="mail-unread-outline"
          title="Confirm your email"
          body="Tap the link in the email, then come back here and sign in."
        >
          <Button label="I’ve confirmed — sign in" onPress={() => router.replace('/auth/sign-in')} />
        </Empty>
      </AuthScaffold>
    );
  }

  return (
    <AuthScaffold
      title="Create your account"
      subtitle="Free to start. Takes less than a minute."
      footer={<SwitchLink prompt="Already have an account?" action="Sign in" onPress={() => router.replace('/auth/sign-in')} />}
    >
      <Field
        label="First name"
        icon="person-outline"
        value={name}
        onChangeText={setName}
        autoComplete="given-name"
        textContentType="givenName"
        returnKeyType="next"
        onSubmitEditing={() => emailRef.current?.focus()}
        placeholder="Ada"
      />
      <Field
        ref={emailRef}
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
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
        placeholder="At least 8 characters"
      />
      <FormError message={error} />
      <Button label="Create account" onPress={submit} loading={busy} />
      <View>
        <Text style={[type.small, { color: color.inkMute, textAlign: 'center' }]}>
          By continuing you agree to our{' '}
          <Text style={{ color: color.brand }} onPress={() => void Linking.openURL(`${WEB_URL}/terms`)}>Terms</Text> and{' '}
          <Text style={{ color: color.brand }} onPress={() => void Linking.openURL(`${WEB_URL}/privacy`)}>Privacy Policy</Text>.
        </Text>
      </View>
    </AuthScaffold>
  );
}
