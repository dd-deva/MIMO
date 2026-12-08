package com.mimo.companion

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject

class MimoBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (
            action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_TIMEZONE_CHANGED &&
            action != Intent.ACTION_TIME_CHANGED &&
            action != Intent.ACTION_MY_PACKAGE_REPLACED
        ) {
            return
        }

        val now = System.currentTimeMillis()
        val alarmPrefs = context.getSharedPreferences(MimoAlarmPlugin.PREFS_ALARMS, Context.MODE_PRIVATE)
        val editor = alarmPrefs.edit()

        for ((id, raw) in alarmPrefs.all) {
            val jsonStr = raw as? String ?: continue
            runCatching {
                val obj = JSONObject(jsonStr)
                if (!obj.optBoolean("enabled", true)) return@runCatching
                val label = obj.optString("label", "Morning Routine")
                val voiceStyle = obj.optString("voiceStyle", "gentle")
                val nextAt = MimoAlarmPlugin.computeNextTriggerMillis(obj, now) ?: return@runCatching

                obj.put("triggerAtMillis", nextAt)
                editor.putString(id, obj.toString())
                MimoAlarmPlugin.cancelPendingIntents(context, id)
                MimoAlarmPlugin.scheduleInternal(context, id, label, voiceStyle, nextAt, isSnooze = false)
            }
        }
        editor.apply()

        // Also restore any pending snooze timer that survived reboot/time change
        val snoozePrefs = context.getSharedPreferences(MimoAlarmPlugin.PREFS_SNOOZE, Context.MODE_PRIVATE)
        for ((id, raw) in snoozePrefs.all) {
            val jsonStr = raw as? String ?: continue
            runCatching {
                val snoozeObj = JSONObject(jsonStr)
                val snoozeEndAt = snoozeObj.optLong("snoozeEndAt", 0L)
                if (snoozeEndAt <= 0L) return@runCatching
                val alarmObj = MimoAlarmPlugin.getStoredAlarm(context, id)
                val label = alarmObj?.optString("label", "Morning Routine") ?: "Morning Routine"
                val voiceStyle = alarmObj?.optString("voiceStyle", "gentle") ?: "gentle"
                val triggerAt = maxOf(snoozeEndAt, now + 3_000L)
                MimoAlarmPlugin.scheduleInternal(context, id, label, voiceStyle, triggerAt, isSnooze = true)
            }
        }

        // Restore scheduled reminder notifications across reboots, time updates, and timezone changes
        val reminderPrefs = context.getSharedPreferences(MimoAlarmPlugin.PREFS_REMINDERS, Context.MODE_PRIVATE)
        val reminderEditor = reminderPrefs.edit()
        for ((id, raw) in reminderPrefs.all) {
            val jsonStr = raw as? String ?: continue
            runCatching {
                val obj = JSONObject(jsonStr)
                val title = obj.optString("title", "MIMO Reminder")
                val description = obj.optString("description", "")
                val nextAt = MimoAlarmPlugin.computeReminderTriggerMillis(obj, now) ?: return@runCatching
                obj.put("triggerAtMillis", nextAt)
                reminderEditor.putString(id, obj.toString())
                MimoAlarmPlugin.cancelReminderPendingIntents(context, id)
                MimoAlarmPlugin.scheduleReminderInternal(context, id, title, description, nextAt)
            }
        }
        reminderEditor.apply()
    }
}
