import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

interface AuthGateProps {
  children: ReactNode;
}

type SignInMethod = 'password' | 'magic-link';

function SignInModal({ authError }: { authError: string | null }) {
  const [method, setMethod] = useState<SignInMethod>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(authError);
  const [message, setMessage] = useState<string | null>(null);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError(null);
    setMessage(null);

    try {
      if (method === 'magic-link') {
        const { error: magicLinkError } = await supabase.auth.signInWithOtp({
          email: email.trim(),
          options: { emailRedirectTo: window.location.origin },
        });
        if (magicLinkError) throw magicLinkError;
        setMessage('Check your email for a secure sign-in link.');
      } else {
        const { error: passwordError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (passwordError) throw passwordError;
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Unable to sign in right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-gate" role="dialog" aria-modal="true" aria-labelledby="studio-sign-in-title">
      <div className="auth-card">
        <span className="studio-overline">SomaFlix Studio</span>
        <h1 id="studio-sign-in-title">Sign in to your workspace</h1>
        <p>Keep your manuscript drafts, chapter order and review notes synced securely.</p>
        <form onSubmit={submit}>
          <label>
            Email address
            <input autoComplete="email" onChange={(event) => setEmail(event.currentTarget.value)} required type="email" value={email} />
          </label>
          {method === 'password' && (
            <label>
              Password
              <input autoComplete="current-password" minLength={6} onChange={(event) => setPassword(event.currentTarget.value)} required type="password" value={password} />
            </label>
          )}
          {error && <p className="auth-error" role="alert">{error}</p>}
          {message && <p className="auth-message" role="status">{message}</p>}
          <button className="auth-submit" disabled={busy} type="submit">{busy ? 'Checking…' : method === 'magic-link' ? 'Email me a sign-in link' : 'Sign in'}</button>
        </form>
        <button className="auth-method-toggle" onClick={() => { setMethod(method === 'password' ? 'magic-link' : 'password'); setError(null); setMessage(null); }} type="button">
          {method === 'password' ? 'Use a magic link instead' : 'Use a password instead'}
        </button>
      </div>
    </div>
  );
}

export function AuthGate({ children }: AuthGateProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      setSession(data.session);
      setAuthError(error?.message ?? null);
      setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      setAuthError(null);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  if (!supabase) return <>{children}</>;
  if (loading) return <div className="auth-loading">Checking Studio session…</div>;
  if (!session) return <SignInModal authError={authError} />;
  return <>{children}</>;
}
