import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { AcadPulseLogo } from '../components/Logo';

const DEMO_ACCOUNTS = [
  {
    role: 'Administrator',
    email: 'admin@edutrack.edu',
    pass: 'EduTrack#Admin26',
    scope: 'Institution-wide telemetry, faculty assignments, academic structure & audit logs',
  },
  {
    role: 'Faculty Member',
    email: 'faculty@edutrack.edu',
    pass: 'EduTrack#Faculty26',
    scope: 'Assigned CSE classes, live attendance capture, marks & CSV evaluation upload',
  },
  {
    role: 'Student',
    email: 'student@edutrack.edu',
    pass: 'EduTrack#Student26',
    scope: 'Personal attendance, target score what-if calculator, grades & calendar',
  },
];

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@edutrack.edu');
  const [password, setPassword] = useState('EduTrack#Admin26');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const signInWithPreset = async (presetEmail: string, presetPass: string) => {
    setEmail(presetEmail);
    setPassword(presetPass);
    setError('');
    setSubmitting(true);
    try {
      await login(presetEmail, presetPass);
    } catch (err) {
      setError((err as Error).message || 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0F1115] text-[#F3F4F6] flex flex-col justify-center items-center p-4 sm:p-8">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Brand Telemetry Card */}
        <div className="lg:col-span-6 acad-card p-7 sm:p-10 flex flex-col justify-between">
          <div>
            <AcadPulseLogo showTagline />
            <div className="mt-10">
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#10B981]/10 border border-[#10B981]/30 text-[11px] font-mono-num text-[#34D399]">
                INSTITUTIONAL ANALYTICS PLATFORM
              </div>
              <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight mt-4 text-[#F3F4F6]">
                Real-time attendance pulse &amp; cohort performance.
              </h1>
              <p className="mt-3 text-sm text-[#9CA3AF] leading-relaxed">
                AcadPulse brings together live session attendance tracking, what-if target score forecasting,
                subject-level diagnostics, and role-isolated reporting in a high-contrast workspace.
              </p>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-[#262B36] grid grid-cols-2 gap-4 text-xs">
            <div className="acad-card-subtle p-3.5">
              <div className="text-[#9CA3AF] text-[11px]">Active Cohort</div>
              <div className="mt-1 text-[#F3F4F6] font-mono-num font-semibold">120 Students · 18 Subjects</div>
            </div>
            <div className="acad-card-subtle p-3.5">
              <div className="text-[#9CA3AF] text-[11px]">Security &amp; RBAC</div>
              <div className="mt-1 text-[#10B981] font-mono-num font-semibold">Scrypt + Signed Cookies</div>
            </div>
          </div>
        </div>

        {/* Right Sign-In Form */}
        <div className="lg:col-span-6 acad-card p-7 sm:p-10 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F3F4F6]">Sign in to AcadPulse</h2>
            <p className="text-xs text-[#9CA3AF] mt-1">
              Authenticate with your institutional email and password.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-4 px-3.5 py-2.5 text-xs bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-[#FB7185] rounded-[8px]"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="login-email" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Institutional Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-medium text-[#9CA3AF] mb-1.5">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#0F1115] border border-[#262B36] text-[#F3F4F6] rounded-[8px] focus:border-[#10B981] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 bg-[#10B981] hover:bg-[#059669] disabled:opacity-60 text-[#0F1115] text-sm font-semibold rounded-[8px] transition-colors"
              >
                {submitting ? 'Authenticating...' : 'Sign In'}
              </button>
            </form>
          </div>

          <div className="mt-6 pt-5 border-t border-[#262B36]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF] mb-2.5">
              Quick Role Evaluation Accounts
            </div>
            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => signInWithPreset(acc.email, acc.pass)}
                  className="w-full text-left p-2.5 bg-[#0F1115] hover:bg-[#1D212A] border border-[#262B36] rounded-[8px] transition-colors"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#F3F4F6]">{acc.role}</span>
                    <span className="font-mono-num text-[#10B981]">{acc.email}</span>
                  </div>
                  <div className="text-[11px] text-[#9CA3AF] mt-0.5">{acc.scope}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
