package com.mimo.companion

import android.Manifest
import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognitionListener
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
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

@CapacitorPlugin(
    name = "MimoVoice",
    permissions = [
        Permission(strings = [Manifest.permission.RECORD_AUDIO], alias = "microphone")
    ]
)
class MimoVoicePlugin : Plugin() {

    private var speechRecognizer: SpeechRecognizer? = null
    private var isListening = false

    override fun load() {
        super.load()
        activeInstance = this
    }

    override fun handleOnDestroy() {
        if (activeInstance === this) {
            activeInstance = null
        }
        bridge?.activity?.runOnUiThread {
            destroyRecognizerLocked()
        }
        super.handleOnDestroy()
    }

    @PluginMethod
    fun getPendingAuthDeepLink(call: PluginCall) {
        val url = pendingAuthUrl
        pendingAuthUrl = null
        call.resolve(JSObject().put("url", url))
    }

    @PluginMethod
    fun checkMicrophonePermission(call: PluginCall) {
        val granted = hasMicPermission()
        call.resolve(JSObject().put("granted", granted).put("canOpenSettings", true))
    }

    @PluginMethod
    fun requestMicrophonePermission(call: PluginCall) {
        if (hasMicPermission()) {
            call.resolve(JSObject().put("granted", true))
            return
        }
        requestPermissionForAlias("microphone", call, "microphonePermsCallback")
    }

    @PermissionCallback
    private fun microphonePermsCallback(call: PluginCall) {
        val granted = hasMicPermission() || getPermissionState("microphone") == PermissionState.GRANTED
        call.resolve(JSObject().put("granted", granted))
    }

    @PluginMethod
    fun openAppSettings(call: PluginCall) {
        val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
            data = Uri.parse("package:${context.packageName}")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
        call.resolve()
    }

    @PluginMethod
    fun isSpeechRecognitionAvailable(call: PluginCall) {
        val available = SpeechRecognizer.isRecognitionAvailable(context)
        call.resolve(JSObject().put("available", available))
    }

    @PluginMethod
    fun getSupportedRecognitionLanguages(call: PluginCall) {
        val available = SpeechRecognizer.isRecognitionAvailable(context)
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            if (available) {
                queryLegacyRecognitionLanguages(call)
            } else {
                call.resolve(
                    JSObject()
                        .put("available", false)
                        .put("enumerable", true)
                        .put("languages", JSArray())
                )
            }
            return
        }
        if (!available) {
            call.resolve(
                JSObject()
                    .put("available", false)
                    .put("enumerable", true)
                    .put("languages", JSArray())
            )
            return
        }

        bridge.activity.runOnUiThread {
            var recognizer: SpeechRecognizer? = null
            try {
                val speechRecognizer = SpeechRecognizer.createSpeechRecognizer(context)
                recognizer = speechRecognizer
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                }
                speechRecognizer.checkRecognitionSupport(
                    intent,
                    ContextCompat.getMainExecutor(context),
                    object : RecognitionSupportCallback {
                        override fun onSupportResult(recognitionSupport: RecognitionSupport) {
                            val languages = (
                                recognitionSupport.supportedOnDeviceLanguages +
                                    recognitionSupport.installedOnDeviceLanguages +
                                    recognitionSupport.onlineLanguages
                                ).distinct()
                            speechRecognizer.destroy()
                            if (languages.isEmpty()) {
                                queryLegacyRecognitionLanguages(call)
                                return
                            }
                            call.resolve(
                                JSObject()
                                    .put("available", true)
                                    .put("enumerable", true)
                                    .put("languages", JSArray().also { values ->
                                        languages.forEach { values.put(it) }
                                    })
                            )
                        }

                        override fun onError(error: Int) {
                            speechRecognizer.destroy()
                            queryLegacyRecognitionLanguages(call)
                        }
                    }
                )
            } catch (error: Exception) {
                recognizer?.destroy()
                call.reject(error.message ?: "Could not query speech recognition languages.")
            }
        }
    }

    private fun queryLegacyRecognitionLanguages(call: PluginCall) {
        val mainHandler = Handler(Looper.getMainLooper())
        var completed = false
        val timeout = Runnable {
            if (!completed) {
                completed = true
                call.resolve(
                    JSObject()
                        .put("available", true)
                        .put("enumerable", false)
                        .put("languages", JSArray())
                )
            }
        }
        mainHandler.postDelayed(timeout, 2000)

        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                if (completed) return
                completed = true
                mainHandler.removeCallbacks(timeout)
                val languages =
                    intent.getStringArrayListExtra(RecognizerIntent.EXTRA_SUPPORTED_LANGUAGES).orEmpty().distinct()
                call.resolve(
                    JSObject()
                        .put("available", true)
                        .put("enumerable", languages.isNotEmpty())
                        .put("languages", JSArray().also { values ->
                            languages.forEach { values.put(it) }
                        })
                )
            }
        }
        try {
            context.sendOrderedBroadcast(
                Intent(RecognizerIntent.ACTION_GET_LANGUAGE_DETAILS),
                null,
                receiver,
                mainHandler,
                Activity.RESULT_OK,
                null,
                null
            )
        } catch (error: Exception) {
            mainHandler.removeCallbacks(timeout)
            call.reject(error.message ?: "Could not query speech recognition languages.")
        }
    }

    @PluginMethod
    fun startListening(call: PluginCall) {
        if (!hasMicPermission()) {
            call.reject("Microphone permission is required.", "PERMISSION_DENIED")
            return
        }
        if (!SpeechRecognizer.isRecognitionAvailable(context)) {
            call.reject("Speech recognition is not available on this device.", "UNAVAILABLE")
            return
        }

        val requestedLang = call.getString("language") ?: "en-US"
        val lang = if (requestedLang.equals("auto", ignoreCase = true)) "en-IN" else requestedLang

        bridge.activity.runOnUiThread {
            try {
                destroyRecognizerLocked()
                val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = recognizer

                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        isListening = true
                        emitState("listening")
                    }

                    override fun onBeginningOfSpeech() {
                        emitState("listening")
                    }

                    override fun onRmsChanged(rmsdB: Float) {}

                    override fun onBufferReceived(buffer: ByteArray?) {}

                    override fun onEndOfSpeech() {
                        isListening = false
                        emitState("processing")
                    }

                    override fun onError(error: Int) {
                        isListening = false
                        emitState("idle")
                        val payload = JSObject()
                            .put("code", error)
                            .put("message", mapSpeechError(error))
                        notifyListeners("speechError", payload)
                    }

                    override fun onResults(results: Bundle?) {
                        isListening = false
                        emitState("idle")
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val transcript = matches?.firstOrNull()?.trim().orEmpty()
                        if (transcript.isEmpty()) {
                            notifyListeners(
                                "speechError",
                                JSObject()
                                    .put("code", SpeechRecognizer.ERROR_NO_MATCH)
                                    .put("message", "No speech was detected. Please try again.")
                            )
                        } else {
                            notifyListeners("speechResult", JSObject().put("text", transcript))
                        }
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val matches = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val partial = matches?.firstOrNull()?.trim().orEmpty()
                        if (partial.isNotEmpty()) {
                            notifyListeners("speechPartial", JSObject().put("text", partial))
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                }

                isListening = true
                recognizer.startListening(intent)
                call.resolve(JSObject().put("started", true))
            } catch (ex: Exception) {
                isListening = false
                emitState("idle")
                call.reject(ex.message ?: "Could not start speech recognition", "START_FAILED")
            }
        }
    }

    @PluginMethod
    fun stopListening(call: PluginCall) {
        bridge.activity.runOnUiThread {
            if (isListening) {
                speechRecognizer?.stopListening()
            } else {
                destroyRecognizerLocked()
            }
            isListening = false
            emitState("idle")
            call.resolve(JSObject().put("stopped", true))
        }
    }

    private fun destroyRecognizerLocked() {
        try {
            speechRecognizer?.cancel()
            speechRecognizer?.destroy()
        } catch (_: Exception) {
            // Ignore teardown errors
        } finally {
            speechRecognizer = null
        }
    }

    private fun hasMicPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.RECORD_AUDIO
        ) == PackageManager.PERMISSION_GRANTED
    }

    private fun emitState(state: String) {
        notifyListeners("speechState", JSObject().put("state", state))
    }

    private fun mapSpeechError(errorCode: Int): String {
        return when (errorCode) {
            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS ->
                "Microphone permission is required for voice commands."
            SpeechRecognizer.ERROR_NO_MATCH ->
                "Didn't catch that. Try speaking clearly or type your command below."
            SpeechRecognizer.ERROR_SPEECH_TIMEOUT ->
                "No speech heard. Tap the microphone icon and try again."
            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                "Network speech recognition is unavailable right now. You can type your command below."
            SpeechRecognizer.ERROR_AUDIO ->
                "Audio capture error. Check your microphone and try again."
            SpeechRecognizer.ERROR_RECOGNIZER_BUSY ->
                "Voice recognizer is busy. Wait a moment and try again."
            else ->
                "Voice recognition could not complete. You can type your command below."
        }
    }

    companion object {
        @Volatile
        private var activeInstance: MimoVoicePlugin? = null

        @Volatile
        private var pendingAuthUrl: String? = null

        fun handleDeepLinkIntent(intent: Intent?) {
            val dataUrl = intent?.dataString ?: return
            if (!dataUrl.startsWith("com.mimo.companion://")) return
            val plugin = activeInstance
            if (plugin != null) {
                plugin.notifyListeners("authDeepLink", JSObject().put("url", dataUrl), true)
            } else {
                pendingAuthUrl = dataUrl
            }
        }
    }
}
