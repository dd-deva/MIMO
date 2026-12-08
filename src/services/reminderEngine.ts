import type { Reminder, ReminderRepeat } from '../types/mimo';
import { formatLocalYmd } from './alarmEngine';

export function isValidReminderDate(dateValue: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function isValidReminderTime(timeValue: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeValue);
}

export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  dt.setDate(dt.getDate() + days);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getNextReminderOccurrence(
  dueDate: string,
  repeatRule: ReminderRepeat,
  todayStr = formatLocalYmd(new Date())
): string | null {
  if (repeatRule === 'never') return null;
  const step = repeatRule === 'daily' ? 1 : 7;
  let next = addDaysToIsoDate(dueDate, step);
  if (dueDate <= todayStr) {
    while (next <= todayStr) {
      next = addDaysToIsoDate(next, step);
    }
  }
  return next;
}

/**
 * Applies completion for a reminder.
 * - Non-recurring reminders toggle completed/completedAt in place.
 * - Recurring ('daily' | 'weekly') reminders advance dueDate to the next occurrence,
 *   keeping completed=false and completedAt=null without duplicating records.
 */
export function applyReminderCompletion(
  reminder: Reminder,
  nowIso = new Date().toISOString(),
  todayStr = formatLocalYmd(new Date(nowIso))
): Reminder {
  if (reminder.repeatRule === 'never') {
    const completed = !reminder.completed;
    return {
      ...reminder,
      completed,
      completedAt: completed ? nowIso : null,
      updatedAt: nowIso,
    };
  }

  const nextDueDate = getNextReminderOccurrence(reminder.dueDate, reminder.repeatRule, todayStr);
  return {
    ...reminder,
    dueDate: nextDueDate ?? reminder.dueDate,
    completed: false,
    completedAt: null,
    updatedAt: nowIso,
  };
}
