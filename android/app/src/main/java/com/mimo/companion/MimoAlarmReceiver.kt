package com.mimo.companion

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.core.app.NotificationCompat
import java.util.Locale

class MimoAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: ACTION_RING
        if (action == ACTION_REMINDER_RING || action == ACTION_REMINDER_DONE || action == ACTION_REMINDER_SNOOZE) {
            val reminderId = intent.getStringExtra("reminder_id") ?: return
            when (action) {
                ACTION_REMINDER_DONE -> handleReminderDone(context, reminderId)
                ACTION_REMINDER_SNOOZE -> handleReminderSnooze(context, intent, reminderId)
                else -> handleReminderRing(context, intent, reminderId)
            }
            return
        }

        val alarmId = intent.getStringExtra("alarm_id") ?: return

        when (action) {
            ACTION_DISMISS -> {
                MimoAlarmPlugin.dismissInternal(context, alarmId)
                return
            }
            ACTION_SNOOZE_5 -> {
                handleNativeSnooze(context, alarmId, 5)
                return
            }
            ACTION_SNOOZE_10 -> {
                handleNativeSnooze(context, alarmId, 10)
                return
            }
            else -> handleRing(context, intent, alarmId)
        }
    }

    private fun handleRing(context: Context, intent: Intent, alarmId: String) {
        val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mimo:AlarmWakeLock")
        wakeLock.acquire(10_000L)

        try {
            val alarmObj = MimoAlarmPlugin.getStoredAlarm(context, alarmId)
            val label = intent.getStringExtra("alarm_label")
                ?: alarmObj?.optString("label", "Morning Routine")
                ?: "Morning Routine"
            val isSnoozeFire = intent.getBooleanExtra("is_snooze", false)

            // Check skipNextDate on scheduled non-snooze triggers
            if (!isSnoozeFire && alarmObj != null) {
                val skipNextDate = alarmObj.optString("skipNextDate", "")
                val cal = java.util.Calendar.getInstance()
                val todayStr = String.format(
                    Locale.US,
                    "%04d-%02d-%02d",
                    cal.get(java.util.Calendar.YEAR),
                    cal.get(java.util.Calendar.MONTH) + 1,
                    cal.get(java.util.Calendar.DAY_OF_MONTH)
                )
                if (skipNextDate.isNotEmpty() && skipNextDate == todayStr) {
                    alarmObj.remove("skipNextDate")
                    val nextAt = MimoAlarmPlugin.computeNextTriggerMillis(alarmObj, System.currentTimeMillis() + 60_000L)
                    if (nextAt != null) {
                        alarmObj.put("triggerAtMillis", nextAt)
                        context.getSharedPreferences(MimoAlarmPlugin.PREFS_ALARMS, Context.MODE_PRIVATE)
                            .edit()
                            .putString(alarmId, alarmObj.toString())
                            .apply()
                        MimoAlarmPlugin.scheduleInternal(
                            context,
                            alarmId,
                            label,
                            alarmObj.optString("voiceStyle", "gentle"),
                            nextAt,
                            isSnooze = false
                        )
                    }
                    return
                }
            }

            val snoozeCount = MimoAlarmPlugin.getStoredSnoozeCount(context, alarmId)
            val isLimitReached = snoozeCount >= MimoAlarmPlugin.MAX_SNOOZES

            postAlarmNotification(context, alarmId, label, snoozeCount, isLimitReached)
            val soundEnabled = alarmObj?.optBoolean("soundEnabled", true) != false
            if (soundEnabled) startAlarmRingtone(context)

            val spokenLanguage = alarmObj?.optString("spokenLanguage", "en-US") ?: "en-US"
            val speechRate = alarmObj?.optDouble("speechRate", 0.96)?.toFloat() ?: 0.96f
            val speechPitch = alarmObj?.optDouble("speechPitch", 1.15)?.toFloat() ?: 1.15f
            val speechVolume = alarmObj?.optDouble("speechVolume", 1.0)?.toFloat() ?: 1.0f
            val customWakeMessage = alarmObj?.optString("wakeMessage", "") ?: ""

            val spokenText = if (isLimitReached) {
                "No more snoozes! This is your last wake-up. Time to get up!"
            } else if (customWakeMessage.isNotBlank()) {
                customWakeMessage
            } else {
                val hour = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY)
                val timeGreeting = when {
                    hour in 5..11 -> "Good morning"
                    hour in 12..16 -> "Good afternoon"
                    hour in 17..20 -> "Good evening"
                    else -> "Good night"
                }
                "$timeGreeting! It's time to wake up for $label. How are you feeling today?"
            }
            // Give the short alert a moment to play before the alarm-stream voice.
            scheduleFallbackSpeech(Runnable {
                speakNativeFallback(context, alarmId, spokenText, spokenLanguage, speechRate, speechPitch, speechVolume)
            }, 1800L)

            // Notify foreground WebView if active
            val launchNotify = Intent().apply {
                putExtra("triggered_alarm_id", alarmId)
                putExtra("triggered_action", "ring")
                putExtra("snooze_count", snoozeCount)
            }
            MimoAlarmPlugin.handleLaunchIntent(launchNotify)
        } finally {
            if (wakeLock.isHeld) wakeLock.release()
        }
    }

    private fun handleNativeSnooze(context: Context, alarmId: String, minutes: Int) {
        val currentCount = MimoAlarmPlugin.getStoredSnoozeCount(context, alarmId)
        val alarmObj = MimoAlarmPlugin.getStoredAlarm(context, alarmId)
        val label = alarmObj?.optString("label", "Morning Routine") ?: "Morning Routine"
        val voiceStyle = alarmObj?.optString("voiceStyle", "gentle") ?: "gentle"

        if (currentCount >= MimoAlarmPlugin.MAX_SNOOZES) {
            // Strictly block 4th snooze and re-alert in strict mode
            val spokenLanguage = alarmObj?.optString("spokenLanguage", "en-US") ?: "en-US"
            val speechVolume = alarmObj?.optDouble("speechVolume", 1.0)?.toFloat() ?: 1.0f
            postAlarmNotification(context, alarmId, label, MimoAlarmPlugin.MAX_SNOOZES, isLimitReached = true)
            speakNativeFallback(context, alarmId, "No more snoozes! Time to get up now.", spokenLanguage, 1.05f, 0.86f, speechVolume)
            return
        }

        stopAudioAndTts()
        val nextCount = currentCount + 1
        val snoozeEndAt = System.currentTimeMillis() + minutes * 60_000L
        MimoAlarmPlugin.saveSnoozeState(context, alarmId, nextCount, snoozeEndAt)
        MimoAlarmPlugin.scheduleInternal(context, alarmId, label, voiceStyle, snoozeEndAt, isSnooze = true)

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        ensureChannel(manager)
        val dismissIntent = Intent(context, MimoAlarmReceiver::class.java).apply {
            action = ACTION_DISMISS
            putExtra("alarm_id", alarmId)
        }
        val dismissPi = PendingIntent.getBroadcast(
            context,
            ("dismiss_$alarmId").hashCode(),
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val snoozeBanner = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle("MIMO Snoozed ($nextCount of ${MimoAlarmPlugin.MAX_SNOOZES})")
            .setContentText(
                if (nextCount >= MimoAlarmPlugin.MAX_SNOOZES)
                    "Last snooze ($minutes min). Next ring requires wake-up."
                else
                    "Snoozing $label for $minutes minutes."
            )
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .addAction(0, "I'm awake", dismissPi)
            .setAutoCancel(true)
            .build()
        manager.notify(alarmId.hashCode(), snoozeBanner)
    }

    private fun postAlarmNotification(
        context: Context,
        alarmId: String,
        label: String,
        snoozeCount: Int,
        isLimitReached: Boolean
    ) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        ensureChannel(manager)

        val launchIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
            putExtra("triggered_alarm_id", alarmId)
            putExtra("triggered_action", "ring")
            putExtra("snooze_count", snoozeCount)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val contentPending = PendingIntent.getActivity(
            context,
            alarmId.hashCode(),
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val dismissIntent = Intent(context, MimoAlarmReceiver::class.java).apply {
            action = ACTION_DISMISS
            putExtra("alarm_id", alarmId)
        }
        val dismissPi = PendingIntent.getBroadcast(
            context,
            ("dismiss_$alarmId").hashCode(),
            dismissIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setContentTitle(
                if (isLimitReached) "MIMO Strict Wake-Up: $label" else "MIMO Alarm: $label"
            )
            .setContentText(
                if (isLimitReached)
                    "No more snoozes, time to get up!"
                else
                    "Mimi is waking you up! Tap to open."
            )
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setFullScreenIntent(contentPending, true)
            .setOngoing(true)
            .setAutoCancel(false)
            .addAction(0, "I'm awake", dismissPi)

        if (!isLimitReached) {
            val snoozeIntent = Intent(context, MimoAlarmReceiver::class.java).apply {
                action = ACTION_SNOOZE_5
                putExtra("alarm_id", alarmId)
            }
            val snoozePi = PendingIntent.getBroadcast(
                context,
                ("snooze5_$alarmId").hashCode(),
                snoozeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, "Snooze 5 min", snoozePi)
        }

        manager.notify(alarmId.hashCode(), builder.build())
    }

    private fun ensureChannel(manager: NotificationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "MIMO Wake-up Alarms",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "High-priority Mimi voice wake-up alarms"
                setSound(null, null)
            }
            manager.createNotificationChannel(channel)
        }
    }

    private fun startAlarmRingtone(context: Context) {
        runCatching {
            activeRingtone?.stop()
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            val ringtone = RingtoneManager.getRingtone(context.applicationContext, uri)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                ringtone?.audioAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                ringtone?.isLooping = false
                ringtone?.volume = 0.45f
            }
            ringtone?.play()
            activeRingtone = ringtone
        }
    }

    private fun speakNativeFallback(
        context: Context,
        alarmId: String,
        text: String,
        spokenLanguage: String = "en-US",
        speechRate: Float = 0.96f,
        speechPitch: Float = 1.15f,
        speechVolume: Float = 1.0f
    ) {
        activeTts?.stop()
        activeTts?.shutdown()
        runCatching { activeRingtone?.stop() }
        activeRingtone = null
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val alarmSpeechAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()

        var focusRequest: AudioFocusRequest? = null
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(alarmSpeechAttrs)
                .setOnAudioFocusChangeListener {}
                .build()
            audioManager.requestAudioFocus(focusRequest)
        } else {
            @Suppress("DEPRECATION")
            audioManager.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
        }
        activeFocusRequest = focusRequest
        activeAudioManager = audioManager

        var localTts: TextToSpeech? = null
        localTts = TextToSpeech(context.applicationContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    localTts?.setAudioAttributes(alarmSpeechAttrs)
                }
                val requested = Locale.forLanguageTag(spokenLanguage)
                val langStatus = localTts?.setLanguage(requested) ?: TextToSpeech.LANG_NOT_SUPPORTED
                if (langStatus < TextToSpeech.LANG_AVAILABLE && requested.language.isNotBlank()) {
                    localTts?.setLanguage(Locale(requested.language))
                }
                localTts?.setSpeechRate(speechRate.coerceIn(0.65f, 1.4f))
                localTts?.setPitch(speechPitch.coerceIn(0.65f, 1.5f))
                localTts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        // Keep alarm audio focus active while TTS is speaking.
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        abandonAlarmFocus()
                    }

                    override fun onError(utteranceId: String?, errorCode: Int) {
                        abandonAlarmFocus()
                    }

                    override fun onDone(utteranceId: String?) {
                        abandonAlarmFocus()
                    }

                    override fun onStop(utteranceId: String?, interrupted: Boolean) {
                        abandonAlarmFocus()
                    }
                })
                val params = Bundle().apply {
                    putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, speechVolume.coerceIn(0f, 1f))
                }
                localTts?.speak(
                    text,
                    TextToSpeech.QUEUE_FLUSH,
                    params,
                    "mimo_alarm_$alarmId"
                )
            }
        }
        activeTts = localTts
    }

    private fun handleReminderRing(context: Context, intent: Intent, reminderId: String) {
        val powerManager = context.getSystemService(Context.POWER_SERVICE) as PowerManager
        val wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mimo:ReminderWakeLock")
        wakeLock.acquire(5_000L)
        try {
            val stored = MimoAlarmPlugin.getStoredReminder(context, reminderId)
            val title = intent.getStringExtra("reminder_title")
                ?: stored?.optString("title", "MIMO Reminder")
                ?: "MIMO Reminder"
            val description = intent.getStringExtra("reminder_description")
                ?: stored?.optString("description", "")
                ?: ""

            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            ensureReminderChannel(manager)

            val openIntent = context.packageManager.getLaunchIntentForPackage(context.packageName)?.apply {
                putExtra("triggered_reminder_id", reminderId)
                putExtra("triggered_reminder_action", "open")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            val openPi = PendingIntent.getActivity(
                context,
                ("open_rem_$reminderId").hashCode(),
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val doneIntent = Intent(context, MimoAlarmReceiver::class.java).apply {
                action = ACTION_REMINDER_DONE
                putExtra("reminder_id", reminderId)
            }
            val donePi = PendingIntent.getBroadcast(
                context,
                ("done_rem_$reminderId").hashCode(),
                doneIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val snoozeIntent = Intent(context, MimoAlarmReceiver::class.java).apply {
                action = ACTION_REMINDER_SNOOZE
                putExtra("reminder_id", reminderId)
                putExtra("reminder_title", title)
                putExtra("reminder_description", description)
            }
            val snoozePi = PendingIntent.getBroadcast(
                context,
                ("snooze_rem_$reminderId").hashCode(),
                snoozeIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notif = NotificationCompat.Builder(context, REMINDER_CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_popup_reminder)
                .setContentTitle(title)
                .setContentText(if (description.isNotBlank()) description else "MIMO Reminder due now")
                .setStyle(NotificationCompat.BigTextStyle().bigText(if (description.isNotBlank()) description else title))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_REMINDER)
                .setContentIntent(openPi)
                .setAutoCancel(true)
                .addAction(0, "Done", donePi)
                .addAction(0, "Snooze 10m", snoozePi)
                .build()

            manager.notify(("rem_$reminderId").hashCode(), notif)
        } finally {
            if (wakeLock.isHeld) wakeLock.release()
        }
    }

    private fun handleReminderDone(context: Context, reminderId: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.cancel(("rem_$reminderId").hashCode())
        MimoAlarmPlugin.cancelReminderPendingIntents(context, reminderId)
        context.getSharedPreferences(MimoAlarmPlugin.PREFS_REMINDERS, Context.MODE_PRIVATE)
            .edit()
            .remove(reminderId)
            .apply()
        MimoAlarmPlugin.recordReminderAction(context, reminderId, "done", 0L)
    }

    private fun handleReminderSnooze(context: Context, intent: Intent, reminderId: String) {
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.cancel(("rem_$reminderId").hashCode())
        val stored = MimoAlarmPlugin.getStoredReminder(context, reminderId)
        val title = intent.getStringExtra("reminder_title")
            ?: stored?.optString("title", "MIMO Reminder")
            ?: "MIMO Reminder"
        val description = intent.getStringExtra("reminder_description")
            ?: stored?.optString("description", "")
            ?: ""

        val snoozeUntil = System.currentTimeMillis() + 10 * 60_000L
        MimoAlarmPlugin.cancelReminderPendingIntents(context, reminderId)
        MimoAlarmPlugin.scheduleReminderInternal(context, reminderId, title, description, snoozeUntil)

        val cal = java.util.Calendar.getInstance().apply { timeInMillis = snoozeUntil }
        val newDueDate = String.format(
            Locale.US,
            "%04d-%02d-%02d",
            cal.get(java.util.Calendar.YEAR),
            cal.get(java.util.Calendar.MONTH) + 1,
            cal.get(java.util.Calendar.DAY_OF_MONTH)
        )
        val newDueTime = String.format(
            Locale.US,
            "%02d:%02d",
            cal.get(java.util.Calendar.HOUR_OF_DAY),
            cal.get(java.util.Calendar.MINUTE)
        )
        if (stored != null) {
            stored.put("dueDate", newDueDate)
            stored.put("dueTime", newDueTime)
            stored.put("triggerAtMillis", snoozeUntil)
            context.getSharedPreferences(MimoAlarmPlugin.PREFS_REMINDERS, Context.MODE_PRIVATE)
                .edit()
                .putString(reminderId, stored.toString())
                .apply()
        }
        MimoAlarmPlugin.recordReminderAction(context, reminderId, "snooze", snoozeUntil)
    }

    private fun ensureReminderChannel(manager: NotificationManager) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                REMINDER_CHANNEL_ID,
                "MIMO Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Scheduled MIMO task and habit reminders"
            }
            manager.createNotificationChannel(channel)
        }
    }

    companion object {
        const val CHANNEL_ID = "mimo_alarm_channel_voice"
        const val REMINDER_CHANNEL_ID = "mimo_reminders_channel"
        const val ACTION_RING = "com.mimo.companion.ACTION_RING"
        const val ACTION_DISMISS = "com.mimo.companion.ACTION_DISMISS"
        const val ACTION_SNOOZE_5 = "com.mimo.companion.ACTION_SNOOZE_5"
        const val ACTION_SNOOZE_10 = "com.mimo.companion.ACTION_SNOOZE_10"
        const val ACTION_REMINDER_RING = "com.mimo.companion.ACTION_REMINDER_RING"
        const val ACTION_REMINDER_DONE = "com.mimo.companion.ACTION_REMINDER_DONE"
        const val ACTION_REMINDER_SNOOZE = "com.mimo.companion.ACTION_REMINDER_SNOOZE"

        @Volatile
        private var activeRingtone: Ringtone? = null

        @Volatile
        private var activeTts: TextToSpeech? = null

        @Volatile
        private var activeFocusRequest: AudioFocusRequest? = null

        @Volatile
        private var activeAudioManager: AudioManager? = null

        private val audioHandler = Handler(Looper.getMainLooper())

        @Volatile
        private var pendingFallbackSpeech: Runnable? = null

        fun scheduleFallbackSpeech(runnable: Runnable, delayMillis: Long) {
            pendingFallbackSpeech?.let { audioHandler.removeCallbacks(it) }
            pendingFallbackSpeech = runnable
            audioHandler.postDelayed(runnable, delayMillis)
        }

        fun abandonAlarmFocus() {
            runCatching {
                val mgr = activeAudioManager
                val req = activeFocusRequest
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && mgr != null && req != null) {
                    mgr.abandonAudioFocusRequest(req)
                }
            }
            activeFocusRequest = null
            activeAudioManager = null
        }

        fun stopAudioAndTts() {
            pendingFallbackSpeech?.let { audioHandler.removeCallbacks(it) }
            pendingFallbackSpeech = null
            runCatching { activeRingtone?.stop() }
            activeRingtone = null
            runCatching {
                activeTts?.stop()
                activeTts?.shutdown()
            }
            activeTts = null
            abandonAlarmFocus()
        }
    }
}
