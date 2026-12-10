import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { Alarm } from '../types/mimo';

export const MAX_SNOOZES = 3;

export interface NativeAlarmTriggeredPayload {
  alarmId: string;
  action: 'ring' | 'snooze' | 'dismiss';
  snoozeCount: number;
}

export interface NativeAlarmScheduleMeta {
  spokenLanguage?: string;
  speechRate?: number;
  speechPitch?: number;
  speechVolume?: number;
  soundEnabled?: boolean;
  wakeMessage?: string;
}

export interface NativeReminderActionPayload {
  reminderId: string;
  action: 'open' | 'done' | 'snooze';
  snoozeUntilMillis?: number;
}

interface MimoAlarmPluginInterface {
  scheduleExactAlarm(options: {
    id: string;
    hour: number;
    minute: number;
    alarmDate?: string | null;
    label: string;
    repeatDays: number[];
    voiceStyle: string;
    skipNextDate?: string | null;
    snoozeCount?: number;
    triggerAtMillis: number;
    spokenLanguage?: string;
    speechRate?: number;
    speechPitch?: number;
    speechVolume?: number;
    soundEnabled?: boolean;
    wakeMessage?: string;
  }): Promise<{ scheduled: boolean }>;
  scheduleSnooze(options: {
    id: string;
    snoozeMinutes: 5 | 10;
    snoozeCount: number;
    triggerAtMillis: number;
  }): Promise<{ allowed: boolean; snoozeCount: number }>;
  dismissAlarm(options: { id: string }): Promise<{ dismissed: boolean }>;
  cancelExactAlarm(options: { id: string }): Promise<{ cancelled: boolean }>;
  scheduleReminder(options: {
    id: string;
    title: string;
    description: string;
    dueDate: string;
    dueTime: string;
    repeatRule: string;
    triggerAtMillis: number;
  }): Promise<{ scheduled: boolean; exact?: boolean }>;
  cancelReminder(options: { id: string }): Promise<{ cancelled: boolean }>;
  getPendingReminderActions(): Promise<{ actions: NativeReminderActionPayload[] }>;
  speakNative(options: {
    text: string;
    lang: string;
    rate?: number;
    pitch?: number;
    alarmAudio?: boolean;
    volume?: number;
  }): Promise<void>;
  getAvailableTtsLanguages(): Promise<{ languages: string[]; missingDataLanguages?: string[] }>;
  openTtsSettings(): Promise<void>;
  stopNativeSpeech(): Promise<void>;
  canScheduleExactAlarms(): Promise<{ granted: boolean }>;
  requestExactAlarmPermission(): Promise<void>;
  checkNotificationPermission(): Promise<{ granted: boolean }>;
  requestNotificationPermission(): Promise<{ granted: boolean }>;
  getPendingTriggeredAlarm(): Promise<Partial<NativeAlarmTriggeredPayload>>;
  addListener(
    eventName: 'alarmTriggered',
    listenerFunc: (data: NativeAlarmTriggeredPayload) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'reminderAction',
    listenerFunc: (data: NativeReminderActionPayload) => void
  ): Promise<PluginListenerHandle>;
}

const MimoAlarmPlugin = registerPlugin<MimoAlarmPluginInterface>('MimoAlarm');

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export function formatTime12h(hour: number, minute: number): { time: string; period: 'AM' | 'PM' } {
  const period: 'AM' | 'PM' = hour >= 12 ? 'PM' : 'AM';
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return {
    time: `${h12}:${String(minute).padStart(2, '0')}`,
    period,
  };
}

export function formatRepeatDays(days: number[]): string {
  if (!days || days.length === 0) return 'Once';
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Daily';
  if (sorted.join(',') === '1,2,3,4,5') return 'Mon – Fri';
  if (sorted.join(',') === '6,7') return 'Sat – Sun';
  const names = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return sorted.map((d) => names[d] || '').filter(Boolean).join(', ');
}

export function formatLocalYmd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatNextAlarmDateTime(nextAt: Date, locale?: string): string {
  const datePart = nextAt.toLocaleDateString(locale || undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timeParts = formatTime12h(nextAt.getHours(), nextAt.getMinutes());
  return `${datePart} · ${timeParts.time} ${timeParts.period}`;
}

export function getNextAlarmOccurrence(alarm: Alarm, now = new Date()): Date | null {
  if (!alarm.enabled) return null;

  let selectedAlarmDate: Date | null = null;
  if (alarm.alarmDate) {
    const [year, month, day] = alarm.alarmDate.split('-').map(Number);
    const selectedDate = new Date(year, month - 1, day, alarm.hour, alarm.minute, 0, 0);
    if (
      Number.isFinite(selectedDate.getTime()) &&
      formatLocalYmd(selectedDate) === alarm.alarmDate &&
      selectedDate.getTime() > now.getTime()
    ) {
      if (alarm.skipNextDate !== alarm.alarmDate) return selectedDate;
      selectedAlarmDate = new Date(year, month - 1, day, 0, 0, 0, 0);
    }
  }

  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);

  for (let offset = 0; offset <= 14; offset++) {
    const candidate = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, alarm.hour, alarm.minute, 0, 0);

    if (candidate.getTime() <= now.getTime()) continue;

    const dateStr = formatLocalYmd(candidate);
    if (selectedAlarmDate && candidate.getTime() < selectedAlarmDate.getTime()) continue;
    if (alarm.skipNextDate && alarm.skipNextDate === dateStr) continue;

    // JS getDay(): 0=Sun .. 6=Sat -> map to 1=Mon .. 7=Sun
    const jsDay = candidate.getDay();
    const isoDay = jsDay === 0 ? 7 : jsDay;
    if (alarm.repeatDays.length === 0 || alarm.repeatDays.includes(isoDay)) {
      return candidate;
    }
  }
  return null;
}

export function getSortedUpcomingAlarms(alarms: Alarm[], now = new Date()): Array<{ alarm: Alarm; nextAt: Date }> {
  return alarms
    .map((alarm) => ({ alarm, nextAt: getNextAlarmOccurrence(alarm, now) }))
    .filter((item): item is { alarm: Alarm; nextAt: Date } => item.nextAt !== null)
    .sort((a, b) => a.nextAt.getTime() - b.nextAt.getTime());
}

export function canSnooze(snoozeCount: number): boolean {
  return snoozeCount < MAX_SNOOZES;
}

export function performSnooze(currentCount: number, snoozeMinutes: 5 | 10, nowMs = Date.now()) {
  if (!canSnooze(currentCount)) {
    return {
      allowed: false as const,
      nextCount: currentCount,
      isLimitReached: true,
      snoozeEndAt: null,
    };
  }
  const nextCount = currentCount + 1;
  return {
    allowed: true as const,
    nextCount,
    isLimitReached: nextCount >= MAX_SNOOZES,
    snoozeEndAt: nowMs + snoozeMinutes * 60 * 1000,
  };
}

export async function syncAlarmWithDeviceScheduler(
  alarm: Alarm,
  meta?: NativeAlarmScheduleMeta
): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    if (!alarm.enabled) {
      await MimoAlarmPlugin.cancelExactAlarm({ id: alarm.id });
      return;
    }
    const nextAt = getNextAlarmOccurrence(alarm);
    if (!nextAt) {
      await MimoAlarmPlugin.cancelExactAlarm({ id: alarm.id });
      return;
    }
    await MimoAlarmPlugin.scheduleExactAlarm({
      id: alarm.id,
      hour: alarm.hour,
      minute: alarm.minute,
      alarmDate: alarm.alarmDate,
      label: alarm.label,
      repeatDays: alarm.repeatDays,
      voiceStyle: alarm.voiceStyle,
      skipNextDate: alarm.skipNextDate,
      snoozeCount: alarm.snoozeCount,
      triggerAtMillis: nextAt.getTime(),
      spokenLanguage: meta?.spokenLanguage,
      speechRate: meta?.speechRate,
      speechPitch: meta?.speechPitch,
      speechVolume: meta?.speechVolume,
      soundEnabled: meta?.soundEnabled,
      wakeMessage: meta?.wakeMessage,
    });
  } catch {
    // Graceful no-op in web or when native permission pending
  }
}

export async function syncAllAlarmsWithDeviceScheduler(
  alarms: Alarm[],
  metaResolver?: (alarm: Alarm) => NativeAlarmScheduleMeta
): Promise<void> {
  if (!isNativeAndroid()) return;
  await Promise.all(
    alarms.map((alarm) => syncAlarmWithDeviceScheduler(alarm, metaResolver ? metaResolver(alarm) : undefined))
  );
}

export async function speakNativeVoice(
  text: string,
  lang: string,
  rate?: number,
  pitch?: number,
  alarmAudio = false,
  volume = 1
): Promise<boolean> {
  if (!isNativeAndroid()) return false;
  try {
    await MimoAlarmPlugin.speakNative({ text, lang, rate, pitch, alarmAudio, volume });
    return true;
  } catch {
    return false;
  }
}

export async function getNativeTtsLanguages(): Promise<string[]> {
  if (!isNativeAndroid()) return [];
  const result = await MimoAlarmPlugin.getAvailableTtsLanguages();
  return result.languages;
}

export async function getNativeTtsLanguageDiagnostics(): Promise<{
  installed: string[];
  missingData: string[];
}> {
  if (!isNativeAndroid()) return { installed: [], missingData: [] };
  try {
    const result = await MimoAlarmPlugin.getAvailableTtsLanguages();
    return {
      installed: result.languages ?? [],
      missingData: result.missingDataLanguages ?? [],
    };
  } catch {
    return { installed: [], missingData: [] };
  }
}

export async function openNativeTtsSettings(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MimoAlarmPlugin.openTtsSettings();
  } catch {
    // ignore
  }
}

export async function scheduleNativeReminderAlarm(options: {
  id: string;
  title: string;
  description: string;
  dueDate: string;
  dueTime: string;
  repeatRule: string;
  triggerAtMillis: number;
}): Promise<{ scheduled: boolean; reason?: string }> {
  if (!isNativeAndroid()) return { scheduled: false, reason: 'Not running on Android native.' };
  try {
    let notif = await MimoAlarmPlugin.checkNotificationPermission();
    if (!notif.granted) {
      notif = await MimoAlarmPlugin.requestNotificationPermission();
    }
    if (!notif.granted) {
      return { scheduled: false, reason: 'Notification permission is denied on Android.' };
    }
    const res = await MimoAlarmPlugin.scheduleReminder(options);
    return { scheduled: Boolean(res.scheduled) };
  } catch (err) {
    return {
      scheduled: false,
      reason: err instanceof Error ? err.message : 'Android could not schedule reminder notification.',
    };
  }
}

export async function cancelNativeReminderAlarm(id: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MimoAlarmPlugin.cancelReminder({ id });
  } catch {
    // ignore
  }
}

export async function getPendingNativeReminderActions(): Promise<NativeReminderActionPayload[]> {
  if (!isNativeAndroid()) return [];
  try {
    const res = await MimoAlarmPlugin.getPendingReminderActions();
    return Array.isArray(res?.actions) ? res.actions : [];
  } catch {
    return [];
  }
}

export async function subscribeNativeReminderActions(
  handler: (payload: NativeReminderActionPayload) => void
): Promise<() => void> {
  if (!isNativeAndroid()) return () => {};
  try {
    const handle = await MimoAlarmPlugin.addListener('reminderAction', handler);
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}

export async function stopNativeAlarmAudio(): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MimoAlarmPlugin.stopNativeSpeech();
  } catch {
    // ignore
  }
}

export async function syncSnoozeWithDeviceScheduler(
  alarmId: string,
  snoozeCount: number,
  snoozeMinutes: 5 | 10,
  triggerAtMillis: number
): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MimoAlarmPlugin.scheduleSnooze({
      id: alarmId,
      snoozeMinutes,
      snoozeCount,
      triggerAtMillis,
    });
  } catch {
    // ignore if permission not granted
  }
}

export async function dismissDeviceAlarm(alarmId: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MimoAlarmPlugin.dismissAlarm({ id: alarmId });
  } catch {
    // ignore
  }
}

export async function cancelDeviceAlarm(alarmId: string): Promise<void> {
  if (!isNativeAndroid()) return;
  try {
    await MimoAlarmPlugin.cancelExactAlarm({ id: alarmId });
  } catch {
    // ignore
  }
}

export async function requestAndroidAlarmPermissions(): Promise<{
  exactAlarm: boolean;
  notifications: boolean;
}> {
  if (!isNativeAndroid()) return { exactAlarm: true, notifications: true };
  try {
    const exactRes = await MimoAlarmPlugin.canScheduleExactAlarms();
    if (!exactRes.granted) {
      await MimoAlarmPlugin.requestExactAlarmPermission();
    }
    const notifCheck = await MimoAlarmPlugin.checkNotificationPermission();
    let notifGranted = notifCheck.granted;
    if (!notifGranted) {
      const req = await MimoAlarmPlugin.requestNotificationPermission();
      notifGranted = req.granted;
    }
    return { exactAlarm: exactRes.granted, notifications: notifGranted };
  } catch {
    return { exactAlarm: false, notifications: false };
  }
}

export async function getPendingNativeAlarmLaunch(): Promise<NativeAlarmTriggeredPayload | null> {
  if (!isNativeAndroid()) return null;
  try {
    const res = await MimoAlarmPlugin.getPendingTriggeredAlarm();
    if (res && res.alarmId) {
      return {
        alarmId: res.alarmId,
        action: res.action ?? 'ring',
        snoozeCount: res.snoozeCount ?? 0,
      };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function subscribeNativeAlarmTriggered(
  handler: (payload: NativeAlarmTriggeredPayload) => void
): Promise<() => void> {
  if (!isNativeAndroid()) return () => {};
  try {
    const handle = await MimoAlarmPlugin.addListener('alarmTriggered', handler);
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
