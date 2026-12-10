package com.mimo.companion

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.net.Uri
import android.os.Bundle
import android.os.Build
import android.provider.Settings
import android.speech.tts.TextToSpeech
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import org.json.JSONArray
import org.json.JSONObject
import java.util.Calendar
import java.util.Locale

@CapacitorPlugin(
    name = "MimoAlarm",
    permissions = [
        Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications")
    ]
)
class MimoAlarmPlugin : Plugin() {

    private var tts: TextToSpeech? = null
    private var alarmAudioFocusRequest: AudioFocusRequest? = null
    private var alarmAudioManager: AudioManager? = null

    override fun load() {
        super.load()
        activeInstance = this
    }

    override fun handleOnDestroy() {
        if (activeInstance === this) {
            activeInstance = null
        }
        tts?.stop()
        tts?.shutdown()
        tts = null
        abandonAlarmAudioFocus()
        super.handleOnDestroy()
    }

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
        val alarmDate = call.getString("alarmDate")
        val skipNextDate = call.getString("skipNextDate")
        val snoozeCount = (call.getInt("snoozeCount") ?: 0).coerceIn(0, MAX_SNOOZES)
        val repeatDays = call.getArray("repeatDays") ?: JSArray()
        val spokenLanguage = call.getString("spokenLanguage") ?: "en-US"
        val speechRate = call.getDouble("speechRate") ?: 0.96
        val speechPitch = call.getDouble("speechPitch") ?: 1.15
        val speechVolume = call.getDouble("speechVolume") ?: 1.0
        val soundEnabled = call.getBoolean("soundEnabled") ?: true
        val wakeMessage = call.getString("wakeMessage") ?: ""

        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
            call.reject("SCHEDULE_EXACT_ALARM permission not granted")
            return
        }

        val daysJson = JSONArray()
        for (i in 0 until repeatDays.length()) {
            val day = repeatDays.optInt(i, -1)
            if (day in 1..7) daysJson.put(day)
        }

        val prefs = context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE)
        val record = JSONObject().apply {
            put("id", id)
            put("hour", hour)
            put("minute", minute)
            if (!alarmDate.isNullOrBlank()) {
                put("alarmDate", alarmDate)
            }
            put("label", label)
            put("voiceStyle", voiceStyle)
            put("repeatDays", daysJson)
            put("enabled", true)
            put("snoozeCount", snoozeCount)
            put("spokenLanguage", spokenLanguage)
            put("speechRate", speechRate)
            put("speechPitch", speechPitch)
            put("speechVolume", speechVolume)
            put("soundEnabled", soundEnabled)
            put("wakeMessage", wakeMessage)
            if (!skipNextDate.isNullOrBlank()) {
                put("skipNextDate", skipNextDate)
            }
            put("triggerAtMillis", triggerAtMillis)
        }
        prefs.edit().putString(id, record.toString()).apply()

        // Cancel any stale pending alarm/snooze before setting updated exact alarm
        cancelPendingIntents(context, id)
        scheduleInternal(context, id, label, voiceStyle, triggerAtMillis, isSnooze = false)

        call.resolve(JSObject().put("scheduled", true))
    }

    @PluginMethod
    fun scheduleSnooze(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing alarm id")
            return
        }
        val snoozeMinutes = call.getInt("snoozeMinutes") ?: 5
        val triggerAtMillis = call.getLong("triggerAtMillis")
            ?: (System.currentTimeMillis() + snoozeMinutes * 60_000L)

        val currentCount = getStoredSnoozeCount(context, id)
        val requestedCount = call.getInt("snoozeCount")
        val nextCount = requestedCount ?: (currentCount + 1)

        if (currentCount >= MAX_SNOOZES || nextCount > MAX_SNOOZES) {
            call.resolve(
                JSObject()
                    .put("allowed", false)
                    .put("snoozeCount", MAX_SNOOZES)
            )
            return
        }

        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
            call.reject("SCHEDULE_EXACT_ALARM permission not granted")
            return
        }

        MimoAlarmReceiver.stopAudioAndTts()
        val notifManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notifManager.cancel(id.hashCode())

        val alarmObj = getStoredAlarm(context, id)
        val label = alarmObj?.optString("label", "Morning Routine") ?: "Morning Routine"
        val voiceStyle = alarmObj?.optString("voiceStyle", "gentle") ?: "gentle"

        saveSnoozeState(context, id, nextCount, triggerAtMillis)
        scheduleInternal(context, id, label, voiceStyle, triggerAtMillis, isSnooze = true)

        call.resolve(
            JSObject()
                .put("allowed", true)
                .put("snoozeCount", nextCount)
        )
    }

    @PluginMethod
    fun dismissAlarm(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing alarm id")
            return
        }
        dismissInternal(context, id)
        call.resolve(JSObject().put("dismissed", true))
    }

    @PluginMethod
    fun cancelExactAlarm(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing alarm id")
            return
        }
        MimoAlarmReceiver.stopAudioAndTts()
        cancelPendingIntents(context, id)
        val notifManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notifManager.cancel(id.hashCode())
        context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE).edit().remove(id).apply()
        clearSnoozeState(context, id)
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

    @PluginMethod
    fun checkNotificationPermission(call: PluginCall) {
        val granted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun requestNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve(JSObject().put("granted", true))
        } else {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback")
        }
    }

    @PermissionCallback
    private fun notificationsPermsCallback(call: PluginCall) {
        val granted = getPermissionState("notifications") == PermissionState.GRANTED
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun getPendingTriggeredAlarm(call: PluginCall) {
        val pending = pendingLaunchPayload
        pendingLaunchPayload = null
        if (pending != null) {
            call.resolve(pending)
        } else {
            call.resolve(JSObject())
        }
    }

    @PluginMethod
    fun scheduleReminder(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing reminder id")
            return
        }
        val title = call.getString("title") ?: "MIMO Reminder"
        val description = call.getString("description") ?: ""
        val dueDate = call.getString("dueDate") ?: ""
        val dueTime = call.getString("dueTime") ?: ""
        val repeatRule = call.getString("repeatRule") ?: "never"
        val triggerAtMillis = call.getLong("triggerAtMillis") ?: run {
            call.reject("Missing triggerAtMillis")
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val notifGranted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!notifGranted) {
                call.reject("NOTIFICATION_PERMISSION_DENIED")
                return
            }
        }

        if (triggerAtMillis <= System.currentTimeMillis()) {
            call.reject("TRIGGER_IN_PAST")
            return
        }

        val prefs = context.getSharedPreferences(PREFS_REMINDERS, Context.MODE_PRIVATE)
        val record = JSONObject().apply {
            put("id", id)
            put("title", title)
            put("description", description)
            put("dueDate", dueDate)
            put("dueTime", dueTime)
            put("repeatRule", repeatRule)
            put("triggerAtMillis", triggerAtMillis)
        }
        prefs.edit().putString(id, record.toString()).apply()

        cancelReminderPendingIntents(context, id)
        val notifManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notifManager.cancel(("rem_$id").hashCode())
        val exact = scheduleReminderInternal(context, id, title, description, triggerAtMillis)

        call.resolve(
            JSObject()
                .put("scheduled", true)
                .put("exact", exact)
        )
    }

    @PluginMethod
    fun cancelReminder(call: PluginCall) {
        val id = call.getString("id") ?: run {
            call.reject("Missing reminder id")
            return
        }
        cancelReminderPendingIntents(context, id)
        val notifManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        notifManager.cancel(("rem_$id").hashCode())
        context.getSharedPreferences(PREFS_REMINDERS, Context.MODE_PRIVATE).edit().remove(id).apply()
        call.resolve(JSObject().put("cancelled", true))
    }

    @PluginMethod
    fun getPendingReminderActions(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS_REMINDER_ACTIONS, Context.MODE_PRIVATE)
        val arr = JSArray()
        for ((_, raw) in prefs.all) {
            val str = raw as? String ?: continue
            runCatching { JSONObject(str) }.getOrNull()?.let { obj ->
                val js = JSObject()
                    .put("reminderId", obj.optString("reminderId"))
                    .put("action", obj.optString("action"))
                    .put("snoozeUntilMillis", obj.optLong("snoozeUntilMillis", 0L))
                arr.put(js)
            }
        }
        prefs.edit().clear().apply()
        call.resolve(JSObject().put("actions", arr))
    }

    @PluginMethod
    fun speakNative(call: PluginCall) {
        val text = call.getString("text") ?: ""
        val langTag = call.getString("lang") ?: "en-US"
        val speechRate = (call.getDouble("rate") ?: 0.96).toFloat().coerceIn(0.65f, 1.4f)
        val speechPitch = (call.getDouble("pitch") ?: 1.12).toFloat().coerceIn(0.65f, 1.5f)
        val speechVolume = (call.getDouble("volume") ?: 1.0).toFloat().coerceIn(0f, 1f)
        val alarmAudio = call.getBoolean("alarmAudio") ?: false
        if (text.isBlank()) {
            call.resolve()
            return
        }
        val engine = tts
        if (engine == null) {
            tts = TextToSpeech(context.applicationContext) { status ->
                val initializedEngine = tts
                if (status == TextToSpeech.SUCCESS && initializedEngine != null) {
                    speakNativeText(call, initializedEngine, text, langTag, speechRate, speechPitch, alarmAudio, speechVolume)
                } else {
                    call.reject("Android text-to-speech could not initialize.")
                }
            }
        } else {
            speakNativeText(call, engine, text, langTag, speechRate, speechPitch, alarmAudio, speechVolume)
        }
    }

    private fun speakNativeText(
        call: PluginCall,
        engine: TextToSpeech,
        text: String,
        langTag: String,
        speechRate: Float,
        speechPitch: Float,
        alarmAudio: Boolean,
        speechVolume: Float
    ) {
        val requestedLocale = Locale.forLanguageTag(langTag)
        var languageStatus = engine.setLanguage(requestedLocale)
        if (languageStatus < TextToSpeech.LANG_AVAILABLE && requestedLocale.language.isNotBlank()) {
            val baseLocale = Locale(requestedLocale.language)
            val baseStatus = engine.setLanguage(baseLocale)
            if (baseStatus >= TextToSpeech.LANG_AVAILABLE) {
                languageStatus = baseStatus
            }
        }
        if (languageStatus < TextToSpeech.LANG_AVAILABLE) {
            call.reject("No Android text-to-speech voice is available for $langTag.")
            return
        }
        engine.setSpeechRate(speechRate)
        engine.setPitch(speechPitch)
        val audioAttributes = AudioAttributes.Builder()
            .setUsage(
                if (alarmAudio) AudioAttributes.USAGE_ALARM
                else AudioAttributes.USAGE_MEDIA
            )
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build()
        engine.setAudioAttributes(audioAttributes)

        if (alarmAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            abandonAlarmAudioFocus()
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                .setAudioAttributes(audioAttributes)
                .setOnAudioFocusChangeListener {}
                .build()
            audioManager.requestAudioFocus(focusRequest)
            alarmAudioManager = audioManager
            alarmAudioFocusRequest = focusRequest
        } else if (alarmAudio) {
            @Suppress("DEPRECATION")
            val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            @Suppress("DEPRECATION")
            audioManager.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
            alarmAudioManager = audioManager
        }

        val utteranceId = "mimo_native_${System.currentTimeMillis()}"
        engine.setOnUtteranceProgressListener(object : android.speech.tts.UtteranceProgressListener() {
            override fun onStart(id: String?) {
                if (id == utteranceId) {
                    notifyListeners("ttsStart", JSObject().put("utteranceId", id))
                }
            }

            override fun onDone(id: String?) {
                if (id == utteranceId) {
                    if (alarmAudio) abandonAlarmAudioFocus()
                    call.resolve()
                }
            }

            @Deprecated("Deprecated in Java")
            override fun onError(id: String?) {
                if (id == utteranceId) {
                    if (alarmAudio) abandonAlarmAudioFocus()
                    call.reject("Android text-to-speech playback failed.")
                }
            }

            override fun onStop(id: String?, interrupted: Boolean) {
                if (id == utteranceId) {
                    if (alarmAudio) abandonAlarmAudioFocus()
                    call.reject("Android text-to-speech was interrupted.")
                }
            }
        })
        val params = Bundle().apply {
            putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, speechVolume)
        }
        val result = engine.speak(
            text,
            TextToSpeech.QUEUE_FLUSH,
            params,
            utteranceId
        )
        if (result == TextToSpeech.ERROR) {
            if (alarmAudio) abandonAlarmAudioFocus()
            call.reject("Android text-to-speech could not start.")
        }
    }

    private fun abandonAlarmAudioFocus() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = alarmAudioManager
            val request = alarmAudioFocusRequest
            if (manager != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && request != null) {
                    manager.abandonAudioFocusRequest(request)
                } else {
                    @Suppress("DEPRECATION")
                    manager.abandonAudioFocus(null)
                }
            }
        }
        alarmAudioManager = null
        alarmAudioFocusRequest = null
    }

    @PluginMethod
    fun getAvailableTtsLanguages(call: PluginCall) {
        var engine: TextToSpeech? = null
        try {
            engine = TextToSpeech(context.applicationContext) { status ->
                val initializedEngine = engine
                if (status != TextToSpeech.SUCCESS || initializedEngine == null) {
                    initializedEngine?.shutdown()
                    call.reject("Could not query Android text-to-speech languages.")
                    return@TextToSpeech
                }

                val availableSet = linkedSetOf<String>()
                initializedEngine.availableLanguages
                    .orEmpty()
                    .filter { initializedEngine.isLanguageAvailable(it) >= TextToSpeech.LANG_AVAILABLE }
                    .forEach { availableSet.add(it.toLanguageTag()) }

                val missingDataSet = linkedSetOf<String>()
                for (tag in TARGET_TTS_LANGUAGE_TAGS) {
                    val locale = Locale.forLanguageTag(tag)
                    val availCode = initializedEngine.isLanguageAvailable(locale)
                    if (availCode >= TextToSpeech.LANG_AVAILABLE) {
                        availableSet.add(tag)
                    } else if (availCode == TextToSpeech.LANG_MISSING_DATA) {
                        missingDataSet.add(tag)
                    }
                }

                initializedEngine.shutdown()
                call.resolve(
                    JSObject()
                        .put("languages", JSArray().also { values -> availableSet.forEach { values.put(it) } })
                        .put("missingDataLanguages", JSArray().also { values -> missingDataSet.forEach { values.put(it) } })
                )
            }
        } catch (error: Exception) {
            engine?.shutdown()
            call.reject(error.message ?: "Could not query Android text-to-speech languages.")
        }
    }

    @PluginMethod
    fun openTtsSettings(call: PluginCall) {
        val installIntent = Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(installIntent)
        } catch (_: Exception) {
            val settingsIntent = Intent("com.android.settings.TTS_SETTINGS").apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(settingsIntent)
        }
        call.resolve()
    }

    @PluginMethod
    fun stopNativeSpeech(call: PluginCall) {
        MimoAlarmReceiver.stopAudioAndTts()
        tts?.stop()
        abandonAlarmAudioFocus()
        call.resolve()
    }

    companion object {
        const val PREFS_ALARMS = "mimo_alarms"
        const val PREFS_SNOOZE = "mimo_alarm_snooze"
        const val PREFS_REMINDERS = "mimo_reminders"
        const val PREFS_REMINDER_ACTIONS = "mimo_reminder_actions"
        const val MAX_SNOOZES = 3
        private val TARGET_TTS_LANGUAGE_TAGS = listOf(
            "en-US", "en-GB", "en-IN", "ta-IN", "hi-IN", "te-IN", "ml-IN", "kn-IN",
            "bn-IN", "mr-IN", "pa-IN", "fr-FR", "es-ES", "de-DE", "it-IT", "pt-BR",
            "ja-JP", "ko-KR", "zh-CN", "ar-SA"
        )

        @Volatile
        private var activeInstance: MimoAlarmPlugin? = null

        @Volatile
        private var pendingLaunchPayload: JSObject? = null

        fun handleLaunchIntent(intent: Intent?) {
            if (intent == null) return
            val alarmId = intent.getStringExtra("triggered_alarm_id") ?: return
            val action = intent.getStringExtra("triggered_action") ?: "ring"
            val snoozeCount = intent.getIntExtra("snooze_count", 0)

            val payload = JSObject().apply {
                put("alarmId", alarmId)
                put("action", action)
                put("snoozeCount", snoozeCount)
            }

            val plugin = activeInstance
            if (plugin != null) {
                plugin.notifyListeners("alarmTriggered", payload, true)
            } else {
                pendingLaunchPayload = payload
            }
        }

        fun getStoredAlarm(context: Context, id: String): JSONObject? {
            val raw = context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE).getString(id, null)
                ?: return null
            return runCatching { JSONObject(raw) }.getOrNull()
        }

        fun getStoredSnoozeCount(context: Context, id: String): Int {
            val raw = context.getSharedPreferences(PREFS_SNOOZE, Context.MODE_PRIVATE).getString(id, null)
                ?: return 0
            return runCatching { JSONObject(raw).optInt("snoozeCount", 0) }.getOrDefault(0)
        }

        fun saveSnoozeState(context: Context, id: String, snoozeCount: Int, snoozeEndAt: Long) {
            val obj = JSONObject().apply {
                put("id", id)
                put("snoozeCount", snoozeCount.coerceIn(0, MAX_SNOOZES))
                put("snoozeEndAt", snoozeEndAt)
            }
            context.getSharedPreferences(PREFS_SNOOZE, Context.MODE_PRIVATE)
                .edit()
                .putString(id, obj.toString())
                .apply()
        }

        fun clearSnoozeState(context: Context, id: String) {
            context.getSharedPreferences(PREFS_SNOOZE, Context.MODE_PRIVATE)
                .edit()
                .remove(id)
                .apply()
        }

        fun cancelPendingIntents(context: Context, id: String) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            listOf(id.hashCode(), ("snooze_$id").hashCode()).forEach { reqCode ->
                val intent = Intent(context, MimoAlarmReceiver::class.java)
                val pi = PendingIntent.getBroadcast(
                    context,
                    reqCode,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                alarmManager.cancel(pi)
            }
        }

        fun scheduleInternal(
            context: Context,
            id: String,
            label: String,
            voiceStyle: String,
            triggerAtMillis: Long,
            isSnooze: Boolean = false
        ) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
                return
            }
            val reqCode = if (isSnooze) ("snooze_$id").hashCode() else id.hashCode()
            val intent = Intent(context, MimoAlarmReceiver::class.java).apply {
                action = MimoAlarmReceiver.ACTION_RING
                putExtra("alarm_id", id)
                putExtra("alarm_label", label)
                putExtra("voice_style", voiceStyle)
                putExtra("is_snooze", isSnooze)
            }
            val pendingIntent = PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.setAlarmClock(
                AlarmManager.AlarmClockInfo(triggerAtMillis, pendingIntent),
                pendingIntent
            )
        }

        fun dismissInternal(context: Context, id: String) {
            MimoAlarmReceiver.stopAudioAndTts()
            val notifManager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            notifManager.cancel(id.hashCode())
            cancelPendingIntents(context, id)
            clearSnoozeState(context, id)

            val alarmObj = getStoredAlarm(context, id) ?: return
            alarmObj.put("snoozeCount", 0)
            alarmObj.remove("skipNextDate")

            val repeatDays = alarmObj.optJSONArray("repeatDays") ?: JSONArray()
            if (repeatDays.length() > 0 && alarmObj.optBoolean("enabled", true)) {
                val nextAt = computeNextTriggerMillis(alarmObj, System.currentTimeMillis())
                if (nextAt != null) {
                    alarmObj.put("triggerAtMillis", nextAt)
                    context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE)
                        .edit()
                        .putString(id, alarmObj.toString())
                        .apply()
                    scheduleInternal(
                        context,
                        id,
                        alarmObj.optString("label", "Morning Routine"),
                        alarmObj.optString("voiceStyle", "gentle"),
                        nextAt,
                        isSnooze = false
                    )
                    return
                }
            }

            // One-time alarm: mark disabled after dismiss
            alarmObj.put("enabled", false)
            context.getSharedPreferences(PREFS_ALARMS, Context.MODE_PRIVATE)
                .edit()
                .putString(id, alarmObj.toString())
                .apply()
        }

        fun getStoredReminder(context: Context, id: String): JSONObject? {
            val raw = context.getSharedPreferences(PREFS_REMINDERS, Context.MODE_PRIVATE).getString(id, null)
                ?: return null
            return runCatching { JSONObject(raw) }.getOrNull()
        }

        fun cancelReminderPendingIntents(context: Context, id: String) {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, MimoAlarmReceiver::class.java).apply {
                action = MimoAlarmReceiver.ACTION_REMINDER_RING
            }
            val pi = PendingIntent.getBroadcast(
                context,
                ("rem_$id").hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            alarmManager.cancel(pi)
        }

        fun scheduleReminderInternal(
            context: Context,
            id: String,
            title: String,
            description: String,
            triggerAtMillis: Long
        ): Boolean {
            val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager
            val intent = Intent(context, MimoAlarmReceiver::class.java).apply {
                action = MimoAlarmReceiver.ACTION_REMINDER_RING
                putExtra("reminder_id", id)
                putExtra("reminder_title", title)
                putExtra("reminder_description", description)
            }
            val pi = PendingIntent.getBroadcast(
                context,
                ("rem_$id").hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()
            if (canExact) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pi)
            }
            return canExact
        }

        fun recordReminderAction(
            context: Context,
            id: String,
            action: String,
            snoozeUntilMillis: Long
        ) {
            val payload = JSObject().apply {
                put("reminderId", id)
                put("action", action)
                put("snoozeUntilMillis", snoozeUntilMillis)
            }
            val plugin = activeInstance
            if (plugin != null) {
                plugin.notifyListeners("reminderAction", payload, true)
                if (action == "open") return
            }
            val record = JSONObject().apply {
                put("reminderId", id)
                put("action", action)
                put("snoozeUntilMillis", snoozeUntilMillis)
            }
            context.getSharedPreferences(PREFS_REMINDER_ACTIONS, Context.MODE_PRIVATE)
                .edit()
                .putString("${id}_${System.currentTimeMillis()}", record.toString())
                .apply()
        }

        fun handleReminderLaunchIntent(context: Context, intent: Intent?) {
            if (intent == null) return
            val reminderId = intent.getStringExtra("triggered_reminder_id") ?: return
            val action = intent.getStringExtra("triggered_reminder_action") ?: "open"
            recordReminderAction(context, reminderId, action, 0L)
        }

        fun computeReminderTriggerMillis(reminderObj: JSONObject, nowMillis: Long): Long? {
            val dueDate = reminderObj.optString("dueDate", "")
            val dueTime = reminderObj.optString("dueTime", "")
            val dateParts = dueDate.split("-")
            val timeParts = dueTime.split(":")
            if (dateParts.size != 3 || timeParts.size < 2) return null
            val year = dateParts[0].toIntOrNull() ?: return null
            val month = dateParts[1].toIntOrNull() ?: return null
            val day = dateParts[2].toIntOrNull() ?: return null
            val hour = timeParts[0].toIntOrNull() ?: return null
            val minute = timeParts[1].toIntOrNull() ?: return null

            val cal = Calendar.getInstance().apply {
                set(Calendar.YEAR, year)
                set(Calendar.MONTH, month - 1)
                set(Calendar.DAY_OF_MONTH, day)
                set(Calendar.HOUR_OF_DAY, hour)
                set(Calendar.MINUTE, minute)
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }
            if (cal.timeInMillis <= nowMillis) return null
            return cal.timeInMillis
        }

        fun computeNextTriggerMillis(alarmObj: JSONObject, nowMillis: Long): Long? {
            if (!alarmObj.optBoolean("enabled", true)) return null
            val hour = alarmObj.optInt("hour", 6)
            val minute = alarmObj.optInt("minute", 30)
            val alarmDate = alarmObj.optString("alarmDate", "")
            val skipNextDate = alarmObj.optString("skipNextDate", "")
            val repeatDaysArr = alarmObj.optJSONArray("repeatDays") ?: JSONArray()
            val allowedDays = mutableSetOf<Int>()
            for (i in 0 until repeatDaysArr.length()) {
                val d = repeatDaysArr.optInt(i, -1)
                if (d in 1..7) allowedDays.add(d)
            }

            val base = Calendar.getInstance().apply {
                timeInMillis = nowMillis
                set(Calendar.SECOND, 0)
                set(Calendar.MILLISECOND, 0)
            }

            var selectedAlarmDateMillis: Long? = null
            if (alarmDate.matches(Regex("""\d{4}-\d{2}-\d{2}"""))) {
                val parts = alarmDate.split("-").map { it.toInt() }
                val selected = Calendar.getInstance().apply {
                    set(Calendar.YEAR, parts[0])
                    set(Calendar.MONTH, parts[1] - 1)
                    set(Calendar.DAY_OF_MONTH, parts[2])
                    set(Calendar.HOUR_OF_DAY, hour)
                    set(Calendar.MINUTE, minute)
                    set(Calendar.SECOND, 0)
                    set(Calendar.MILLISECOND, 0)
                }
                val selectedDateString = String.format(
                    Locale.US,
                    "%04d-%02d-%02d",
                    selected.get(Calendar.YEAR),
                    selected.get(Calendar.MONTH) + 1,
                    selected.get(Calendar.DAY_OF_MONTH)
                )
                if (selectedDateString == alarmDate && selected.timeInMillis > nowMillis) {
                    if (skipNextDate != alarmDate) return selected.timeInMillis
                    selectedAlarmDateMillis = (selected.clone() as Calendar).apply {
                        set(Calendar.HOUR_OF_DAY, 0)
                        set(Calendar.MINUTE, 0)
                    }.timeInMillis
                }
            }

            for (offset in 0..7) {
                val candidate = (base.clone() as Calendar).apply {
                    add(Calendar.DAY_OF_YEAR, offset)
                    set(Calendar.HOUR_OF_DAY, hour)
                    set(Calendar.MINUTE, minute)
                }
                if (candidate.timeInMillis <= nowMillis) continue

                val dateStr = String.format(
                    Locale.US,
                    "%04d-%02d-%02d",
                    candidate.get(Calendar.YEAR),
                    candidate.get(Calendar.MONTH) + 1,
                    candidate.get(Calendar.DAY_OF_MONTH)
                )
                if (selectedAlarmDateMillis != null && candidate.timeInMillis < selectedAlarmDateMillis) continue
                if (skipNextDate.isNotEmpty() && skipNextDate == dateStr) continue

                // Map Calendar.DAY_OF_WEEK (1=Sun..7=Sat) -> ISO weekday (1=Mon..7=Sun)
                val calDay = candidate.get(Calendar.DAY_OF_WEEK)
                val isoDay = if (calDay == Calendar.SUNDAY) 7 else calDay - 1
                if (allowedDays.isEmpty() || allowedDays.contains(isoDay)) {
                    return candidate.timeInMillis
                }
            }
            return null
        }
    }
}
