package com.mimo.companion

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "MimoAlarm")
class MimoAlarmPlugin : Plugin() {

    @PluginMethod
    fun scheduleExactAlarm(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing alarm id")
            return
        }
        val triggerAtMillis = call.getLong("triggerAtMillis") ?: run {
            call.reject("Missing triggerAtMillis")
            return
        }
        val label = call.getString("label") ?: "Morning Routine"
        val voiceStyle = call.getString("voiceStyle") ?: "gentle"
        val hour = call.getInt("hour") ?: 6
        val minute = call.getInt("minute") ?: 30

        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
            call.reject("SCHEDULE_EXACT_ALARM permission not granted")
            return
        }

        // Persist for BOOT_COMPLETED and TIMEZONE_CHANGED rescheduling
        val prefs = context.getSharedPreferences("mimo_alarms", Context.MODE_PRIVATE)
        val record = JSObject().apply {
            put("id", id)
            put("hour", hour)
            put("minute", minute)
            put("label", label)
            put("voiceStyle", voiceStyle)
            put("triggerAtMillis", triggerAtMillis)
        }
        prefs.edit().putString(id, record.toString()).apply()

        scheduleInternal(context, id, label, voiceStyle, triggerAtMillis)
        call.resolve(JSObject().put("scheduled", true))
    }

    @PluginMethod
    fun cancelExactAlarm(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing alarm id")
            return
        }
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val intent = Intent(context, MimoAlarmReceiver::class.java)
        val pi = PendingIntent.getBroadcast(
            context,
            id.hashCode(),
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        alarmManager.cancel(pi)
        context.getSharedPreferences("mimo_alarms", Context.MODE_PRIVATE).edit().remove(id).apply()
        call.resolve(JSObject().put("cancelled", true))
    }

    @PluginMethod
    fun canScheduleExactAlarms(call: PluginCall) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            alarmManager.canScheduleExactAlarms()
        } else {
            true
        }
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun requestExactAlarmPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                data = Uri.parse("package:${context.packageName}")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        }
        call.resolve()
    }

    companion object {
        fun scheduleInternal(
            context: Context,
            id: String,
            label: String,
            voiceStyle: String,
            triggerAtMillis: Long
        ) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, MimoAlarmReceiver::class.java).apply {
                putExtra("alarm_id", id)
                putExtra("alarm_label", label)
                putExtra("voice_style", voiceStyle)
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                id.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.setAlarmClock(
                AlarmManager.AlarmClockInfo(triggerAtMillis, pendingIntent),
                pendingIntent
            )
        }
    }
}
