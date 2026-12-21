import { useState } from 'react';
import { LockKeyhole, Mail, UserRound } from 'lucide-react';
import Button from '../components/common/Button.jsx';
import { Field } from '../components/common/Field.jsx';
import { api, setAuthToken } from '../services/api.js';

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState('register');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const payload =
        mode === 'register'
          ? await api.register({ name: name.trim(), email: email.trim(), password })
          : await api.login({ email: email.trim(), password });
      setAuthToken(payload.token);
      onAuthSuccess(payload.user, mode === 'register');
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
          <Field
            label="Email"
            type="email"
            icon={Mail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
          <Field
            label="Password"
            type="password"
            icon={LockKeyhole}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
            required
          />
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[11px] font-medium text-rose-700">
              {error}
            </div>
          )}
          <Button type="submit" className="w-full" disabled={loading}>
            {loading ? 'Please wait…' : mode === 'register' ? 'Create account & setup profile' : 'Log in to workspace'}
          </Button>
        </form>

        <div className="mt-5 rounded-xl bg-slate-50 px-3.5 py-3 text-[10px] leading-5 text-slate-500">
          <strong>Flow:</strong> 1) Create account / Log in → 2) Fill your Master Profile form → 3) Paste or capture a JD from LinkedIn, Naukri, or Indeed to create your tailored resume.
        </div>
      </div>
    </div>
  );
}
