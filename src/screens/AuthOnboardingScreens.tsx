import React, { useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Check,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Play,
  Rocket,
  Sparkles,
  Sun,
  User,
  Cloud,
} from 'lucide-react';
import { MimiCharacter } from '../components/MimiCharacter';
import { formatNextAlarmDateTime, getNextAlarmOccurrence } from '../services/alarmEngine';
import { useMimo } from '../state/MimoContext';
import type { PersonalityType, VoiceStyle } from '../types/mimo';

export const SplashScreen: React.FC = () => {
  const { splashProgress, splashMessage } = useMimo();
  return (
    <div
      className="mimo-scroll no-nav"
      style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', gap: 18 }}
    >
      <div style={{ flex: 1 }} />
      <MimiCharacter expression="excited" size={184} />
      <h1 className="mimo-title-violet" style={{ fontSize: 34, letterSpacing: '0.03em' }}>
        MIMO
      </h1>
      <p className="mimo-subtitle" style={{ fontSize: 16 }}>
        Your gentle wake-up buddy
      </p>
      <div style={{ flex: 1 }} />
      <div style={{ width: '52%', display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 24 }}>
        <div className="mimo-progress-bar">
          <div className="mimo-progress-fill" style={{ width: `${splashProgress}%`, transition: 'width 0.25s ease' }} />
        </div>
        <span style={{ fontSize: 13, color: 'var(--mimo-muted)' }}>{splashMessage}</span>
      </div>
    </div>
  );
};

export const WelcomeScreen: React.FC = () => {
  const { navigate, speakAsMimi } = useMimo();
  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', justifyContent: 'space-between', paddingTop: 48 }}>
      <div
        className="mimo-speech-bubble"
        style={{ maxWidth: 310, cursor: 'pointer' }}
        onClick={() => void speakAsMimi("Hi! I'm Mimi. Let's make mornings better!", 'happy')}
      >
        "Hi! I'm Mimi. Let's make mornings better!"
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
        <MimiCharacter expression="happy" size={200} />
        <div style={{ textAlign: 'center', maxWidth: 290 }}>
          <h1 className="mimo-title-violet" style={{ fontSize: 30, lineHeight: 1.15 }}>
            Meet your new morning buddy!
          </h1>
          <p className="mimo-subtitle" style={{ marginTop: 10, fontSize: 15 }}>
            A little voice, a happier start to your day.
          </p>
        </div>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14, paddingBottom: 14 }}>
        <button type="button" className="mimo-btn-primary" onClick={() => navigate('signup')}>
          Get Started
        </button>
        <button
          type="button"
          onClick={() => navigate('login')}
          style={{
            border: 'none',
            background: 'transparent',
            color: 'var(--mimo-text)',
            fontSize: 15,
            fontWeight: 500,
            cursor: 'pointer',
            padding: 8,
          }}
        >
          I already have an account
        </button>
      </div>
    </div>
  );
};

export const LoginScreen: React.FC = () => {
  const { navigate, loginWithEmail, loginWithGoogle, setRecoveryEmail } = useMimo();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await loginWithEmail(email, password);
    if (res.error) setError(res.error);
    setBusy(false);
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    const res = await loginWithGoogle();
    if (res.error) setError(res.error);
  };

  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', gap: 16 }}>
      <div className="mimo-pill-badge">
        <span className="mimo-dot" />
        MIMO
      </div>
      <MimiCharacter expression={error ? 'concerned' : 'happy'} size={110} />
      <div style={{ textAlign: 'center' }}>
        <h1 className="mimo-title-violet" style={{ fontSize: 28 }}>
          Welcome Back!
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 4 }}>
          Your morning buddy is waiting for you.
        </p>
      </div>

      <form className="mimo-card" onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Username or Email
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <User size={18} color="var(--mimo-muted)" />
            <input
              type="text"
              placeholder="Enter username or email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </label>

        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Password
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <Lock size={18} color="var(--mimo-muted)" />
            <input
              type={showPw ? 'text' : 'password'}
              placeholder="Enter your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--mimo-muted)', padding: 0 }}
              aria-label="Toggle password visibility"
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>

        <div style={{ textAlign: 'right', marginTop: -4 }}>
          <button
            type="button"
            onClick={() => {
              if (email.trim()) setRecoveryEmail(email.trim());
              navigate('forgot_password');
            }}
            style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            Forgot Password?
          </button>
        </div>

        {error && (
          <div style={{ color: '#c91d1d', fontSize: 13, textAlign: 'center', fontWeight: 500 }}>{error}</div>
        )}

        <button type="submit" className="mimo-btn-primary" disabled={busy}>
          {busy ? 'Logging in...' : 'Log In'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--mimo-muted)', fontSize: 12 }}>
          <div style={{ flex: 1, height: 1, background: '#ebe7f8' }} />
          OR
          <div style={{ flex: 1, height: 1, background: '#ebe7f8' }} />
        </div>

        <button type="button" className="mimo-btn-secondary" onClick={() => void handleGoogleSignIn()}>
          <span style={{ fontWeight: 800, color: '#4285F4' }}>G</span> Continue with Google
        </button>
      </form>

      <div style={{ marginTop: 'auto', fontSize: 14, color: 'var(--mimo-muted)' }}>
        Don't have an account?{' '}
        <button
          type="button"
          onClick={() => navigate('signup')}
          style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}
        >
          Sign Up
        </button>
      </div>
    </div>
  );
};

export const SignUpScreen: React.FC = () => {
  const { navigate, signupWithEmail, loginWithGoogle } = useMimo();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const res = await signupWithEmail(name, email, password);
    if (res.error) setError(res.error);
    setBusy(false);
  };

  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', gap: 14 }}>
      <div className="mimo-pill-badge">
        <span className="mimo-dot" />
        MIMO
      </div>
      <MimiCharacter expression={error ? 'concerned' : 'happy'} size={102} />
      <div style={{ textAlign: 'center' }}>
        <h1 className="mimo-title-violet" style={{ fontSize: 28 }}>
          Create Your Account
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 4 }}>
          Let's make your mornings better together.
        </p>
      </div>

      <form className="mimo-card" onSubmit={handleSubmit} style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Name
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <User size={18} color="var(--mimo-muted)" />
            <input type="text" placeholder="Enter your name" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
        </label>

        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Email Address
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <Mail size={18} color="var(--mimo-muted)" />
            <input type="email" placeholder="Enter your email address" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </label>

        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Password
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <Lock size={18} color="var(--mimo-muted)" />
            <input
              type={showPw ? 'text' : 'password'}
              placeholder="Create a password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--mimo-muted)', padding: 0 }}
              aria-label="Toggle password visibility"
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>

        {error && <div style={{ color: '#c91d1d', fontSize: 13, textAlign: 'center' }}>{error}</div>}

        <button type="submit" className="mimo-btn-primary" disabled={busy}>
          {busy ? 'Creating Account...' : 'Create Account'}
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--mimo-muted)', fontSize: 12 }}>
          <div style={{ flex: 1, height: 1, background: '#ebe7f8' }} />
          OR
          <div style={{ flex: 1, height: 1, background: '#ebe7f8' }} />
        </div>

        <button
          type="button"
          className="mimo-btn-secondary"
          onClick={async () => {
            setError(null);
            const res = await loginWithGoogle();
            if (res.error) setError(res.error);
          }}
        >
          <span style={{ fontWeight: 800, color: '#4285F4' }}>G</span> Continue with Google
        </button>
      </form>

      <div style={{ marginTop: 'auto', fontSize: 14, color: 'var(--mimo-muted)' }}>
        Already have an account?{' '}
        <button
          type="button"
          onClick={() => navigate('login')}
          style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}
        >
          Log In
        </button>
      </div>
    </div>
  );
};

export const ForgotPasswordScreen: React.FC = () => {
  const { navigate, recoveryEmail, setRecoveryEmail, sendPasswordReset } = useMimo();
  const [email, setEmail] = useState(recoveryEmail);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter your account email address.');
      return;
    }
    setBusy(true);
    setRecoveryEmail(trimmed);
    const res = await sendPasswordReset(trimmed);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    navigate('forgot_password_sent');
  };

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('login')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 22 }}>
          Forgot Password
        </h1>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 6 }}>
        <MimiCharacter expression={error ? 'concerned' : 'caring'} size={120} />
      </div>

      <div style={{ textAlign: 'center' }}>
        <p className="mimo-subtitle">
          Enter your email address and we'll send you a secure link to reset your password.
        </p>
      </div>

      <form className="mimo-card" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Email Address
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <Mail size={18} color="var(--mimo-muted)" />
            <input
              type="email"
              placeholder="Enter your email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
        </label>

        {error && <div style={{ color: '#c91d1d', fontSize: 13, textAlign: 'center' }}>{error}</div>}

        <button type="submit" className="mimo-btn-primary" disabled={busy}>
          {busy ? 'Sending reset link...' : 'Send Reset Link'}
        </button>
      </form>

      <button
        type="button"
        className="mimo-btn-secondary"
        onClick={() => navigate('login')}
      >
        Back to Log In
      </button>
    </div>
  );
};

export const ForgotPasswordSentScreen: React.FC = () => {
  const { navigate, recoveryEmail, sendPasswordReset } = useMimo();
  const [resent, setResent] = useState(false);
  const [resendError, setResendError] = useState<string | null>(null);

  const handleResend = async () => {
    setResendError(null);
    const res = await sendPasswordReset(recoveryEmail);
    if (res.error) setResendError(res.error);
    else setResent(true);
  };

  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', gap: 16 }}>
      <div style={{ width: '100%' }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('forgot_password')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
      </div>

      <MimiCharacter expression="happy" size={140} />

      <div style={{ textAlign: 'center', maxWidth: 295 }}>
        <h1 className="mimo-title-violet" style={{ fontSize: 28 }}>
          Check your email
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 8 }}>
          We sent a password reset link to <strong style={{ color: 'var(--mimo-text)' }}>{recoveryEmail || 'your inbox'}</strong>.
        </p>
      </div>

      <div className="mimo-card" style={{ width: '100%', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <a
          href="mailto:"
          className="mimo-btn-primary"
          style={{ textDecoration: 'none' }}
        >
          Open Email App
        </a>
        <button
          type="button"
          className="mimo-btn-secondary"
          onClick={() => void handleResend()}
        >
          {resent ? 'Reset link resent!' : 'Resend link'}
        </button>
        {resendError && <div style={{ color: '#c91d1d', fontSize: 12.5 }}>{resendError}</div>}
      </div>

      <button
        type="button"
        onClick={() => navigate('login')}
        style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', fontWeight: 600, cursor: 'pointer' }}
      >
        Back to Log In
      </button>
    </div>
  );
};

export const ResetPasswordScreen: React.FC = () => {
  const { state, navigate, updateAccountPassword } = useMimo();
  const [pw, setPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pw.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (pw !== confirmPw) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    const res = await updateAccountPassword(pw);
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setDone(true);
    window.setTimeout(() => {
      navigate(state.isAuthenticated ? 'home' : 'login');
    }, 900);
  };

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 16 }}>
      <h1 className="mimo-title-violet" style={{ fontSize: 26, textAlign: 'center', marginTop: 12 }}>
        Set New Password
      </h1>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <MimiCharacter expression={done ? 'excited' : error ? 'concerned' : 'happy'} size={120} />
      </div>

      <form className="mimo-card" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <label style={{ fontSize: 14, fontWeight: 600 }}>
          New Password
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <Lock size={18} color="var(--mimo-muted)" />
            <input
              type={showPw ? 'text' : 'password'}
              placeholder="Minimum 6 characters"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPw(!showPw)}
              style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: 'var(--mimo-muted)', padding: 0 }}
              aria-label="Toggle password visibility"
            >
              {showPw ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </label>

        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Confirm New Password
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <Lock size={18} color="var(--mimo-muted)" />
            <input
              type={showPw ? 'text' : 'password'}
              placeholder="Re-enter new password"
              value={confirmPw}
              onChange={(e) => setConfirmPw(e.target.value)}
            />
          </div>
        </label>

        {error && <div style={{ color: '#c91d1d', fontSize: 13, textAlign: 'center' }}>{error}</div>}
        {done && (
          <div style={{ color: '#1b8a4b', fontSize: 13.5, textAlign: 'center', fontWeight: 600 }}>
            Password updated! Taking you back...
          </div>
        )}

        <button type="submit" className="mimo-btn-primary" disabled={busy || done}>
          {busy ? 'Updating password...' : 'Update Password'}
        </button>
      </form>
    </div>
  );
};

const StepHeader: React.FC<{ step: 1 | 2 | 3; onBack: () => void }> = ({ step, onBack }) => (
  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
    <button type="button" className="mimo-back-btn" onClick={onBack} aria-label="Back">
      <ArrowLeft size={18} />
    </button>
    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {[1, 2, 3].map((i) => (
        <span
          key={i}
          style={{
            width: i === step ? 22 : 7,
            height: 7,
            borderRadius: 999,
            background: i === step ? 'var(--mimo-primary)' : '#d6cef7',
            transition: 'all 0.2s ease',
          }}
        />
      ))}
    </div>
    <div style={{ width: 42 }} />
  </div>
);

export const OnboardingLanguageScreen: React.FC = () => {
  const { updateUserPrefs, navigate } = useMimo();

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14 }}>
      <StepHeader step={1} onBack={() => navigate('welcome')} />

      <div>
        <h1 className="mimo-title-violet" style={{ fontSize: 28, lineHeight: 1.15 }}>
          App language
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 6 }}>
          The MIMO interface is available in English.
        </p>
      </div>

      <div className="mimo-card-sm" style={{ width: '100%' }}>
        <div style={{ fontSize: 12, color: 'var(--mimo-muted)' }}>APP LANGUAGE</div>
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>English (Default)</div>
        <div style={{ fontSize: 13, color: 'var(--mimo-muted)', marginTop: 4 }}>Locked to English</div>
      </div>

      <button
        type="button"
        className="mimo-btn-primary"
        onClick={() => {
          updateUserPrefs({ uiLanguage: 'en', onboardingCompleted: true });
          navigate('home');
        }}
      >
        Continue
      </button>
      <button
        type="button"
        onClick={() => navigate('onboarding_profile')}
        style={{
          border: 'none',
          background: 'transparent',
          color: 'var(--mimo-primary)',
          fontSize: 13,
          fontWeight: 600,
          cursor: 'pointer',
          padding: 4,
        }}
      >
        Customize Mimi's personality & first alarm (optional)
      </button>
      <p className="mimo-subtitle" style={{ textAlign: 'center', fontSize: 12 }}>
        Set Mimi's speaking language anytime in Settings.
      </p>
    </div>
  );
};

export const OnboardingProfileScreen: React.FC = () => {
  const { state, updateProfile, updateVoicePrefs, navigate } = useMimo();

  const personalities: Array<{ id: PersonalityType; title: string; sub: string; expr: 'happy' | 'excited' | 'caring' | 'strict' | 'idle' }> = [
    { id: 'friendly', title: 'Friendly', sub: 'Warm and caring', expr: 'happy' },
    { id: 'motivational', title: 'Motivational', sub: 'Playful and uplifting', expr: 'excited' },
    { id: 'calm', title: 'Calm', sub: 'Soft and peaceful', expr: 'caring' },
    { id: 'caring', title: 'Caring', sub: 'Gentle and supportive', expr: 'caring' },
    { id: 'strict', title: 'Strict', sub: 'Firm and disciplined', expr: 'strict' },
  ];

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14 }}>
      <StepHeader step={2} onBack={() => navigate('onboarding_language')} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <MimiCharacter expression="happy" size={76} />
        <div className="mimo-speech-bubble" style={{ flex: 1, padding: '10px 14px', fontSize: 14 }}>
          "What should I call you?"
        </div>
      </div>

      <h1 className="mimo-title-violet" style={{ fontSize: 25 }}>
        Let's get to know each other
      </h1>

      <label style={{ fontSize: 14, fontWeight: 600 }}>
        Your name
        <div className="mimo-card-sm" style={{ marginTop: 6, padding: '12px 16px' }}>
          <input
            type="text"
            value={state.profile.name}
            onChange={(e) => updateProfile({ name: e.target.value })}
            placeholder="Your name"
            style={{ border: 'none', outline: 'none', width: '100%', fontFamily: 'inherit', fontSize: 16, fontWeight: 600 }}
          />
        </div>
      </label>

      <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>Choose Mimi's personality</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {personalities.map((p) => {
          const active = state.voicePrefs.personality === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => updateVoicePrefs({ personality: p.id })}
              className="mimo-card-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                border: active ? '2px solid var(--mimo-primary)' : '2px solid transparent',
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <MimiCharacter expression={p.expr} size={48} interactiveLook={false} />
                <div>
                  <div style={{ fontWeight: 700, fontSize: 16 }}>{p.title}</div>
                  <div style={{ fontSize: 13, color: 'var(--mimo-muted)' }}>{p.sub}</div>
                </div>
              </div>
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: active ? 'var(--mimo-primary)' : 'transparent',
                  border: active ? 'none' : '2px solid #d5cef0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {active && <Check size={14} color="var(--mimo-on-primary)" />}
              </div>
            </button>
          );
        })}
      </div>

      <button type="button" className="mimo-btn-primary" style={{ marginTop: 'auto' }} onClick={() => navigate('onboarding_voice')}>
        Continue
      </button>
    </div>
  );
};

export const OnboardingVoiceScreen: React.FC = () => {
  const { state, updateVoicePrefs, speakAsMimi, mimiExpression, navigate } = useMimo();

  const styles: Array<{
    id: VoiceStyle;
    title: string;
    sample: string;
    icon: React.ReactNode;
    tone: 'soft' | 'natural' | 'energetic' | 'firm';
    energy: 'low' | 'medium' | 'high';
  }> = [
    {
      id: 'gentle',
      title: 'Gentle',
      sample: '"Good morning! Take your time. It\'s a fresh new day."',
      icon: <Sun size={18} />,
      tone: 'soft',
      energy: 'medium',
    },
    {
      id: 'cheerful',
      title: 'Cheerful',
      sample: '"Rise and shine! Let\'s make today amazing!"',
      icon: <Sparkles size={18} />,
      tone: 'natural',
      energy: 'high',
    },
    {
      id: 'motivational',
      title: 'Motivational',
      sample: '"You\'ve got this! Let\'s get moving!"',
      icon: <Rocket size={18} />,
      tone: 'energetic',
      energy: 'high',
    },
    {
      id: 'soft_calm',
      title: 'Soft Calm',
      sample: '"Good morning. Breathe in, and start peacefully."',
      icon: <Cloud size={18} />,
      tone: 'soft',
      energy: 'low',
    },
  ];

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14, alignItems: 'center' }}>
      <div style={{ width: '100%' }}>
        <StepHeader step={2} onBack={() => navigate('onboarding_profile')} />
      </div>
      <MimiCharacter expression={mimiExpression} size={108} />
      <div style={{ textAlign: 'center' }}>
        <h1 className="mimo-title-violet" style={{ fontSize: 25 }}>
          How do you like to wake up?
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 4 }}>
          Choose the morning energy that feels right.
        </p>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {styles.map((s) => {
          const active = state.voicePrefs.voiceStyle === s.id;
          return (
            <div
              key={s.id}
              className="mimo-card-sm"
              onClick={() => updateVoicePrefs({ voiceStyle: s.id, voiceTone: s.tone, energy: s.energy })}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                border: active ? '2px solid var(--mimo-primary)' : '2px solid transparent',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: active ? 'var(--mimo-primary)' : 'var(--mimo-primary-soft)',
                  color: active ? 'var(--mimo-on-primary)' : 'var(--mimo-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {s.icon}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{s.title}</div>
                <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>{s.sample}</div>
              </div>
              <button
                type="button"
                aria-label={`Preview ${s.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  updateVoicePrefs({ voiceStyle: s.id, voiceTone: s.tone, energy: s.energy });
                  void speakAsMimi(s.sample.replace(/"/g, ''), 'happy');
                }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  border: 'none',
                  background: '#eeeaff',
                  color: 'var(--mimo-primary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Play size={14} />
              </button>
            </div>
          );
        })}
      </div>

      <button type="button" className="mimo-btn-primary" style={{ marginTop: 'auto' }} onClick={() => navigate('onboarding_alarm')}>
        Continue
      </button>
    </div>
  );
};

export const OnboardingAlarmScreen: React.FC = () => {
  const { state, saveAlarm, navigate } = useMimo();
  const [hour12, setHour12] = useState(6);
  const [minute, setMinute] = useState(30);
  const [period, setPeriod] = useState<'AM' | 'PM'>('AM');
  const [repeatDays, setRepeatDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [label, setLabel] = useState('Morning Routine');

  const dayLabels = [
    { d: 1, t: 'M' },
    { d: 2, t: 'T' },
    { d: 3, t: 'W' },
    { d: 4, t: 'T' },
    { d: 5, t: 'F' },
    { d: 6, t: 'S' },
    { d: 7, t: 'S' },
  ];

  const h24Preview = period === 'AM' ? (hour12 === 12 ? 0 : hour12) : hour12 === 12 ? 12 : hour12 + 12;
  const previewNext = getNextAlarmOccurrence({
    id: 'onboarding-preview',
    hour: h24Preview,
    minute,
    label,
    repeatDays,
    enabled: true,
    voiceStyle: state.voicePrefs.voiceStyle,
    skipNextDate: null,
    snoozeCount: 0,
    createdAt: '',
    updatedAt: '',
  });

  const handleSave = () => {
    const h24 = h24Preview;
    saveAlarm(
      {
        hour: h24,
        minute,
        label: label.trim() || 'Morning Routine',
        repeatDays,
        enabled: true,
        voiceStyle: state.voicePrefs.voiceStyle,
      },
      state.alarms[0]?.id
    );
    navigate('onboarding_permissions');
  };

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('onboarding_voice')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 23 }}>
          Set your wake-up time
        </h1>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <MimiCharacter expression="idle" size={56} />
        <div className="mimo-speech-bubble" style={{ flex: 1, padding: '10px 14px', fontSize: 14 }}>
          "What time should I wake you?"
        </div>
      </div>

      <div className="mimo-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            type="number"
            min={1}
            max={12}
            value={hour12}
            onChange={(e) => setHour12(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
            style={{
              width: 74,
              height: 62,
              borderRadius: 16,
              border: 'none',
              background: '#f3f0ff',
              textAlign: 'center',
              fontSize: 30,
              fontWeight: 800,
              fontFamily: 'inherit',
            }}
          />
          <span style={{ fontSize: 28, fontWeight: 800 }}>:</span>
          <input
            type="number"
            min={0}
            max={59}
            value={String(minute).padStart(2, '0')}
            onChange={(e) => setMinute(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
            style={{
              width: 74,
              height: 62,
              borderRadius: 16,
              border: 'none',
              background: '#f3f0ff',
              textAlign: 'center',
              fontSize: 30,
              fontWeight: 800,
              fontFamily: 'inherit',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: '#f3f0ff', padding: 4, borderRadius: 12 }}>
          {(['AM', 'PM'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              style={{
                border: 'none',
                borderRadius: 8,
                padding: '6px 14px',
                fontWeight: 700,
                cursor: 'pointer',
                background: period === p ? 'var(--mimo-primary)' : 'transparent',
                color: period === p ? '#fff' : 'var(--mimo-muted)',
              }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="mimo-card-sm">
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Repeat days</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
          {dayLabels.map((item) => {
            const on = repeatDays.includes(item.d);
            return (
              <button
                key={item.d}
                type="button"
                onClick={() =>
                  setRepeatDays((prev) =>
                    prev.includes(item.d) ? prev.filter((x) => x !== item.d) : [...prev, item.d].sort()
                  )
                }
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: 'none',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: on ? 'var(--mimo-primary)' : '#eeeaff',
                  color: on ? '#fff' : 'var(--mimo-text)',
                }}
              >
                {item.t}
              </button>
            );
          })}
        </div>
      </div>

      <label style={{ fontSize: 14, fontWeight: 600 }}>
        Alarm label (optional)
        <div className="mimo-card-sm" style={{ marginTop: 6 }}>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            style={{ border: 'none', outline: 'none', width: '100%', fontFamily: 'inherit', fontSize: 15 }}
          />
        </div>
      </label>

      {previewNext && (
        <div style={{ fontSize: 12.5, color: 'var(--mimo-primary)', fontWeight: 600, textAlign: 'center' }}>
          Next ring: {formatNextAlarmDateTime(previewNext, state.userPrefs.uiLanguage)}
        </div>
      )}

      <button type="button" className="mimo-btn-primary" style={{ marginTop: 'auto' }} onClick={handleSave}>
        Save Alarm
      </button>
    </div>
  );
};

export const OnboardingPermissionsScreen: React.FC = () => {
  const { state, updateNotifSettings, updateUserPrefs, refreshWeather, navigate } = useMimo();

  const requestNotifications = async () => {
    if ('Notification' in window) {
      const perm = await Notification.requestPermission();
      updateNotifSettings({ notificationsEnabled: perm === 'granted' });
    } else {
      updateNotifSettings({ notificationsEnabled: true });
    }
  };

  const requestLocation = async () => {
    updateNotifSettings({ locationEnabled: true });
    await refreshWeather();
  };

  const finishOnboarding = () => {
    updateUserPrefs({ onboardingCompleted: true });
    navigate('home');
  };

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14, alignItems: 'center' }}>
      <div style={{ width: '100%' }}>
        <StepHeader step={3} onBack={() => navigate('onboarding_alarm')} />
      </div>

      <MimiCharacter expression="happy" size={120} />

      <div style={{ textAlign: 'center', maxWidth: 310 }}>
        <h1 className="mimo-title-violet" style={{ fontSize: 27, lineHeight: 1.15 }}>
          Let me wake you up on time
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 8 }}>
          A couple of permissions help me remind you at the right moment.
        </p>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="mimo-icon-circle" style={{ background: 'var(--mimo-primary-soft)', boxShadow: 'none' }}>
            <Bell size={18} color="var(--mimo-primary)" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Notifications</div>
            <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>Stay updated with your wake-up reminders.</div>
          </div>
          <button
            type="button"
            className="mimo-chip active"
            onClick={() => void requestNotifications()}
          >
            {state.notifSettings.notificationsEnabled ? 'Allowed' : 'Allow'}
          </button>
        </div>

        <div className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="mimo-icon-circle" style={{ background: 'var(--mimo-primary-soft)', boxShadow: 'none' }}>
            <Clock size={18} color="var(--mimo-primary)" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Alarm access</div>
            <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>Schedule reliable local wake-up alarms.</div>
          </div>
          <button
            type="button"
            className="mimo-chip active"
            onClick={() => updateNotifSettings({ alarmAccessEnabled: true })}
          >
            {state.notifSettings.alarmAccessEnabled ? 'Allowed' : 'Allow'}
          </button>
        </div>

        <div className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="mimo-icon-circle" style={{ background: 'var(--mimo-primary-soft)', boxShadow: 'none' }}>
            <MapPin size={18} color="var(--mimo-primary)" />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Location</div>
            <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>Allow location for live local weather.</div>
          </div>
          <button
            type="button"
            className="mimo-chip active"
            onClick={() => void requestLocation()}
          >
            {state.notifSettings.locationEnabled ? 'Allowed' : 'Allow'}
          </button>
        </div>
      </div>

      <div style={{ width: '100%', marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" className="mimo-btn-primary" onClick={finishOnboarding}>
          Allow permissions
        </button>
        <button
          type="button"
          onClick={finishOnboarding}
          style={{ border: 'none', background: 'transparent', color: 'var(--mimo-text)', fontWeight: 600, cursor: 'pointer', padding: 8 }}
        >
          Maybe later
        </button>
      </div>
    </div>
  );
};
