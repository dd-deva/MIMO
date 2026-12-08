package com.mimo.companion

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONObject
import java.util.Calendar

class MimoBootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return
        if (
            action != Intent.ACTION_BOOT_COMPLETED &&
            action != Intent.ACTION_TIMEZONE_CHANGED &&
            action != Intent.ACTION_TIME_CHANGED
        ) {
            return
        }

        val prefs = context.getSharedPreferences("mimo_alarms", Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()

        for ((_, raw) in prefs.all) {
            val jsonStr = raw as? String ?: continue
            runCatching {
                val obj = JSONObject(jsonStr)
                val id = obj.getString("id")
                val label = obj.optString("label", "Morning Routine")
                val voiceStyle = obj.optString("voiceStyle", "gentle")
                val hour = obj.getInt("hour")
                val minute = obj.getInt("minute")

                val cal = Calendar.getInstance().apply {
                    set(Calendar.HOUR_OF_DAY, hour)
                    set(Calendar.MINUTE, minute)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                    if (timeInMillis <= now) add(Calendar.DAY_OF_YEAR, 1)
                }

                MimoAlarmPlugin.scheduleInternal(context, id, label, voiceStyle, cal.timeInMillis)
            }
        }
    }
}
