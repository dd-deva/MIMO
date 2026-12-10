import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Alarm, Reminder } from '../types/mimo';

const nativeMocks = vi.hoisted(() => ({
  isNative: true,
  platform: 'android',
  pluginCalls: [] as Array<{ method: string; args: unknown }>,
  pendingLaunch: { alarmId: '10000000-0000-4000-8000-000000000001', action: 'ring', snoozeCount: 1 },
  notifSchedule: vi.fn(async () => ({ notifications: [] })),
  notifCancel: vi.fn(async () => undefined),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => nativeMocks.isNative,
    getPlatform: () => nativeMocks.platform,
  },
  registerPlugin: () => ({
    scheduleExactAlarm: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'scheduleExactAlarm', args });
      return { scheduled: true };
    },
    scheduleSnooze: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'scheduleSnooze', args });
      return { allowed: true, snoozeCount: 1 };
    },
    dismissAlarm: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'dismissAlarm', args });
      return { dismissed: true };
    },
    cancelExactAlarm: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'cancelExactAlarm', args });
      return { cancelled: true };
    },
    scheduleReminder: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'scheduleReminder', args });
      return { scheduled: true, exact: true };
    },
    cancelReminder: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'cancelReminder', args });
      return { cancelled: true };
    },
    getPendingReminderActions: async () => ({ actions: [] }),
    getAvailableTtsLanguages: async () => ({ languages: ['en-US', 'ta-IN', 'hi-IN'], missingDataLanguages: ['te-IN'] }),
    openTtsSettings: async () => undefined,
    canScheduleExactAlarms: async () => ({ granted: true }),
    requestExactAlarmPermission: async () => undefined,
    checkNotificationPermission: async () => ({ granted: true }),
    requestNotificationPermission: async () => ({ granted: true }),
    getPendingTriggeredAlarm: async () => nativeMocks.pendingLaunch,
    checkMicrophonePermission: async () => ({ granted: true, canOpenSettings: true }),
    requestMicrophonePermission: async () => ({ granted: true }),
    openAppSettings: async () => {
      nativeMocks.pluginCalls.push({ method: 'openAppSettings', args: null });
    },
    isSpeechRecognitionAvailable: async () => ({ available: true }),
    startListening: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'startListening', args });
      return { started: true };
    },
    stopListening: async () => {
      nativeMocks.pluginCalls.push({ method: 'stopListening', args: null });
      return { stopped: true };
    },
    speakNative: async (args: unknown) => {
      nativeMocks.pluginCalls.push({ method: 'speakNative', args });
    },
    stopNativeSpeech: async () => {
      nativeMocks.pluginCalls.push({ method: 'stopNativeSpeech', args: null });
    },
    addListener: async () => ({ remove: async () => undefined }),
  }),
}));

vi.mock('@capacitor/local-notifications', () => ({
  LocalNotifications: {
    schedule: nativeMocks.notifSchedule,
    cancel: nativeMocks.notifCancel,
  },
}));

describe('Phase 3 Android Native Alarm & Reminder Bridge', () => {
  beforeEach(() => {
    nativeMocks.isNative = true;
    nativeMocks.platform = 'android';
    nativeMocks.pluginCalls.length = 0;
    nativeMocks.notifSchedule.mockClear();
    nativeMocks.notifCancel.mockClear();
  });

  it('computes next alarm occurrence for weekday repeats and skipNextDate', async () => {
    const { getNextAlarmOccurrence } = await import('../services/alarmEngine');
    // Tuesday 2026-12-01 07:00
    const tuesday = new Date(2026, 11, 1, 7, 0, 0);
    const alarm: Alarm = {
      id: '10000000-0000-4000-8000-000000000001',
      hour: 6,
      minute: 30,
      label: 'Weekday Wakeup',
      repeatDays: [1, 3, 5], // Mon, Wed, Fri
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: '2026-12-02', // Skip Wednesday Dec 2
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const next = getNextAlarmOccurrence(alarm, tuesday);
    // Should skip Wed Dec 2 and land on Fri Dec 4 at 06:30
    expect(next).not.toBeNull();
    expect(next!.getFullYear()).toBe(2026);
    expect(next!.getMonth()).toBe(11);
    expect(next!.getDate()).toBe(4);
    expect(next!.getHours()).toBe(6);
    expect(next!.getMinutes()).toBe(30);
  });

  it('uses the selected date for the first ring, then resumes repeat-day scheduling', async () => {
    const { getNextAlarmOccurrence } = await import('../services/alarmEngine');
    const alarm: Alarm = {
      id: '10000000-0000-4000-8000-000000000002',
      hour: 8,
      minute: 0,
      alarmDate: '2026-12-05',
      label: 'Date-specific Wakeup',
      repeatDays: [1],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    const firstRing = getNextAlarmOccurrence(alarm, new Date(2026, 11, 1, 7, 0));
    expect(firstRing).toEqual(new Date(2026, 11, 5, 8, 0));

    const recurringRing = getNextAlarmOccurrence(alarm, new Date(2026, 11, 6, 7, 0));
    expect(recurringRing).toEqual(new Date(2026, 11, 7, 8, 0));
  });

  it('respects skipNextDate when it matches the selected first-ring date', async () => {
    const { getNextAlarmOccurrence } = await import('../services/alarmEngine');
    const alarm: Alarm = {
      id: '10000000-0000-4000-8000-000000000003',
      hour: 8,
      minute: 0,
      alarmDate: '2026-12-02',
      label: 'Date-specific Wakeup',
      repeatDays: [1],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: '2026-12-02',
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    expect(getNextAlarmOccurrence(alarm, new Date(2026, 11, 1, 7, 0))).toEqual(new Date(2026, 11, 7, 8, 0));
  });

  it('dispatches native exact alarm, snooze, dismiss & cancel calls on Android and no-ops on web', async () => {
    const engine = await import('../services/alarmEngine');
    const alarm: Alarm = {
      id: '10000000-0000-4000-8000-000000000001',
      hour: 6,
      minute: 30,
      label: 'Morning',
      repeatDays: [1, 2, 3, 4, 5],
      enabled: true,
      voiceStyle: 'gentle',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '',
      updatedAt: '',
    };

    await engine.syncAlarmWithDeviceScheduler(alarm);
    await engine.syncSnoozeWithDeviceScheduler(alarm.id, 1, 5, Date.now() + 300_000);
    await engine.dismissDeviceAlarm(alarm.id);
    await engine.cancelDeviceAlarm(alarm.id);
    const pending = await engine.getPendingNativeAlarmLaunch();

    expect(nativeMocks.pluginCalls.map((c) => c.method)).toEqual([
      'scheduleExactAlarm',
      'scheduleSnooze',
      'dismissAlarm',
      'cancelExactAlarm',
    ]);
    expect(pending?.alarmId).toBe(alarm.id);

    // Web fallback gracefully no-ops native plugin calls
    nativeMocks.isNative = false;
    nativeMocks.platform = 'web';
    nativeMocks.pluginCalls.length = 0;
    await engine.syncAlarmWithDeviceScheduler(alarm);
    expect(nativeMocks.pluginCalls).toHaveLength(0);
  });

  it('schedules and cancels reminder notifications with deterministic IDs without duplicates', async () => {
    const bridge = await import('../services/reminderNotificationBridge');
    const idA = bridge.hashNotificationId('rem:20000000-0000-4000-8000-000000000001');
    const idB = bridge.hashNotificationId('rem:20000000-0000-4000-8000-000000000001');
    expect(idA).toBe(idB);
    expect(idA).toBeGreaterThan(0);

    const tomorrow = new Date(Date.now() + 86_400_000);
    const dueDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(
      tomorrow.getDate()
    ).padStart(2, '0')}`;

    const reminder: Reminder = {
      id: '20000000-0000-4000-8000-000000000001',
      title: 'Drink Water',
      description: 'Hydration check',
      dueDate,
      dueTime: '08:00',
      category: 'personal_care',
      repeatRule: 'daily',
      completed: false,
      completedAt: null,
      createdAt: '',
      updatedAt: '',
    };

    const scheduleOutcome = await bridge.syncReminderNotification(reminder, true);
    expect(scheduleOutcome).toEqual({ scheduled: true, nativeDelivered: true });
    // Cancels existing notification & native pending intent before scheduling to prevent duplicates
    expect(nativeMocks.notifCancel).toHaveBeenCalledWith({ notifications: [{ id: idA }] });
    expect(nativeMocks.pluginCalls).toContainEqual({
      method: 'cancelReminder',
      args: { id: reminder.id },
    });
    expect(nativeMocks.pluginCalls).toContainEqual(
      expect.objectContaining({
        method: 'scheduleReminder',
      })
    );

    // Past reminder date should return scheduled: false cleanly instead of pretending success
    const pastReminder: Reminder = { ...reminder, dueDate: '2020-01-01', dueTime: '08:00' };
    const pastOutcome = await bridge.syncReminderNotification(pastReminder, true);
    expect(pastOutcome.scheduled).toBe(false);

    await bridge.syncBedtimeNotification(true, '22:30', true);
    expect(nativeMocks.notifSchedule).toHaveBeenCalledTimes(1);
  });

  it('uses local calendar/time values and rejects invalid reminder dates', async () => {
    const { parseReminderTriggerDate } = await import('../services/reminderNotificationBridge');
    const now = new Date(2027, 0, 14, 12, 0, 0);
    const trigger = parseReminderTriggerDate('2027-01-15', '15:05', now);

    expect(trigger?.getFullYear()).toBe(2027);
    expect(trigger?.getMonth()).toBe(0);
    expect(trigger?.getDate()).toBe(15);
    expect(trigger?.getHours()).toBe(15);
    expect(trigger?.getMinutes()).toBe(5);
    expect(parseReminderTriggerDate('2027-02-31', '15:05', now)).toBeNull();
    expect(parseReminderTriggerDate('2027-01-15', '24:00', now)).toBeNull();
  });

  it('Batch 2: checks mic permission, invokes Android SpeechRecognizer and neural TTS adapter', async () => {
    const voiceBridge = await import('../services/voiceBridge');
    const voiceEngine = await import('../services/voiceEngine');

    const started = await voiceBridge.startNativeVoiceRecognition('ta-IN');
    expect(started).toEqual({ started: true });
    expect(nativeMocks.pluginCalls).toContainEqual({
      method: 'startListening',
      args: { language: 'ta-IN' },
    });

    await voiceBridge.stopNativeVoiceRecognition();
    expect(nativeMocks.pluginCalls).toContainEqual({ method: 'stopListening', args: null });

    const neuralSpy = vi.fn(async () => true);
    voiceEngine.setNeuralTtsProvider({ name: 'test-neural', synthesizeAndPlay: neuralSpy });
    const spokenResult = await voiceEngine.speakText({
      text: 'வணக்கம்',
      bcp47Lang: 'ta-IN',
      personality: 'friendly',
      tone: 'soft',
      energy: 'medium',
      volumePercent: 80,
    });
    expect(neuralSpy).toHaveBeenCalledTimes(1);
    expect(spokenResult).toBe('spoken');
    voiceEngine.setNeuralTtsProvider(null);

    vi.stubEnv('VITE_ENABLE_NEURAL_TTS', 'false');
    const notice = voiceEngine.getLanguageVoiceNotice('ta-IN', 'Tamil');
    expect(notice).toMatch(/Tamil/i);
    vi.unstubAllEnvs();
  });
});
