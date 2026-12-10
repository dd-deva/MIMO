import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { App } from '../App';
import { MimiCharacter } from '../components/MimiCharacter';
import {
  buildPersonalizedWakeMessage,
  getLanguageForLocale,
  getLocalizedGreeting,
  getUIStrings,
  SUPPORTED_LANGUAGES,
} from '../i18n/languages';
import { canSnooze, MAX_SNOOZES, performSnooze } from '../services/alarmEngine';
import { addDaysToIsoDate, applyReminderCompletion, getNextReminderOccurrence } from '../services/reminderEngine';
import * as voiceEngine from '../services/voiceEngine';
import { parseVoiceCommand } from '../services/voiceCommandEngine';
import { fetchLiveWeather } from '../services/weatherService';
import { mergeHydratedWorkspace } from '../state/MimoContext';
import { isValidUuid, LOCAL_PROFILE_UUID, normalizeToUuid } from '../utils/uuid';
import type { Alarm, MimiExpression, Reminder } from '../types/mimo';

function renderAuthenticatedApp(overrides: { reminders?: unknown[] } = {}) {
  localStorage.setItem(
    'mimo_app_state_v1',
    JSON.stringify({
      isAuthenticated: true,
      userPrefs: { onboardingCompleted: true },
      ...overrides,
    })
  );
  const view = render(<App />);
  act(() => {
    vi.advanceTimersByTime(1500);
  });
  return view;
}

describe('Mimi Character Engine', () => {
  const expressions: MimiExpression[] = [
    'idle',
    'happy',
    'sleepy',
    'sleeping',
    'waking_up',
    'talking',
    'excited',
    'caring',
    'concerned',
    'strict',
  ];

  it('renders all 10 required expression states including strict', () => {
    expressions.forEach((expr) => {
      const { container, unmount } = render(<MimiCharacter expression={expr} />);
      expect(container.querySelector(`[data-expression="${expr}"]`)).toBeInTheDocument();
      unmount();
    });
  });
});

describe('Intelligent Alarm & 3-Snooze Enforcement', () => {
  it('allows up to 3 snoozes and blocks the 4th snooze', () => {
    expect(MAX_SNOOZES).toBe(3);
    expect(canSnooze(0)).toBe(true);
    expect(canSnooze(2)).toBe(true);
    expect(canSnooze(3)).toBe(false);

    const s1 = performSnooze(0, 5, 1000);
    expect(s1.allowed).toBe(true);
    expect(s1.nextCount).toBe(1);

    const s3 = performSnooze(2, 10, 1000);
    expect(s3.allowed).toBe(true);
    expect(s3.nextCount).toBe(3);
    expect(s3.isLimitReached).toBe(true);

    const s4 = performSnooze(3, 5, 1000);
    expect(s4.allowed).toBe(false);
    expect(s4.isLimitReached).toBe(true);
  });
});

describe('Multilingual Personalization & Greetings', () => {
  it('keeps interface strings and greetings in English for every voice language', () => {
    expect(SUPPORTED_LANGUAGES.length).toBeGreaterThanOrEqual(20);
    expect(getUIStrings('ta').myProfile).toBe('My Profile');
    expect(getLocalizedGreeting('es', 'Maya', 9)).toContain('Good morning');
    expect(getLocalizedGreeting('ta', 'Maya', 9)).toContain('Good morning');
    expect(getLocalizedGreeting('fr', 'Maya', 9)).toContain('Good morning');
  });

  it('labels supported device locales with known and dynamically detected language names', () => {
    expect(getLanguageForLocale('ta-IN').name).toBe('Tamil');
    expect(getLanguageForLocale('pa-IN').name).toBe('Punjabi');
    expect(getLanguageForLocale('af-ZA').name.toLowerCase()).toContain('afrikaans');
  });

  it('adapts wake message to personality and real reminders only', () => {
    const friendly = buildPersonalizedWakeMessage({
      langCode: 'en-US',
      name: 'Maya',
      personality: 'friendly',
      nextReminderTitle: 'Drink Water',
    });
    const strict = buildPersonalizedWakeMessage({
      langCode: 'en-US',
      name: 'Maya',
      personality: 'strict',
      snoozeLimitReached: true,
    });
    expect(friendly).toContain('Drink Water');
    expect(friendly).not.toBe(strict);
    expect(strict).toMatch(/No more snoozes/i);
  });
});

describe('Voice Command Assistant Intent Safety', () => {
  const sampleAlarms: Alarm[] = [
    {
      id: 'a1',
      hour: 7,
      minute: 0,
      label: 'Morning',
      repeatDays: [1, 2, 3, 4, 5],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    },
  ];

  it('extracts alarm time, reminder details, and requires confirmation for deletes', () => {
    const setRes = parseVoiceCommand('Set an alarm for 6:30 AM', sampleAlarms);
    expect(setRes.intent.type).toBe('set_alarm');

    const remRes = parseVoiceCommand('Remind me to drink water at 4 PM', sampleAlarms);
    expect(remRes.intent.type).toBe('create_reminder');

    const delRes = parseVoiceCommand('Delete my 7 AM alarm', sampleAlarms);
    expect(delRes.intent.type).toBe('delete_alarm');
    expect(delRes.requiresConfirmation).toBe(true);

    const unclear = parseVoiceCommand('Set an alarm', sampleAlarms);
    expect(unclear.intent.type).toBe('clarify');
  });
});

describe('MIMO End-to-End UI Journey', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows normal account options without demo access on Welcome', () => {
    render(<App />);
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.getByText(/Meet your new morning buddy!/i)).toBeInTheDocument();
    expect(screen.queryByText(/Quick Preview Demo/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Get Started' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I already have an account' })).toBeInTheDocument();
  });

  it('walks through Home -> Ringing -> 3 Snoozes -> Strict Limit -> Dismiss -> Check-in', () => {
    renderAuthenticatedApp();
    expect(screen.getByText(/Next Alarm/i)).toBeInTheDocument();

    // Trigger alarm ringing via test bell
    fireEvent.click(screen.getByLabelText('Test wake alarm'));
    expect(screen.getByText(/I'm awake/i)).toBeInTheDocument();

    // Snooze 1
    fireEvent.click(screen.getByText(/Snooze 5 min/i));
    expect(screen.getByText(/Snooze 1 of 3/i)).toBeInTheDocument();

    // Simulate snooze 1 ring -> Snooze 2
    fireEvent.click(screen.getByText(/Simulate snooze ring now/i));
    fireEvent.click(screen.getByText(/Snooze 5 min/i));
    expect(screen.getByText(/Snooze 2 of 3/i)).toBeInTheDocument();

    // Simulate snooze 2 ring -> Snooze 3
    fireEvent.click(screen.getByText(/Simulate snooze ring now/i));
    fireEvent.click(screen.getByText(/Snooze 5 min/i));
    expect(screen.getByText(/Snooze 3 of 3/i)).toBeInTheDocument();

    // Simulate 3rd snooze ring -> Strict limit reached, snooze buttons blocked
    fireEvent.click(screen.getByText(/Simulate snooze ring now/i));
    expect(screen.getAllByText(/No more snoozes, time to get up!/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /No more snoozes, time to get up!/i })).toBeDisabled();
    expect(screen.getByLabelText(/Mimi character feeling strict/i)).toBeInTheDocument();

    // Dismiss -> Morning Check-in
    fireEvent.click(screen.getByText(/I'm awake/i));
    expect(screen.getByText(/Did you rest well\?/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText(/Start my day/i));
    expect(screen.getByText(/Today's Focus/i)).toBeInTheDocument();
  });

  it('creates and completes a reminder and executes a voice command', async () => {
    renderAuthenticatedApp();

    // Navigate to Reminders
    fireEvent.click(screen.getByLabelText('Reminders'));
    expect(screen.getByText('Drink Water')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Mark Drink Water complete'));

    // Navigate to Voice Assistant and run command
    fireEvent.click(screen.getByLabelText('Mimi Voice Assistant'));
    const input = screen.getByPlaceholderText(/Remind me to drink water/i);
    fireEvent.change(input, { target: { value: 'Remind me to stretch at 5 PM' } });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Send command'));
    });
    expect(screen.getByText(/Should I add "Stretch"/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(screen.getByText(/Reminder "Stretch" saved/i)).toBeInTheDocument();
  });

  it('starts listening from the navigation mic, responds, and resumes listening without a second mic button', async () => {
    type RecognitionResult = ArrayLike<{ transcript: string }>;
    type RecognitionEvent = { results: ArrayLike<RecognitionResult> };
    const recognitions: Array<{
      lang: string;
      onresult: (event: RecognitionEvent) => void;
      onerror: (event?: { error?: string }) => void;
      onend: () => void;
      start: ReturnType<typeof vi.fn>;
      stop: ReturnType<typeof vi.fn>;
    }> = [];
    class MockSpeechRecognition {
      lang = '';
      interimResults = false;
      onresult: (event: RecognitionEvent) => void = () => {};
      onerror: (event?: { error?: string }) => void = () => {};
      onend: () => void = () => {};
      start = vi.fn();
      stop = vi.fn();

      constructor() {
        recognitions.push(this);
      }
    }

    const speechRecognitionDescriptor = Object.getOwnPropertyDescriptor(window, 'SpeechRecognition');
    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      value: MockSpeechRecognition,
    });
    const speakSpy = vi.spyOn(voiceEngine, 'speakText').mockImplementation(async (options) => {
      options.onStart?.();
      options.onEnd?.();
      return 'spoken';
    });

    try {
      localStorage.setItem(
        'mimo_app_state_v1',
        JSON.stringify({
          isAuthenticated: true,
          userPrefs: { onboardingCompleted: true, uiLanguage: 'ta', spokenLanguage: 'ta-IN' },
        })
      );
      render(
        <StrictMode>
          <App />
        </StrictMode>
      );
      act(() => {
        vi.advanceTimersByTime(1500);
      });
      vi.useRealTimers();
      fireEvent.click(screen.getByLabelText('Profile'));
      expect(screen.getByRole('heading', { name: 'My Profile' })).toBeInTheDocument();
      fireEvent.click(screen.getByLabelText('Mimi Voice Assistant'));

      await waitFor(() => expect(recognitions).toHaveLength(1));
      expect(recognitions[0].start).toHaveBeenCalledOnce();
      expect(recognitions[0].lang).toBe('ta-IN');
      expect(screen.getByRole('heading', { name: 'Mimi Voice' })).toBeInTheDocument();
      expect(screen.queryByText('Push to Talk')).not.toBeInTheDocument();

      await act(async () => {
        recognitions[0].onresult({
          results: [[{ transcript: 'Remind me to drink water at 4 PM' }]],
        });
      });

      await waitFor(() => expect(screen.getByText(/நினைவூட்டலைச் சேர்க்கலாமா/)).toBeInTheDocument());
      await waitFor(() => expect(recognitions).toHaveLength(2));
      expect(screen.getByDisplayValue('Remind me to drink water at 4 PM')).toBeInTheDocument();
      expect(recognitions[1].start).toHaveBeenCalledOnce();
      expect(speakSpy).toHaveBeenCalledOnce();
      expect(speakSpy).toHaveBeenCalledWith(
        expect.objectContaining({ bcp47Lang: 'ta-IN', text: expect.stringContaining('நினைவூட்டலைச் சேர்க்கலாமா') })
      );

      await waitFor(() => expect(screen.getByLabelText('Stop listening')).toBeInTheDocument());
      fireEvent.click(screen.getByLabelText('Stop listening'));
      await waitFor(() => expect(recognitions[1].stop).toHaveBeenCalledOnce());
    } finally {
      speakSpy.mockRestore();
      if (speechRecognitionDescriptor) {
        Object.defineProperty(window, 'SpeechRecognition', speechRecognitionDescriptor);
      } else {
        Reflect.deleteProperty(window, 'SpeechRecognition');
      }
    }
  });

  it("updates Today's Focus from current-day reminder completion", () => {
    renderAuthenticatedApp();

    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('0 completed · 3 remaining (3 total)')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Reminders'));
    fireEvent.click(screen.getByLabelText('Mark Study complete'));
    fireEvent.click(screen.getByLabelText('Home'));

    expect(screen.getByText('33%')).toBeInTheDocument();
    expect(screen.getByText('1 completed · 2 remaining (3 total)')).toBeInTheDocument();
  });

  it("shows a clear empty state when there are no reminders due today", () => {
    renderAuthenticatedApp({ reminders: [] });

    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.getByText('No reminders scheduled for today.')).toBeInTheDocument();
  });

  it('opens streak details and changes the main Mimi expression with each check-in choice', () => {
    const { container } = renderAuthenticatedApp();

    fireEvent.click(screen.getByLabelText('View streak details: 0 days'));
    expect(screen.getByText('Your streak')).toBeInTheDocument();
    expect(screen.getByText('No check-ins recorded yet')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Back'));

    fireEvent.click(screen.getByLabelText('Test wake alarm'));
    fireEvent.click(screen.getByText(/I'm awake/i));
    expect(container.querySelector('.mimo-scroll.no-nav [data-expression="happy"][style*="width: 136px"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Okay/ }));
    expect(container.querySelector('.mimo-scroll.no-nav [data-expression="idle"][style*="width: 136px"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Not really/ }));
    expect(container.querySelector('.mimo-scroll.no-nav [data-expression="concerned"][style*="width: 136px"]')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start my day' }));
    fireEvent.click(screen.getByLabelText('View streak details: 1 day'));
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('consecutive day')).toBeInTheDocument();
  });

  it('uses the visual reminder time picker and persists the selected theme', () => {
    renderAuthenticatedApp();

    fireEvent.click(screen.getByLabelText('Reminders'));
    fireEvent.click(screen.getByRole('button', { name: 'Add Reminder' }));
    fireEvent.change(screen.getByPlaceholderText('Enter reminder title'), { target: { value: 'Plan trip' } });
    fireEvent.change(screen.getByLabelText('Reminder date'), { target: { value: '2027-01-15' } });
    fireEvent.click(screen.getByLabelText('Choose reminder time'));
    fireEvent.change(screen.getByLabelText('Hour'), { target: { value: '3' } });
    fireEvent.change(screen.getByLabelText('Minute'), { target: { value: '05' } });
    fireEvent.change(screen.getByLabelText('AM or PM'), { target: { value: 'PM' } });
    fireEvent.click(screen.getByRole('button', { name: 'Set time' }));
    expect(screen.getByLabelText('Choose reminder time')).toHaveTextContent('3:05 PM');
    expect(screen.getByLabelText('Reminder date')).toHaveValue('2027-01-15');
    fireEvent.click(screen.getByRole('button', { name: 'Save Reminder' }));

    fireEvent.click(screen.getByLabelText('Profile'));
    fireEvent.click(screen.getByRole('button', { name: 'Dark' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(localStorage.getItem('mimo_theme_preference_v1')).toBe('dark');
    fireEvent.click(screen.getByRole('button', { name: 'System Default' }));
    expect(document.documentElement.dataset.theme).toBe('system');
  });

  it('cancels delayed 650ms alarm speech when dismissed immediately', () => {
    const speakSpy = vi.spyOn(voiceEngine, 'speakText').mockResolvedValue('spoken');
    renderAuthenticatedApp();

    // Ring alarm and immediately dismiss before 650ms speech timeout fires
    fireEvent.click(screen.getByLabelText('Test wake alarm'));
    act(() => {
      vi.advanceTimersByTime(200);
    });
    fireEvent.click(screen.getByText(/I'm awake/i));

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(speakSpy).not.toHaveBeenCalled();
    speakSpy.mockRestore();
  });

  it('shows a user-friendly voice notice when ElevenLabs TTS fails and allows dismissing it', async () => {
    const speakSpy = vi.spyOn(voiceEngine, 'speakText').mockImplementation(async (options) => {
      options.onError?.('Sign in to your MIMO account to use ElevenLabs voice.');
      options.onEnd?.();
      return 'unavailable';
    });

    renderAuthenticatedApp();
    await act(async () => {
      fireEvent.click(screen.getByText(/Ready to make today amazing/i));
      await Promise.resolve();
    });

    expect(
      screen.getByText('Sign in to your MIMO account to use ElevenLabs voice.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(
      screen.queryByText('Sign in to your MIMO account to use ElevenLabs voice.')
    ).not.toBeInTheDocument();

    speakSpy.mockRestore();
  });
});

describe('Weather location labels', () => {
  it('resolves and returns the location alongside live weather', async () => {
    const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          success({ coords: { latitude: 13.08, longitude: 80.27 } } as GeolocationPosition),
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).includes('reverse-geocode-client')) {
          return { ok: true, json: async () => ({ city: 'Chennai' }) };
        }
        return {
          ok: true,
          json: async () => ({ current: { temperature_2m: 29, weather_code: 0 } }),
        };
      })
    );

    try {
      const result = await fetchLiveWeather(true);
      expect(result.status).toBe('ready');
      expect(result.temperatureC).toBe(29);
      expect(result.locationLabel).toBe('Chennai');
    } finally {
      vi.unstubAllGlobals();
      if (originalGeolocation) {
        Object.defineProperty(navigator, 'geolocation', originalGeolocation);
      } else {
        Reflect.deleteProperty(navigator, 'geolocation');
      }
    }
  });

  it('shows a location fallback when reverse geocoding is unavailable', async () => {
    const originalGeolocation = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        getCurrentPosition: (success: PositionCallback) =>
          success({ coords: { latitude: 13.08, longitude: 80.27 } } as GeolocationPosition),
      },
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes('reverse-geocode-client')
          ? { ok: false, json: async () => ({}) }
          : { ok: true, json: async () => ({ current: { temperature_2m: 29, weather_code: 0 } }) }
      )
    );

    try {
      const result = await fetchLiveWeather(true);
      expect(result.status).toBe('ready');
      expect(result.locationLabel).toBe('Location unavailable');
    } finally {
      vi.unstubAllGlobals();
      if (originalGeolocation) {
        Object.defineProperty(navigator, 'geolocation', originalGeolocation);
      } else {
        Reflect.deleteProperty(navigator, 'geolocation');
      }
    }
  });
});

describe('Phase 1 UUID Integrity & Auth Hydration', () => {
  it('migrates legacy non-UUID local IDs deterministically to valid UUIDs', () => {
    const migratedAlarm = normalizeToUuid('alarm-1733060000000');
    expect(isValidUuid(migratedAlarm)).toBe(true);
    expect(normalizeToUuid('alarm-1733060000000')).toBe(migratedAlarm);
    expect(isValidUuid(normalizeToUuid('local-user'))).toBe(true);
    expect(normalizeToUuid('local-user')).toBe(LOCAL_PROFILE_UUID);

    const existingUuid = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    expect(normalizeToUuid(existingUuid)).toBe(existingUuid);
  });

  it('hydrates remote alarms and reminders while preserving offline custom local records on first login', () => {
    const customLocalAlarm: Alarm = {
      id: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
      hour: 5,
      minute: 45,
      label: 'Custom Offline Alarm',
      repeatDays: [1, 2, 3],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };
    const remoteAlarm: Alarm = {
      ...customLocalAlarm,
      id: '4fa85f64-5717-4562-b3fc-2c963f66afa7',
      label: 'Cloud Alarm',
    };

    const prevState = {
      isAuthenticated: false,
      profile: {
        id: LOCAL_PROFILE_UUID,
        name: 'Maya',
        email: 'maya@email.com',
        streakDays: 7,
        lastCheckinDate: null,
        todayFocus: 'Focus',
        todayFocusCompleted: 0,
        todayFocusTotal: 1,
      },
      userPrefs: {
        uiLanguage: 'en',
        spokenLanguage: 'en-US',
        defaultSnoozeMinutes: 5 as const,
        onboardingCompleted: true,
        sleepSoundscape: 'rain' as const,
        bedtimeReminderEnabled: true,
        bedtimeReminderTime: '22:30',
      },
      voicePrefs: {
        personality: 'friendly' as const,
        voiceTone: 'soft' as const,
        energy: 'medium' as const,
        voiceStyle: 'gentle' as const,
        voiceName: 'auto',
      },
      notifSettings: {
        notificationsEnabled: true,
        alarmAccessEnabled: true,
        locationEnabled: false,
        microphoneEnabled: false,
        soundEnabled: true,
        volume: 75,
      },
      alarms: [
        { ...customLocalAlarm, id: '10000000-0000-4000-8000-000000000001', label: 'Default Seed' },
        customLocalAlarm,
      ],
      reminders: [],
    };

    const hydrated = mergeHydratedWorkspace(
      prevState,
      { id: '9fa85f64-5717-4562-b3fc-2c963f66afa9', email: 'maya@email.com' },
      {
        profile: null,
        userPrefs: { ...prevState.userPrefs, uiLanguage: 'ta', spokenLanguage: 'ta-IN' },
        voicePrefs: null,
        notifSettings: null,
        alarms: [remoteAlarm],
        reminders: [
          {
            id: '5fa85f64-5717-4562-b3fc-2c963f66afa8',
            title: 'Cloud Reminder',
            description: '',
            dueDate: '2026-12-01',
            dueTime: '09:00',
            category: 'work',
            repeatRule: 'never',
            completed: false,
            completedAt: null,
            createdAt: '',
            updatedAt: '',
          },
        ],
      }
    );

    // Remote alarm & reminder are hydrated, custom local alarm is preserved, default seed alarm is not duplicated
    expect(hydrated.alarms.map((a) => a.label)).toEqual(['Cloud Alarm', 'Custom Offline Alarm']);
    expect(hydrated.reminders.map((r) => r.title)).toEqual(['Cloud Reminder']);
    expect(hydrated.userPrefs.uiLanguage).toBe('en');
    expect(hydrated.userPrefs.spokenLanguage).toBe('ta-IN');
  });
});

describe('Phase 2A Async Speech Voice Loading & Reminder Recurrence', () => {
  const baseReminder: Reminder = {
    id: '20000000-0000-4000-8000-000000000010',
    title: 'Take Vitamins',
    description: 'Morning habit',
    dueDate: '2026-12-01',
    dueTime: '08:00',
    category: 'health',
    repeatRule: 'daily',
    completed: false,
    completedAt: null,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  beforeEach(() => {
    localStorage.clear();
  });

  it('calculates daily and weekly next occurrences accurately across month/year boundaries', () => {
    expect(getNextReminderOccurrence('2026-12-01', 'daily', '2026-12-01')).toBe('2026-12-02');
    expect(getNextReminderOccurrence('2026-12-31', 'daily', '2026-12-31')).toBe('2027-01-01');
    expect(getNextReminderOccurrence('2026-12-01', 'weekly', '2026-12-01')).toBe('2026-12-08');
    expect(getNextReminderOccurrence('2026-12-28', 'weekly', '2026-12-28')).toBe('2027-01-04');
    // Overdue recurring reminder advances past today
    expect(getNextReminderOccurrence('2026-11-28', 'daily', '2026-12-01')).toBe('2026-12-02');
    expect(getNextReminderOccurrence('2026-11-20', 'weekly', '2026-12-01')).toBe('2026-12-04');
    expect(getNextReminderOccurrence('2026-12-01', 'never', '2026-12-01')).toBeNull();
  });

  it('schedules next daily/weekly occurrence on completion without marking future occurrence completed', () => {
    const nextDaily = applyReminderCompletion(baseReminder, '2026-12-01T09:00:00.000Z', '2026-12-01');
    expect(nextDaily.id).toBe(baseReminder.id);
    expect(nextDaily.dueDate).toBe('2026-12-02');
    expect(nextDaily.completed).toBe(false);
    expect(nextDaily.completedAt).toBeNull();

    const weeklyReminder: Reminder = { ...baseReminder, repeatRule: 'weekly' };
    const nextWeekly = applyReminderCompletion(weeklyReminder, '2026-12-01T09:00:00.000Z', '2026-12-01');
    expect(nextWeekly.dueDate).toBe('2026-12-08');
    expect(nextWeekly.completed).toBe(false);
    expect(nextWeekly.completedAt).toBeNull();

    const oneOff: Reminder = { ...baseReminder, repeatRule: 'never' };
    const completedOneOff = applyReminderCompletion(oneOff, '2026-12-01T09:00:00.000Z', '2026-12-01');
    expect(completedOneOff.completed).toBe(true);
    expect(completedOneOff.dueDate).toBe('2026-12-01');
  });

  it('advances daily reminder to Upcoming without duplicating it in the UI', () => {
    vi.useFakeTimers();
    const todayStr = new Date().toISOString().slice(0, 10);
    const tomorrowStr = addDaysToIsoDate(todayStr, 1);

    renderAuthenticatedApp();

    fireEvent.click(screen.getByLabelText('Reminders'));
    expect(screen.getByText('Drink Water')).toBeInTheDocument();

    // Complete daily reminder "Drink Water"
    fireEvent.click(screen.getByLabelText('Mark Drink Water complete'));

    // Moved out of Today and scheduled for tomorrow in Upcoming without duplicates
    expect(screen.queryByText('Drink Water')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Upcoming' }));
    expect(screen.getByText(tomorrowStr)).toBeInTheDocument();
    expect(screen.getAllByText('Drink Water')).toHaveLength(1);

    vi.useRealTimers();
  });

  it('keeps interface language locked and persists a separately selected voice language', async () => {
    vi.useFakeTimers();
    const originalSynth = window.speechSynthesis;
    const originalRecognition = Object.getOwnPropertyDescriptor(window, 'SpeechRecognition');
    let voices: SpeechSynthesisVoice[] = [];
    const listeners = new Set<EventListenerOrEventListenerObject>();
    const recognitionProvider = Object.assign(function MockSpeechRecognition() {}, {
      available: vi.fn(async () => 'available'),
    });

    const mockSynth = {
      getVoices: () => voices,
      cancel: vi.fn(),
      speak: vi.fn(),
      addEventListener: vi.fn((type: string, cb: EventListenerOrEventListenerObject) => {
        if (type === 'voiceschanged') listeners.add(cb);
      }),
      removeEventListener: vi.fn((type: string, cb: EventListenerOrEventListenerObject) => {
        if (type === 'voiceschanged') listeners.delete(cb);
      }),
      onvoiceschanged: null,
    } as unknown as SpeechSynthesis;

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      writable: true,
      value: mockSynth,
    });
    Object.defineProperty(window, 'SpeechRecognition', {
      configurable: true,
      writable: true,
      value: recognitionProvider,
    });

    const fireVoicesChanged = () => {
      listeners.forEach((cb) => {
        if (typeof cb === 'function') cb(new Event('voiceschanged'));
        else cb.handleEvent(new Event('voiceschanged'));
      });
    };

    const { unmount } = renderAuthenticatedApp();
    vi.useRealTimers();

    // Open Voice & Personality screen while voices are initially empty
    fireEvent.click(screen.getByLabelText('Profile'));
    fireEvent.click(screen.getByText(/Voice & Personality/i));
    expect(screen.getByText(/Device voice list is loading/i)).toBeInTheDocument();
    expect(listeners.size).toBe(1);

    // Populate voices asynchronously and trigger voiceschanged
    voices = [
      {
        name: 'Google US English',
        lang: 'en-US',
        default: true,
        localService: false,
        voiceURI: 'Google US English',
      } as SpeechSynthesisVoice,
      {
        name: 'Google UK English',
        lang: 'en-GB',
        default: false,
        localService: false,
        voiceURI: 'Google UK English',
      } as SpeechSynthesisVoice,
      {
        name: 'Tamil Voice',
        lang: 'ta',
        default: false,
        localService: true,
        voiceURI: 'Tamil Voice',
      } as SpeechSynthesisVoice,
      {
        name: 'Hindi Voice',
        lang: 'hi-IN',
        default: false,
        localService: true,
        voiceURI: 'Hindi Voice',
      } as SpeechSynthesisVoice,
    ];
    act(() => {
      fireVoicesChanged();
    });
    expect(screen.getByText(/Google US English \(en-US\)/i)).toBeInTheDocument();
    expect(voiceEngine.pickBestVoice('en-US')?.voiceURI).toBe('Google US English');
    expect(screen.queryByText(/Device voice list is loading/i)).not.toBeInTheDocument();

    // Language settings list only locales confirmed by both device speech providers.
    fireEvent.click(screen.getByLabelText('Back'));
    fireEvent.click(screen.getByText('Languages'));
    expect(screen.getByRole('heading', { name: 'Choose Your Language' })).toBeInTheDocument();
    expect(listeners.size).toBe(1);
    expect(screen.queryByText('App Interface')).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.getByText('MIMO Voice Language')).toBeInTheDocument();
    expect(screen.getByText('Choose the language you want MIMO to speak to you')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Search spoken language')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole('button', { name: /Tamil/ })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /^Tamil/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Hindi/ })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^English/ })).toHaveLength(1);
    expect(screen.getByRole('button', { name: /^English/ })).toHaveTextContent('English');
    expect(screen.getByRole('button', { name: /^English/ })).not.toHaveTextContent(/en-US|en-GB/);
    fireEvent.change(screen.getByLabelText('Search spoken language'), { target: { value: 'en-GB' } });
    expect(screen.getAllByRole('button', { name: /^English/ })).toHaveLength(1);
    fireEvent.change(screen.getByLabelText('Search spoken language'), { target: { value: 'Tamil' } });
    expect(screen.queryByRole('button', { name: /English/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Tamil/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search spoken language'), { target: { value: 'ta-IN' } });
    expect(screen.getByRole('button', { name: /^Tamil/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Search spoken language'), { target: { value: 'Tamil' } });
    fireEvent.click(screen.getByRole('button', { name: /Tamil/ }));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('mimo_app_state_v1') ?? '{}');
      expect(saved.userPrefs.spokenLanguage).toBe('ta-IN');
      expect(saved.userPrefs.uiLanguage).toBe('en');
      expect(screen.getByRole('button', { name: /Tamil/ })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('Selected')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByLabelText('Back'));
    fireEvent.click(screen.getByText('Languages'));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Tamil.*Selected/ })).toHaveAttribute('aria-pressed', 'true')
    );
    fireEvent.change(screen.getByLabelText('Search spoken language'), { target: { value: 'Hindi' } });
    fireEvent.click(screen.getByRole('button', { name: /Hindi/ }));
    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem('mimo_app_state_v1') ?? '{}');
      expect(saved.userPrefs.spokenLanguage).toBe('hi-IN');
      expect(screen.getByRole('button', { name: /Hindi/ })).toHaveAttribute('aria-pressed', 'true');
    });
    fireEvent.change(screen.getByLabelText('Search spoken language'), { target: { value: '' } });

    voices = [];
    act(() => {
      fireVoicesChanged();
    });
    await waitFor(() =>
      expect(screen.getByText(/No device text-to-speech languages are available yet/i)).toBeInTheDocument()
    );

    voices = [
      {
        name: 'Microsoft Aria',
        lang: 'ta-IN',
        default: true,
        localService: false,
        voiceURI: 'Tamil Voice',
      } as SpeechSynthesisVoice,
      {
        name: 'Hindi Voice',
        lang: 'hi-IN',
        default: false,
        localService: true,
        voiceURI: 'Hindi Voice',
      } as SpeechSynthesisVoice,
    ];
    act(() => {
      fireVoicesChanged();
    });
    await waitFor(() => expect(screen.getByRole('button', { name: /Tamil/ })).toBeInTheDocument());

    unmount();
    expect(listeners.size).toBe(0);

    const restarted = render(<App />);
    await waitFor(() => expect(screen.getByLabelText('Home')).toBeInTheDocument(), { timeout: 3000 });
    fireEvent.click(screen.getByLabelText('Profile'));
    fireEvent.click(screen.getByText('Languages'));
    expect(screen.getByRole('heading', { name: 'Choose Your Language' })).toBeInTheDocument();
    expect(screen.queryByText('App Interface')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: /Hindi/ })).toHaveAttribute('aria-pressed', 'true')
    );
    expect(listeners.size).toBe(1);
    restarted.unmount();
    expect(listeners.size).toBe(0);

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      writable: true,
      value: originalSynth,
    });
    if (originalRecognition) {
      Object.defineProperty(window, 'SpeechRecognition', originalRecognition);
    } else {
      Reflect.deleteProperty(window, 'SpeechRecognition');
    }
    vi.useRealTimers();
  });
});
