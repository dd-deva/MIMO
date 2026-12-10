import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Alarm, Reminder } from '../types/mimo';

const mockUserId = '9fa85f64-5717-4562-b3fc-2c963f66afa9';
const remoteAlarmId = '4fa85f64-5717-4562-b3fc-2c963f66afa7';
const remoteReminderId = '5fa85f64-5717-4562-b3fc-2c963f66afa8';

const authMocks = vi.hoisted(() => ({
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  resend: vi.fn(),
  resetPasswordForEmail: vi.fn(),
  updateUser: vi.fn(),
  getSession: vi.fn(),
  refreshSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  authCallback: null as null | ((event: string, session: unknown) => void),
}));

const dbMocks = vi.hoisted(() => ({
  upserts: [] as Array<{ table: string; payload: unknown }>,
  deletes: [] as Array<{ table: string; id: string }>,
  failNextWriteWithNetwork: false,
  remoteAlarms: [
    {
      id: '4fa85f64-5717-4562-b3fc-2c963f66afa7',
      user_id: '9fa85f64-5717-4562-b3fc-2c963f66afa9',
      hour: 6,
      minute: 15,
      label: 'Supabase Cloud Alarm',
      repeat_days: [1, 2, 3, 4, 5],
      enabled: true,
      voice_style: 'gentle',
      skip_next_date: null,
      alarm_date: null,
      snooze_count: 0,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ],
  remoteReminders: [
    {
      id: '5fa85f64-5717-4562-b3fc-2c963f66afa8',
      user_id: '9fa85f64-5717-4562-b3fc-2c963f66afa9',
      title: 'Cloud Hydrate',
      description: '',
      due_date: new Date().toISOString().slice(0, 10),
      due_time: '09:00',
      category: 'personal_care',
      repeat_rule: 'never',
      completed: false,
      completed_at: null,
      created_at: '2026-12-01T00:00:00Z',
      updated_at: '2026-12-01T00:00:00Z',
    },
  ],
}));

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: authMocks.signInWithPassword,
      signUp: authMocks.signUp,
      signOut: authMocks.signOut,
      resend: authMocks.resend,
      resetPasswordForEmail: authMocks.resetPasswordForEmail,
      updateUser: authMocks.updateUser,
      getSession: authMocks.getSession,
      refreshSession: authMocks.refreshSession,
      onAuthStateChange: (cb: (event: string, session: unknown) => void) => {
        authMocks.authCallback = cb;
        authMocks.onAuthStateChange(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      },
    },
    from: (table: string) => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => {
            if (table === 'profiles') {
              return {
                data: {
                  id: mockUserId,
                  name: 'Maya Cloud',
                  email: 'maya@example.com',
                  streak_days: 12,
                  last_checkin_date: null,
                  today_focus: 'Cloud Focus',
                  today_focus_completed: 1,
                  today_focus_total: 2,
                },
                error: null,
              };
            }
            if (table === 'user_preferences') {
              return {
                data: {
                  ui_language: 'en',
                  spoken_language: 'en-US',
                  default_snooze_minutes: 5,
                  onboarding_completed: true,
                  sleep_soundscape: 'rain',
                  bedtime_reminder_enabled: true,
                  bedtime_reminder_time: '22:30',
                },
                error: null,
              };
            }
            if (table === 'voice_preferences') {
              return {
                data: {
                  personality: 'caring',
                  voice_tone: 'soft',
                  energy: 'medium',
                  voice_style: 'gentle',
                  voice_name: 'auto',
                },
                error: null,
              };
            }
            if (table === 'notification_settings') {
              return {
                data: {
                  notifications_enabled: true,
                  alarm_access_enabled: true,
                  location_enabled: false,
                  microphone_enabled: false,
                  sound_enabled: true,
                  volume: 80,
                },
                error: null,
              };
            }
            return { data: null, error: null };
          },
          order: async () => {
            if (table === 'alarms') return { data: dbMocks.remoteAlarms, error: null };
            if (table === 'reminders') return { data: dbMocks.remoteReminders, error: null };
            return { data: [], error: null };
          },
        }),
      }),
      upsert: async (payload: unknown) => {
        if (dbMocks.failNextWriteWithNetwork) {
          dbMocks.failNextWriteWithNetwork = false;
          return { error: { message: 'Failed to fetch' } };
        }
        dbMocks.upserts.push({ table, payload });
        return { error: null };
      },
      delete: () => ({
        eq: (_col: string, id: string) => ({
          eq: async () => {
            dbMocks.deletes.push({ table, id });
            return { error: null };
          },
        }),
      }),
    }),
  }),
}));

describe('Phase 2B Supabase Auth, Sync & Offline Recovery', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key');
    localStorage.clear();
    dbMocks.upserts.length = 0;
    dbMocks.deletes.length = 0;
    dbMocks.failNextWriteWithNetwork = false;
    authMocks.authCallback = null;

    authMocks.getSession.mockResolvedValue({ data: { session: null }, error: null });
    authMocks.signInWithPassword.mockResolvedValue({
      data: {
        user: { id: mockUserId, email: 'maya@example.com' },
        session: { access_token: 'tok', user: { id: mockUserId, email: 'maya@example.com' } },
      },
      error: null,
    });
    authMocks.signUp.mockResolvedValue({
      data: { user: { id: mockUserId, email: 'new@example.com' }, session: null },
      error: null,
    });
    authMocks.resend.mockResolvedValue({ data: {}, error: null });
    authMocks.signOut.mockImplementation(async () => {
      authMocks.authCallback?.('SIGNED_OUT', null);
      return { error: null };
    });
    authMocks.refreshSession.mockResolvedValue({ data: { session: null }, error: null });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.useRealTimers();
  });

  it('classifies auth/network errors and deduplicates + flushes offline sync queue', async () => {
    const mod = await import('../services/supabaseClient');

    expect(mod.isAuthExpiredError({ status: 401, message: 'JWT expired' })).toBe(true);
    expect(mod.isNetworkError({ message: 'Failed to fetch' })).toBe(true);

    const alarm: Alarm = {
      id: remoteAlarmId,
      hour: 7,
      minute: 0,
      label: 'Queued Alarm',
      repeatDays: [1, 2],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    // Simulate network failure queueing mutation
    dbMocks.failNextWriteWithNetwork = true;
    const queuedRes = await mod.upsertAlarmToSupabase(mockUserId, alarm);
    expect(queuedRes.ok).toBe(false);
    expect(queuedRes.queued).toBe(true);
    expect(mod.getPendingSyncQueue()).toHaveLength(1);

    // Enqueueing a delete for the same alarm collapses into a single delete op
    mod.enqueueSyncOp({ kind: 'delete_alarm', userId: mockUserId, entityId: remoteAlarmId, ts: Date.now() });
    expect(mod.getPendingSyncQueue()).toHaveLength(1);
    expect(mod.getPendingSyncQueue()[0].kind).toBe('delete_alarm');

    const flushed = await mod.flushPendingSyncQueue(mockUserId);
    expect(flushed.flushed).toBe(1);
    expect(mod.getPendingSyncQueue()).toHaveLength(0);
    expect(dbMocks.deletes).toContainEqual({ table: 'alarms', id: remoteAlarmId });
  });

  it('persists the selected alarm date to Supabase', async () => {
    const mod = await import('../services/supabaseClient');
    const alarm: Alarm = {
      id: remoteAlarmId,
      hour: 7,
      minute: 15,
      alarmDate: '2027-01-05',
      label: 'Date Alarm',
      repeatDays: [1, 2, 3, 4, 5],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    await mod.upsertAlarmToSupabase(mockUserId, alarm);

    expect(dbMocks.upserts).toContainEqual({
      table: 'alarms',
      payload: expect.objectContaining({ alarm_date: '2027-01-05' }),
    });
  });

  it('supports direct signup and login navigation, CRUD sync, expired session & logout', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { App } = await import('../App');
    authMocks.signUp.mockResolvedValueOnce({
      data: {
        user: { id: mockUserId, email: 'new@example.com' },
        session: {
          access_token: 'tok',
          user: { id: mockUserId, email: 'new@example.com' },
        },
      },
      error: null,
    });

    render(<App />);
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // 1. Email signup with an active session goes directly to Home
    fireEvent.click(screen.getByText('Get Started'));
    fireEvent.change(screen.getByPlaceholderText('Enter your name'), { target: { value: 'Maya' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your email address'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Create a password'), { target: { value: 'secret123' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    });
    await waitFor(() => {
      expect(screen.getByText(/Maya Cloud/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('Check your email')).not.toBeInTheDocument();
    expect(screen.getByText(/Supabase Cloud Alarm/i)).toBeInTheDocument();

    // 2. Navigate to Login and sign in -> hydrates cloud profile, alarms, reminders & prefs
    fireEvent.click(screen.getByLabelText('Profile'));
    await act(async () => {
      fireEvent.click(screen.getByText('Log out'));
    });
    fireEvent.change(screen.getByPlaceholderText('Enter username or email'), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'secret123' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    });

    await waitFor(() => {
      expect(screen.getByText(/Maya Cloud/i)).toBeInTheDocument();
    });
    expect(screen.getByText(/Supabase Cloud Alarm/i)).toBeInTheDocument();

    // 3. Toggle cloud reminder -> upserts to Supabase
    fireEvent.click(screen.getByLabelText('Reminders'));
    expect(screen.getByText('Cloud Hydrate')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Mark Cloud Hydrate complete'));
    });
    expect(
      dbMocks.upserts.some(
        (u) => u.table === 'reminders' && (u.payload as Reminder & { id: string }).id === remoteReminderId
      )
    ).toBe(true);

    // 4. Unexpected SIGNED_OUT (expired session) preserves local data & shows re-auth banner
    await act(async () => {
      authMocks.authCallback?.('SIGNED_OUT', null);
    });
    expect(screen.getByText(/Your session expired/i)).toBeInTheDocument();
    expect(screen.getByText('Cloud Hydrate')).toBeInTheDocument();

    // 5. Re-authenticate via Login -> clears notice and allows manual logout
    fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
    fireEvent.change(screen.getByPlaceholderText('Enter username or email'), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'secret123' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    });
    await waitFor(() => {
      expect(screen.getByText(/Maya Cloud/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Profile'));
    await act(async () => {
      fireEvent.click(screen.getByText('Log out'));
    });
    expect(authMocks.signOut).toHaveBeenCalled();
    expect(screen.getByText('Welcome Back!')).toBeInTheDocument();
  });

  it('does not authenticate or show verification UI when signup has no active session', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { App } = await import('../App');
    render(<App />);
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    fireEvent.click(screen.getByText('Get Started'));
    fireEvent.change(screen.getByPlaceholderText('Enter your name'), { target: { value: 'Maya' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your email address'), { target: { value: 'new@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Create a password'), { target: { value: 'secret123' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create Account' }));
    });

    expect(screen.getByText(/did not return an active session/i)).toBeInTheDocument();
    expect(screen.queryByText('Check your email')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Create Account' })).toBeInTheDocument();
  });

  it('Batch 3: supports Forgot Password -> Check Your Email -> PASSWORD_RECOVERY reset & clear login error', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    authMocks.signInWithPassword.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'Invalid login credentials' },
    });
    authMocks.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    authMocks.updateUser.mockResolvedValue({ data: { user: { id: mockUserId } }, error: null });

    const { App } = await import('../App');
    render(<App />);
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    fireEvent.click(screen.getByText('I already have an account'));
    fireEvent.change(screen.getByPlaceholderText('Enter username or email'), { target: { value: 'maya@example.com' } });
    fireEvent.change(screen.getByPlaceholderText('Enter your password'), { target: { value: 'wrongpw' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Log In' }));
    });
    expect(screen.getByText(/Incorrect email or password/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Forgot Password?'));
    expect(screen.getByText('Forgot Password')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Send Reset Link' }));
    });
    expect(authMocks.resetPasswordForEmail).toHaveBeenCalled();
    expect(screen.getByText('Check your email')).toBeInTheDocument();
    expect(screen.getByText('Open Email App')).toBeInTheDocument();

    await act(async () => {
      authMocks.authCallback?.('PASSWORD_RECOVERY', { user: { id: mockUserId } });
    });
    expect(screen.getByText('Set New Password')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText('Minimum 6 characters'), { target: { value: 'newsecret1' } });
    fireEvent.change(screen.getByPlaceholderText('Re-enter new password'), { target: { value: 'newsecret1' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Update Password' }));
    });
    expect(authMocks.updateUser).toHaveBeenCalledWith({ password: 'newsecret1' });
    expect(screen.getByText(/Password updated!/i)).toBeInTheDocument();
  });
});
