import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Reminder } from '../types/mimo';
import {
  cancelNativeReminderAlarm,
  isNativeAndroid,
  scheduleNativeReminderAlarm,
} from './alarmEngine';

const BEDTIME_NOTIFICATION_KEY = 'mimo_bedtime_reminder';

export interface ReminderScheduleResult {
  scheduled: boolean;
  nativeDelivered: boolean;
  reason?: string;
}

export function hashNotificationId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Positive 31-bit integer in [1, 2_147_483_647]
  return (hash >>> 1) || 1;
}

export function parseReminderTriggerDate(dueDate: string, dueTime: string, now = new Date()): Date | null {
  const [y, m, d] = dueDate.split('-').map(Number);
  const [hh, mm] = dueTime.split(':').map(Number);
  if (
    !y ||
    !m ||
    !d ||
    Number.isNaN(hh) ||
    Number.isNaN(mm) ||
    m < 1 ||
    m > 12 ||
    d < 1 ||
    d > 31 ||
    hh < 0 ||
    hh > 23 ||
    mm < 0 ||
    mm > 59
  ) {
    return null;
  }
  const triggerAt = new Date(y, m - 1, d, hh, mm, 0, 0);
  if (triggerAt.getFullYear() !== y || triggerAt.getMonth() !== m - 1 || triggerAt.getDate() !== d) return null;
  if (triggerAt.getTime() <= now.getTime()) return null;
  return triggerAt;
}

export async function syncReminderNotification(
  reminder: Reminder,
  notificationsEnabled: boolean
): Promise<ReminderScheduleResult> {
  if (!Capacitor.isNativePlatform()) {
    return { scheduled: true, nativeDelivered: false };
  }

  const notifId = hashNotificationId(`rem:${reminder.id}`);

  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] }).catch(() => undefined);
    await cancelNativeReminderAlarm(reminder.id);

    if (!notificationsEnabled || reminder.completed) {
      return { scheduled: true, nativeDelivered: false };
    }

    const triggerAt = parseReminderTriggerDate(reminder.dueDate, reminder.dueTime);
    if (!triggerAt) {
      return {
        scheduled: false,
        nativeDelivered: false,
        reason: 'Reminder date/time has already passed or is invalid.',
      };
    }

    if (isNativeAndroid()) {
      const nativeRes = await scheduleNativeReminderAlarm({
        id: reminder.id,
        title: reminder.title,
        description: reminder.description || '',
        dueDate: reminder.dueDate,
        dueTime: reminder.dueTime,
        repeatRule: reminder.repeatRule,
        triggerAtMillis: triggerAt.getTime(),
      });
      if (!nativeRes.scheduled) {
        return {
          scheduled: false,
          nativeDelivered: false,
          reason: nativeRes.reason ?? 'Could not schedule Android notification.',
        };
      }
      return { scheduled: true, nativeDelivered: true };
    }

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: reminder.title,
          body: reminder.description || `MIMO Reminder due now`,
          schedule: { at: triggerAt, allowWhileIdle: true },
          extra: { reminderId: reminder.id },
        },
      ],
    });
    return { scheduled: true, nativeDelivered: true };
  } catch (err) {
    return {
      scheduled: false,
      nativeDelivered: false,
      reason: err instanceof Error ? err.message : 'Notification scheduling failed.',
    };
  }
}

export async function cancelReminderNotification(reminderId: string): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  try {
    await cancelNativeReminderAlarm(reminderId);
    await LocalNotifications.cancel({
      notifications: [{ id: hashNotificationId(`rem:${reminderId}`) }],
    });
  } catch {
    // ignore
  }
}

export async function syncAllReminderNotifications(
  reminders: Reminder[],
  notificationsEnabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await Promise.all(reminders.map((r) => syncReminderNotification(r, notificationsEnabled)));
}

export async function syncBedtimeNotification(
  enabled: boolean,
  hhmm: string,
  notificationsEnabled: boolean
): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  const notifId = hashNotificationId(BEDTIME_NOTIFICATION_KEY);

  try {
    await LocalNotifications.cancel({ notifications: [{ id: notifId }] });
    if (!enabled || !notificationsEnabled) return;

    const [hh, mm] = hhmm.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return;

    const now = new Date();
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0);
    if (at.getTime() <= now.getTime()) at.setDate(at.getDate() + 1);

    await LocalNotifications.schedule({
      notifications: [
        {
          id: notifId,
          title: 'MIMO Bedtime Reminder',
          body: 'Time to wind down with Mimi for a restful night.',
          schedule: { at, every: 'day', allowWhileIdle: true },
        },
      ],
    });
  } catch {
    // ignore
  }
}
