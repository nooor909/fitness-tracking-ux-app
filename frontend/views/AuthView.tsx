import { Text } from './AppText';
import { useState } from 'react';
import {  } from 'react-native';
import { emailRedirect, googleEnabled, passwordIssue, recoveryClient, supabase, type EmailLink } from '../auth/supabase';
import { Action, EntryLayout, Field, Notice, s, WelcomeArt } from './EntryLayout';

type Page = 'welcome' | 'signup' | 'login' | 'sent' | 'forgot' | 'resetSent' | 'confirm' | 'reset';
const titles: Record<Page, string> = {
  welcome: 'Welcome', signup: 'Create account', login: 'Sign in', sent: 'Check your inbox',
  forgot: 'Forgot password?', resetSent: 'Check your inbox', confirm: 'Confirm your email', reset: 'Set a new password',
};

export function AuthView({ link, onLinkDone, initialLogin = false }: {
  link: EmailLink | null; onLinkDone: (returnToLogin?: boolean) => void; initialLogin?: boolean;
}) {
  const [page, setPage] = useState<Page>(link ? (link.type === 'recovery' ? 'reset' : 'confirm') : initialLogin ? 'login' : 'welcome');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [lastName, setLastName] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [recovery] = useState(() => link?.type === 'recovery' && supabase ? recoveryClient() : null);
  const [verifiedRecovery, setVerifiedRecovery] = useState(false);
  const newPassword = page === 'signup' || page === 'reset';
  const issue = newPassword ? passwordIssue(password) : '';

  function go(next: Page) {
    setPassword(''); setConfirmation(''); setCode(''); setMessage(''); setPage(next);
  }

  async function submit(google = false, resend = false) {
    if (busy) return;
    setMessage('');
    const address = email.trim();
    if (!google && ['signup', 'login', 'forgot'].includes(page)) {
      if (page === 'signup' && (!name.trim() || !lastName.trim())) return setMessage('Enter your first and last name.');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return setMessage('Enter your email address.');
      if (page === 'login' && !password) return setMessage('Enter your password.');
    }
    if (!google && issue) return setMessage(issue);
    if (!google && page === 'signup' && confirmation !== password) return setMessage('Your passwords must match.');
    if (!supabase) return setMessage('Peak Fit Track account services are currently unavailable.');
    setBusy(true);
    try {
      if (google) {
        const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: emailRedirect } });
        if (error) throw error;
      } else if (page === 'signup') {
        const { error } = await supabase.auth.signUp({ email: address, password,
          options: { data: { first_name: name.trim(), last_name: lastName.trim(), full_name: name.trim() + ' ' + lastName.trim() }, emailRedirectTo: emailRedirect } });
        if (error) throw error;
        go('sent');
      } else if (page === 'sent' && !resend) {
        if (!/^\d{6,10}$/.test(code.trim())) return setMessage('Enter the verification code from your email.');
        const { error } = await supabase.auth.verifyOtp({ email: address, token: code.trim(), type: 'signup' });
        if (error) throw error;
      } else if (page === 'sent') {
        const { error } = await supabase.auth.resend({ type: 'signup', email: address, options: { emailRedirectTo: emailRedirect } });
        if (error) throw error;
        setMessage('Confirmation email requested. Check your inbox.');
      } else if (page === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: address, password });
        if (error?.code === 'email_not_confirmed') { go('sent'); return; }
        if (error) throw error;
      } else if (page === 'forgot' || page === 'resetSent') {
        const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo: emailRedirect });
        if (error) throw error;
        go('resetSent');
        if (page === 'resetSent') setMessage('A new reset email has been requested.');
      } else if (page === 'confirm' && link) {
        const { error } = await supabase.auth.verifyOtp({ token_hash: link.token, type: 'email' });
        if (error) throw error;
        onLinkDone();
      } else if (page === 'reset' && recovery && link) {
        if (!verifiedRecovery) {
          const { error } = await recovery.auth.verifyOtp({ token_hash: link.token, type: 'recovery' });
          if (error) throw error;
          setVerifiedRecovery(true);
        }
        const { error } = await recovery.auth.updateUser({ password });
        if (error) throw error;
        await recovery.auth.signOut({ scope: 'global' });
        await supabase.auth.signOut({ scope: 'local' });
        onLinkDone(true);
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to connect. Please try again.');
    } finally { setBusy(false); }
  }

  const signIn = () => link ? onLinkDone(true) : go('login');
  return <EntryLayout title={titles[page]}>
    {page === 'welcome' ? <>
      <WelcomeArt />
      <Action title="Sign in" onPress={() => go('login')} />
      <Action title="Create account" secondary onPress={() => go('signup')} />
    </> : <>
      {page === 'signup' && <Field label="First name" autoComplete="given-name" placeholder="First name" maxLength={39} value={name} onChangeText={setName} />}
      {page === 'signup' && <Field label="Last name" autoComplete="family-name" placeholder="Last name" maxLength={40} value={lastName} onChangeText={setLastName} />}
      {['signup', 'login', 'forgot'].includes(page) && <Field label="Email address" placeholder="you@example.com" autoCapitalize="none"
        autoCorrect={false} autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />}
      {(newPassword || page === 'login') && <Field label={page === 'reset' ? 'New password' : 'Password'} placeholder="Enter your password"
        autoComplete={newPassword ? 'new-password' : 'current-password'} secureTextEntry autoCapitalize="none" autoCorrect={false}
        value={password} onChangeText={setPassword} onSubmitEditing={() => submit()} />}
      {page === 'signup' && <Field label="Confirm password" secureTextEntry autoComplete="new-password" value={confirmation} onChangeText={setConfirmation} />}
      {newPassword && <Text style={s.body} accessibilityLiveRegion="polite">{issue || 'Password meets the requirements.'}</Text>}
      {page === 'sent' && <Text style={s.body}>Enter the single-use code sent to {email.trim()} to confirm your account.</Text>}
      {page === 'sent' && <Field label="Verification code" autoComplete="one-time-code" keyboardType="number-pad" value={code} onChangeText={setCode} />}
      {page === 'forgot' && <Text style={s.body}>Enter the email you use to sign in. We’ll send you a password reset link.</Text>}
      {page === 'resetSent' && <Text style={s.body}>If an account uses {email.trim()}, a reset link will arrive in its inbox.</Text>}
      {page === 'confirm' && <Text style={s.body}>Confirm this email address to continue to your account.</Text>}
      <Notice>{message}</Notice>
      <Action disabled={busy} title={busy ? 'Please wait…' : ({
        signup: 'Create account', login: 'Sign in', sent: 'Verify code', forgot: 'Send reset link',
        resetSent: 'Resend reset link', confirm: 'Confirm and continue', reset: 'Save new password',
      })[page]} onPress={() => submit()} />
      {page === 'sent' && <Action title="Resend code" secondary disabled={busy} onPress={() => submit(false, true)} />}
      {googleEnabled && (page === 'signup' || page === 'login') &&
        <Action disabled={busy} title="Continue with Google" secondary onPress={() => submit(true)} />}
      {page === 'login' && <Action title="Forgot password?" secondary disabled={busy} onPress={() => go('forgot')} />}
      <Action title={page === 'login' || page === 'signup' ? 'Back to welcome' : 'Back to sign in'} secondary disabled={busy}
        onPress={page === 'login' || page === 'signup' ? () => go('welcome') : signIn} />
    </>}
  </EntryLayout>;
}
