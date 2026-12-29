import { useEffect, useState } from 'react';
import { CheckCircle2, KeyRound, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field } from '../components/common/Field.jsx';
import { api, setAuthToken } from '../services/api.js';

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('register'); // 'register' | 'login' | 'forgot' | 'reset' | 'verify'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tokenInput, setTokenInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    api.gmail.config().then((r) => setGoogleConfigured(Boolean(r?.configured))).catch(() => {});
  }, []);

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await api.gmail.loginUrl();
      if (res?.authUrl) {
        window.location.href = res.authUrl;
      }
    } catch (err) {
      setError(err.message || 'Google OAuth is not configured on the backend yet.');
      setLoading(false);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        const res = await api.forgotPassword(email.trim());
        setInfo(res.detail || 'Reset code requested.');
        setMode('reset');
        return;
      }
      if (mode === 'reset') {
        const res = await api.resetPassword(tokenInput.trim(), password);
        setInfo(res.detail || 'Password updated. Please log in.');
        setPassword('');
        setTokenInput('');
        setMode('login');
        return;
      }
      if (mode === 'verify') {
        await api.verifyEmail(tokenInput.trim());
        setInfo('Email verified! You can log in now.');
        setTokenInput('');
        setMode('login');
        return;
      }

      const payload =
        mode === 'register'
          ? await api.register({ name: name.trim(), email: email.trim(), password })
          : mode === 'admin'
            ? await api.admin.login(email.trim(), password)
            : await api.login({ email: email.trim(), password });
      setAuthToken(payload.token);
      onAuthSuccess(payload.user, mode === 'register', mode === 'admin');
    } catch (err) {
      setError(err.message || 'Could not sign in. Make sure the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-4 py-10 text-ink">
      <div className="w-full max-w-md rounded-2xl border border-slate-200/90 bg-white p-7 shadow-soft">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#315844] text-white">
            <span className="text-[17px] font-bold leading-none">a</span>
          </span>
          <div>
            <span className="text-[18px] font-extrabold tracking-[-.07em] text-slate-900">
              align<span className="text-violet-500">cv</span>
            </span>
            <p className="text-[10px] text-slate-400">Create your account, fill your profile, tailor resumes to any JD</p>
          </div>
        </div>

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setInfo('');
            }}
            className={`rounded-lg py-2 text-[11px] font-semibold transition ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Create account
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setInfo('');
            }}
            className={`rounded-lg py-2 text-[11px] font-semibold transition ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
            }`}
          >
            Log in
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {mode === 'register' && (
            <Field
              label="Full name"
              icon={UserRound}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Riya Sharma"
              required
            />
          )}

          {(mode === 'register' || mode === 'login' || mode === 'admin' || mode === 'forgot') && (
            <Field
              label="Email"
              type="email"
              icon={Mail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          )}

          {(mode === 'reset' || mode === 'verify') && (
            <Field
              label={mode === 'reset' ? 'Password reset code' : 'Email verification code'}
              icon={KeyRound}
              value={tokenInput}
              onChange={(e) => setTokenInput(e.target.value)}
              placeholder="Paste the verification/reset code"
              required
            />
          )}

          {(mode === 'register' || mode === 'login' || mode === 'admin' || mode === 'reset') && (
            <Field
              label={mode === 'reset' ? 'New password' : 'Password'}
              type="password"
              icon={LockKeyhole}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'login' ? 'Enter your password' : 'At least 6 characters'}
              required
            />
          )}

          {info && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[11px] font-medium text-emerald-800">
              <CheckCircle2 size={14} className="mt-0.5 shrink-0" />
              <span>{info}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] font-medium text-rose-700">
              {error}
            </div>
          )}

          <Button type="submit" className="w-full" disabled={loading}>
            {loading
              ? 'Please wait…'
              : mode === 'register'
                ? 'Create account & setup profile'
                : mode === 'login'
                  ? 'Log in to workspace'
                  : mode === 'admin'
                    ? 'Sign in to Admin Portal'
                    : mode === 'forgot'
                    ? 'Send reset code'
                    : mode === 'reset'
                      ? 'Reset password'
                      : 'Verify email'}
          </Button>
          {googleConfigured && (mode === 'register' || mode === 'login') && (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-[12px] font-semibold text-slate-700 transition hover:bg-slate-50"
            >
              <Mail size={14} className="text-rose-600" />
              Continue with Google (Login &amp; Connect Gmail)
            </button>
          )}
        </form>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-violet-700">
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'forgot' || mode === 'reset' ? 'login' : 'forgot');
              setError('');
              setInfo('');
            }}
            className="hover:underline"
          >
            {mode === 'forgot' || mode === 'reset' ? '← Back to login' : 'Forgot password?'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'verify' ? 'login' : 'verify');
              setError('');
              setInfo('');
            }}
            className="hover:underline"
          >
            {mode === 'verify' ? '← Back to login' : 'Have a verification code?'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'admin' ? 'login' : 'admin');
              setError('');
              setInfo('');
            }}
            className="hover:underline"
          >
            {mode === 'admin' ? 'User login' : 'Admin portal'}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-xl bg-slate-50 px-3.5 py-3 text-[10px] leading-5 text-slate-500">
          <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
          <span>
            <strong>Flow:</strong> 1) Create account / Log in → 2) Fill your Master Profile form → 3) Discover jobs or open LinkedIn, Naukri, and Indeed via extension → 4) Review &amp; approve outreach in Outreach Hub.
          </span>
        </div>
      </div>
    </div>
  );
}
