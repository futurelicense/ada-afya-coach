import { useState } from 'react';
import { router } from 'expo-router';
import { useAuth } from '../../src/lib/session';
import { Button, Empty, Field } from '../../src/ui/kit';
import { AuthScaffold, FormError } from '../../src/ui/AuthScaffold';

export default function Forgot() {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!email.includes('@')) return setError('Enter the email you signed up with.');
    setBusy(true);
    setError(null);
    const err = await resetPassword(email);
    setBusy(false);
    if (err) setError(err);
    else setSent(true);
  };

  return (
    <AuthScaffold title="Reset password" subtitle="We’ll email you a link to choose a new one.">
      {sent ? (
        <Empty icon="mail-open-outline" title="Link sent" body={`If ${email.trim()} has an account, a reset link is on its way.`}>
          <Button label="Back to sign in" onPress={() => router.replace('/auth/sign-in')} />
        </Empty>
      ) : (
        <>
          <Field
            label="Email"
            icon="mail-outline"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            returnKeyType="send"
            onSubmitEditing={submit}
            placeholder="you@example.com"
          />
          <FormError message={error} />
          <Button label="Send reset link" onPress={submit} loading={busy} />
        </>
      )}
    </AuthScaffold>
  );
}
