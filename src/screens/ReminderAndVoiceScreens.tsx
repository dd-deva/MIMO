import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  Calendar,
  Check,
  Clock,
  Droplets,
  Dumbbell,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { MimiCharacter } from '../components/MimiCharacter';
import { detectSpokenLanguage, getLanguageForLocale, getUIStrings, SUPPORTED_LANGUAGES } from '../i18n/languages';
import { formatLocalYmd } from '../services/alarmEngine';
import { isValidReminderDate, isValidReminderTime } from '../services/reminderEngine';
import {
  runMimiAssistantTurn,
  type AssistantPendingClarification,
  type AssistantPendingConfirmation,
  type AssistantTurn,
} from '../services/mimiAiAssistant';
import {
  isAndroidVoiceBridgeAvailable,
  openNativeMicrophoneSettings,
  startNativeVoiceRecognition,
  stopNativeVoiceRecognition,
  subscribeNativeVoiceEvents,
} from '../services/voiceBridge';
import { getLanguageVoiceNotice } from '../services/voiceEngine';
import { soundEngine } from '../services/soundEngine';
import { useMimo } from '../state/MimoContext';
import type { Reminder, ReminderCategory, ReminderRepeat } from '../types/mimo';

function formatDueTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  const per = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${per}`;
}

function formatDueDate(dateValue: string): string {
  const [year, month, day] = dateValue.split('-').map(Number);
  if (!year || !month || !day) return dateValue;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function categoryIcon(cat: ReminderCategory) {
  switch (cat) {
    case 'personal_care':
      return <Droplets size={17} color="var(--mimo-primary)" />;
    case 'health':
      return <Dumbbell size={17} color="var(--mimo-primary)" />;
    case 'study':
      return <BookOpen size={17} color="var(--mimo-primary)" />;
    case 'work':
      return <Briefcase size={17} color="var(--mimo-primary)" />;
    default:
      return <Sparkles size={17} color="var(--mimo-primary)" />;
  }
}

function categoryLabel(cat: ReminderCategory): string {
  switch (cat) {
    case 'personal_care':
      return 'Personal Care';
    case 'study':
      return 'Study';
    case 'work':
      return 'Work';
    case 'health':
      return 'Health';
    default:
      return 'Other';
  }
}

type BrowserSpeechRecognition = {
  lang: string;
  interimResults: boolean;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event?: { error?: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
};

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition;

interface VoiceAssistantScreenProps {
  activationRequest: number;
  onVoiceStatusChange: (listening: boolean, speaking: boolean) => void;
}

export const VoiceAssistantScreen: React.FC<VoiceAssistantScreenProps> = ({
  activationRequest,
  onVoiceStatusChange,
}) => {
  const {
    state,
    navigate,
    weather,
    mimiExpression,
    isSpeaking,
    setMimiExpression,
    speakAsMimi,
    saveAlarm,
    deleteAlarm,
    saveReminder,
    saveReminderAndNotify,
    toggleReminderComplete,
    stopMimiSpeechAndSound,
    updateVoicePrefs,
    updateUserPrefs,
    updateNotifSettings,
    refreshWeather,
  } = useMimo();

  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [inputText, setInputText] = useState('');
  const [bubble, setBubble] = useState('"Hey! How can I help you today?"');
  const [history, setHistory] = useState<AssistantTurn[]>([]);
  const [pendingClarification, setPendingClarification] = useState<AssistantPendingClarification | null>(null);
  const [pendingConfirmation, setPendingConfirmation] = useState<AssistantPendingConfirmation | null>(null);
  const [pendingDeleteAlarmId, setPendingDeleteAlarmId] = useState<string | null>(null);
  const [micNote, setMicNote] = useState<string | null>(null);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);
  const [detectedConversationLang, setDetectedConversationLang] = useState<string | null>(null);
  const detectedLangRef = useRef<string | null>(null);

  useEffect(() => {
    if (state.userPrefs.spokenLanguage.toLowerCase() !== 'auto') {
      detectedLangRef.current = null;
      setDetectedConversationLang(null);
    }
  }, [state.userPrefs.spokenLanguage]);

  const recRef = useRef<{ stop: () => void } | null>(null);
  const executeRef = useRef<(raw: string) => Promise<void>>(async () => {});
  const startListeningRef = useRef<(playActivationSound?: boolean) => Promise<void>>(async () => {});
  const toggleVoiceRef = useRef<() => void>(() => {});
  const nativeEventsReadyRef = useRef<Promise<void>>(Promise.resolve());
  const listeningRef = useRef(false);
  const processingRef = useRef(false);
  const speakingRef = useRef(false);
  const startingListeningRef = useRef(false);
  const commandInFlightRef = useRef(false);
  const voiceConversationActiveRef = useRef(false);
  const handledActivationRequestRef = useRef(0);
  const t = getUIStrings(state.userPrefs.uiLanguage);

  const setListeningState = (value: boolean) => {
    listeningRef.current = value;
    setListening(value);
  };
  const setProcessingState = (value: boolean) => {
    processingRef.current = value;
    setProcessing(value);
  };
  const setSpeakingState = (value: boolean) => {
    speakingRef.current = value;
    setSpeaking(value);
  };

  useEffect(() => {
    onVoiceStatusChange(listening, speaking);
  }, [listening, onVoiceStatusChange, speaking]);

  const finishPendingConfirmation = async (confirmed: boolean) => {
    const action = pendingConfirmation;
    if (!action) return;
    setPendingConfirmation(null);
    const activeSpokenLang =
      state.userPrefs.spokenLanguage.toLowerCase() === 'auto'
        ? detectedLangRef.current ?? 'en-US'
        : state.userPrefs.spokenLanguage;
    const language = activeSpokenLang.split('-')[0].toLowerCase();
    if (!confirmed) {
      const reply =
        language === 'ta'
          ? 'சரி, எந்த மாற்றமும் செய்யவில்லை.'
          : language === 'hi'
            ? 'ठीक है, मैंने कोई बदलाव नहीं किया।'
            : "Okay, I didn't make any changes.";
      setBubble(`"${reply}"`);
      setHistory((prev) => [...prev.slice(-6), { role: 'assistant', text: reply }]);
      setMimiExpression('idle');
      return;
    }

    try {
      let reply: string;
      if (action.action === 'set_alarm') {
        const alarm = saveAlarm({
          hour: action.hour,
          minute: action.minute,
          label: action.label,
          repeatDays: action.repeatDays,
          enabled: true,
          voiceStyle: state.voicePrefs.voiceStyle,
        });
        const timeLabel = formatDueTime12h(
          `${String(alarm.hour).padStart(2, '0')}:${String(alarm.minute).padStart(2, '0')}`
        );
        reply =
          language === 'ta'
            ? `"${alarm.label}" அலாரம் ${timeLabel} நேரத்திற்கு அமைக்கப்பட்டது.`
            : language === 'hi'
              ? `"${alarm.label}" अलार्म ${timeLabel} के लिए सेट किया गया।`
              : `Alarm "${alarm.label}" set for ${timeLabel}.`;
      } else if (action.action === 'create_reminder') {
        if (
          !action.title.trim() ||
          !isValidReminderDate(action.dueDate) ||
          !isValidReminderTime(action.dueTime)
        ) {
          setMicNote('The reminder details are invalid. No reminder was added.');
          return;
        }
        const duplicate = state.reminders.some(
          (reminder) =>
            reminder.title.trim().toLocaleLowerCase() === action.title.trim().toLocaleLowerCase() &&
            reminder.dueDate === action.dueDate &&
            reminder.dueTime === action.dueTime
        );
        if (duplicate) {
          setMicNote('A matching reminder already exists. No new reminder was added.');
          return;
        }
        const reminderPayload = {
          title: action.title,
          description: 'Added via Mimi Assistant',
          dueDate: action.dueDate,
          dueTime: action.dueTime,
          category: action.category,
          repeatRule: 'never' as const,
        };
        let reminder: Reminder;
        let notifScheduled = true;
        let notifReason: string | undefined;
        if (Capacitor.isNativePlatform()) {
          const outcome = await saveReminderAndNotify(reminderPayload);
          reminder = outcome.reminder;
          notifScheduled = outcome.scheduleResult.scheduled;
          notifReason = outcome.scheduleResult.reason;
        } else {
          reminder = saveReminder(reminderPayload);
        }
        const timeLabel = formatDueTime12h(reminder.dueTime);
        if (!notifScheduled) {
          reply =
            language === 'ta'
              ? `"${reminder.title}" சேமிக்கப்பட்டது, ஆனால் Android அறிவிப்பு அமைக்க முடியவில்லை: ${notifReason ?? ''}`
              : language === 'hi'
                ? `"${reminder.title}" सेव हो गया, लेकिन Android नोटिफिकेशन शेड्यूल नहीं हो सका: ${notifReason ?? ''}`
                : `Reminder "${reminder.title}" was saved, but the Android notification could not be scheduled (${notifReason ?? 'check notification permission'}).`;
          setMicNote(notifReason ?? 'Android notification permission is required for reminder alerts.');
        } else {
          reply =
            language === 'ta'
              ? `"${reminder.title}" நினைவூட்டல் ${timeLabel} நேரத்திற்கு சேமிக்கப்பட்டது.`
              : language === 'hi'
                ? `"${reminder.title}" रिमाइंडर ${timeLabel} के लिए सहेजा गया।`
                : `Reminder "${reminder.title}" saved for ${timeLabel}.`;
        }
      } else {
        const reminder = state.reminders.find((item) => item.id === action.reminderId && !item.completed);
        if (!reminder) {
          setMicNote('That reminder is no longer active. No change was made.');
          return;
        }
        toggleReminderComplete(reminder.id);
        reply =
          language === 'ta'
            ? `"${reminder.title}" முடிந்ததாகக் குறிக்கப்பட்டது.`
            : language === 'hi'
              ? `"${reminder.title}" को पूरा चिह्नित किया गया।`
              : `Marked "${reminder.title}" as complete.`;
      }

      setMicNote(null);
      setBubble(`"${reply}"`);
      setHistory((prev) => [...prev.slice(-6), { role: 'assistant', text: reply }]);
      setMimiExpression('happy', false);
      setSpeakingState(true);
      try {
        await speakAsMimi(reply, 'happy', activeSpokenLang);
      } finally {
        setSpeakingState(false);
      }
    } catch (error) {
      console.warn('[VoiceScreen] Confirmation action error:', error);
      setMicNote("I couldn't complete that action. Please try again.");
      setBubble('"The action failed, so it was not completed."');
      setMimiExpression('concerned');
    }
  };

  const executeCommand = async (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed || commandInFlightRef.current) return;
    commandInFlightRef.current = true;
    try {
      if (listeningRef.current) {
        recRef.current?.stop();
        recRef.current = null;
        if (isAndroidVoiceBridgeAvailable()) void stopNativeVoiceRecognition();
        setListeningState(false);
      }
      if (pendingConfirmation && /^(yes|yeah|yep|confirm|ஆம்|ஆமா|हाँ|हां)$/i.test(trimmed)) {
        setHistory((prev) => [...prev.slice(-6), { role: 'user', text: trimmed }]);
        await finishPendingConfirmation(true);
        return;
      }
      if (pendingConfirmation && /^(no|nope|cancel|வேண்டாம்|नहीं)$/i.test(trimmed)) {
        setHistory((prev) => [...prev.slice(-6), { role: 'user', text: trimmed }]);
        await finishPendingConfirmation(false);
        return;
      }

      setProcessingState(true);
      setSpeakingState(false);
      setMimiExpression('idle', false);

      const isAuto = state.userPrefs.spokenLanguage.toLowerCase() === 'auto';
      const detectedInputLang = isAuto ? detectSpokenLanguage(trimmed) : null;
      const activeConvoLang = detectedInputLang ?? detectedLangRef.current;

      const result = await runMimiAssistantTurn({
        input: trimmed,
        userName: state.profile.name,
        spokenLanguage: state.userPrefs.spokenLanguage,
        autoDetectLanguage: isAuto,
        conversationLanguage: activeConvoLang,
        personality: state.voicePrefs.personality,
        voiceStyle: state.voicePrefs.voiceStyle,
        alarms: state.alarms,
        reminders: state.reminders,
        weather,
        history,
        pendingClarification,
        actions: {
          saveAlarm,
          requestDeleteAlarm: (alarm) => setPendingDeleteAlarmId(alarm.id),
          saveReminder,
          toggleReminderComplete,
          refreshWeather,
          updateVoicePrefs,
          updateSpokenLanguage: (bcp47) => updateUserPrefs({ spokenLanguage: bcp47 }),
          openSleepSetup: () => navigate('sleep_setup'),
        },
      });

      const resolvedReplyLang = result.detectedLanguage ?? activeConvoLang ?? state.userPrefs.spokenLanguage;
      if (isAuto && resolvedReplyLang && resolvedReplyLang.toLowerCase() !== 'auto') {
        detectedLangRef.current = resolvedReplyLang;
        setDetectedConversationLang(resolvedReplyLang);
      }

      setProcessingState(false);
      setPendingClarification(result.pendingClarification);
      setPendingConfirmation(result.pendingConfirmation ?? null);
      setHistory((prev) => [...prev.slice(-6), { role: 'user', text: trimmed }, { role: 'assistant', text: result.reply }]);
      setMimiExpression(result.expression, false);
      setBubble(`"${result.reply}"`);
      setSpeakingState(true);
      await speakAsMimi(
        result.reply,
        result.expression,
        resolvedReplyLang.toLowerCase() === 'auto' ? 'en-US' : resolvedReplyLang
      );
    } catch (error) {
      console.warn('[VoiceScreen] Assistant execution error:', error);
      setMicNote("I couldn't get a response right now. Please try again or send a text message.");
      setMimiExpression('concerned');
    } finally {
      setProcessingState(false);
      setSpeakingState(false);
      commandInFlightRef.current = false;
      if (voiceConversationActiveRef.current) {
        void startListeningRef.current(false);
      }
    }
  };
  executeRef.current = executeCommand;

  useEffect(() => {
    let cleanup: (() => void) | undefined;
    let disposed = false;
    if (isAndroidVoiceBridgeAvailable()) {
      let markReady!: () => void;
      nativeEventsReadyRef.current = new Promise<void>((resolve) => {
        markReady = resolve;
      });
      void subscribeNativeVoiceEvents({
        onState: (phase) => {
          setListeningState(phase === 'listening');
          setProcessingState(phase === 'processing');
        },
        onPartial: () => {
          // Keep live partial transcription hidden so Voice screen displays only Mimi's responses
        },
        onResult: (transcript) => {
          setListeningState(false);
          setMicNote(null);
          void executeRef.current(transcript);
        },
        onError: (message) => {
          voiceConversationActiveRef.current = false;
          setListeningState(false);
          setProcessingState(false);
          setMicNote(message || 'Speech recognition failed. Please try again or type your message.');
        },
      })
        .then((unsub) => {
          if (disposed) {
            unsub();
          } else {
            cleanup = unsub;
          }
        })
        .catch((error: unknown) => {
          if (!disposed) {
            const detail = error instanceof Error ? ` ${error.message}` : '';
            setMicNote(`Speech recognition could not be initialized.${detail}`);
          }
        })
        .finally(markReady);
    }
    return () => {
      disposed = true;
      cleanup?.();
      voiceConversationActiveRef.current = false;
      listeningRef.current = false;
      processingRef.current = false;
      speakingRef.current = false;
      recRef.current?.stop();
      if (isAndroidVoiceBridgeAvailable()) {
        void stopNativeVoiceRecognition();
      }
      onVoiceStatusChange(false, false);
    };
  }, [onVoiceStatusChange]);

  const startListening = async (playActivationSound = true) => {
    if (
      commandInFlightRef.current ||
      processingRef.current ||
      speakingRef.current ||
      startingListeningRef.current
    ) {
      return;
    }
    startingListeningRef.current = true;
    setMicPermissionDenied(false);
    try {
      if (isAndroidVoiceBridgeAvailable()) {
        await nativeEventsReadyRef.current;
        stopMimiSpeechAndSound();
        setMicNote(null);
        const listenLang =
          state.userPrefs.spokenLanguage.toLowerCase() === 'auto'
            ? detectedLangRef.current ?? 'en-IN'
            : state.userPrefs.spokenLanguage;
        const res = await startNativeVoiceRecognition(listenLang);
        if (res.started) {
          if (!voiceConversationActiveRef.current) {
            await stopNativeVoiceRecognition();
            setListeningState(false);
            return;
          }
          if (playActivationSound) soundEngine.playMicActivate();
          updateNotifSettings({ microphoneEnabled: true });
          setListeningState(true);
          return;
        }
        voiceConversationActiveRef.current = false;
        if (res.reason === 'permission_denied') {
          updateNotifSettings({ microphoneEnabled: false });
          setMicPermissionDenied(true);
          setMicNote('Microphone permission was denied. Allow mic access or type your command below.');
        } else {
          setMicNote('Android speech recognition is unavailable. You can type your message instead.');
        }
        return;
      }

      const browserWindow = window as Window & {
        SpeechRecognition?: BrowserSpeechRecognitionConstructor;
        webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor;
      };
      const SpeechRec = browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
      if (!SpeechRec) {
        voiceConversationActiveRef.current = false;
        setMicNote('Live browser speech recognition is unavailable here. You can type your message instead.');
        return;
      }

      const rec = new SpeechRec();
      rec.lang =
        state.userPrefs.spokenLanguage.toLowerCase() === 'auto'
          ? detectedLangRef.current ?? 'en-IN'
          : state.userPrefs.spokenLanguage;
      rec.interimResults = false;
      rec.onresult = (event) => {
        if (recRef.current !== rec) return;
        const transcript = event.results?.[0]?.[0]?.transcript ?? '';
        if (!transcript.trim()) return;
        setListeningState(false);
        recRef.current = null;
        rec.stop();
        setInputText(transcript);
        setMicNote(null);
        void executeRef.current(transcript);
      };
      rec.onerror = (event) => {
        if (recRef.current !== rec) return;
        voiceConversationActiveRef.current = false;
        setListeningState(false);
        if (event?.error === 'not-allowed' || event?.error === 'service-not-allowed') {
          setMicPermissionDenied(true);
          updateNotifSettings({ microphoneEnabled: false });
          setMicNote('Microphone permission was denied. Allow mic access or type your command below.');
        } else {
          setMicNote('Speech recognition failed. Please try again or type your message below.');
        }
      };
      rec.onend = () => {
        if (recRef.current === rec) {
          recRef.current = null;
          setListeningState(false);
        }
      };
      stopMimiSpeechAndSound();
      recRef.current = rec;
      setListeningState(true);
      setMicNote(null);
      rec.start();
      if (playActivationSound) soundEngine.playMicActivate();
      updateNotifSettings({ microphoneEnabled: true });
    } catch (error) {
      voiceConversationActiveRef.current = false;
      setMicNote('Microphone permission was denied or speech recognition is unavailable. Type your message below.');
      setListeningState(false);
      if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'SecurityError')) {
        setMicPermissionDenied(true);
        updateNotifSettings({ microphoneEnabled: false });
      }
    } finally {
      startingListeningRef.current = false;
    }
  };
  startListeningRef.current = startListening;

  const toggleVoiceInteraction = () => {
    if (listeningRef.current) {
      voiceConversationActiveRef.current = false;
      if (isAndroidVoiceBridgeAvailable()) {
        void stopNativeVoiceRecognition();
      } else {
        recRef.current?.stop();
        recRef.current = null;
      }
      setListeningState(false);
      return;
    }
    if (startingListeningRef.current) {
      voiceConversationActiveRef.current = false;
      if (isAndroidVoiceBridgeAvailable()) void stopNativeVoiceRecognition();
      return;
    }
    if (commandInFlightRef.current || processingRef.current || speakingRef.current) {
      voiceConversationActiveRef.current = false;
      return;
    }
    voiceConversationActiveRef.current = true;
    void startListeningRef.current();
  };
  toggleVoiceRef.current = toggleVoiceInteraction;

  useEffect(() => {
    if (activationRequest <= handledActivationRequestRef.current) return;
    const timerId = window.setTimeout(() => {
      if (activationRequest <= handledActivationRequestRef.current) return;
      handledActivationRequestRef.current = activationRequest;
      toggleVoiceRef.current();
    }, 0);
    return () => window.clearTimeout(timerId);
  }, [activationRequest]);

  const effectiveStyleCode =
    state.userPrefs.spokenLanguage.toLowerCase() === 'auto' && detectedConversationLang
      ? detectedConversationLang
      : state.userPrefs.spokenLanguage;
  const activeStyleLabel =
    state.userPrefs.spokenLanguage.toLowerCase() === 'auto' && detectedConversationLang
      ? `Auto · ${getLanguageForLocale(detectedConversationLang).name}`
      : getLanguageForLocale(state.userPrefs.spokenLanguage).name;
  const voiceNotice =
    effectiveStyleCode.toLowerCase() === 'auto'
      ? null
      : getLanguageVoiceNotice(effectiveStyleCode, getLanguageForLocale(effectiveStyleCode).name);

  const triggerAssistantPrompt = async (
    promptText: string,
    clarification: AssistantPendingClarification
  ) => {
    if (processingRef.current || speakingRef.current) return;
    setPendingConfirmation(null);
    setPendingClarification(clarification);
    setBubble(`"${promptText}"`);
    setMimiExpression('idle', false);
    setSpeakingState(true);
    try {
      const speakLang =
        state.userPrefs.spokenLanguage.toLowerCase() === 'auto'
          ? detectedLangRef.current ?? 'en-US'
          : state.userPrefs.spokenLanguage;
      await speakAsMimi(promptText, 'idle', speakLang);
    } finally {
      setSpeakingState(false);
    }
  };

  const micPhaseLabel = listening ? 'Listening' : processing ? 'Processing' : isSpeaking ? 'Speaking' : 'Idle';

  return (
    <div className="mimo-scroll" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
      <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{t.mimiVoice}</h1>
        <span className="mimo-pill-badge" style={{ margin: 0, textTransform: 'capitalize' }}>
          <span className="mimo-dot" />
          {state.voicePrefs.personality} · {activeStyleLabel} · {micPhaseLabel}
        </span>
      </div>

      <MimiCharacter
        className={`mimo-voice-character ${listening ? 'listening' : ''} ${isSpeaking ? 'speaking' : ''}`}
        expression={listening ? 'excited' : isSpeaking ? 'talking' : mimiExpression}
        size={186}
      />
      {isSpeaking && (
        <div className="mimo-eq-bars mimo-voice-waveform" role="img" aria-label="Mimi is speaking">
          {Array.from({ length: 9 }, (_, index) => <span key={index} />)}
        </div>
      )}

      <div className="mimo-card" style={{ width: '100%', textAlign: 'center', padding: '18px 18px' }}>
        <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--mimo-primary)', lineHeight: 1.35 }}>{bubble}</div>
        <p className="mimo-subtitle" style={{ marginTop: 6 }}>
          {listening
            ? 'Listening — speak now'
            : processing
              ? 'Processing — thinking...'
              : isSpeaking
                ? 'Speaking...'
                : `Idle — ${t.tapToSpeak}`}
        </p>
        {history.length > 0 && (
          <div style={{ marginTop: 10, maxHeight: 84, overflowY: 'auto', textAlign: 'left', fontSize: 12, color: 'var(--mimo-muted)', borderTop: '1px solid #f0ecfb', paddingTop: 8 }}>
            {history.slice(-4, -1).map((turn, idx) => (
              <div key={idx} style={{ marginBottom: 4 }}>
                <strong>{turn.role === 'user' ? 'You' : 'Mimi'}:</strong> {turn.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {pendingConfirmation && (
        <div
          className="mimo-card-sm"
          style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}
        >
          <span style={{ fontSize: 13, fontWeight: 600 }}>Please confirm this action.</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="mimo-chip" onClick={() => void executeCommand('no')}>
              Cancel
            </button>
            <button
              type="button"
              className="mimo-chip active"
              onClick={() => void executeCommand('yes')}
            >
              Confirm
            </button>
          </div>
        </div>
      )}

      {pendingDeleteAlarmId && (
        <div className="mimo-card-sm" style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 13, fontWeight: 600 }}>Confirm delete alarm?</span>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="mimo-chip"
              onClick={() => setPendingDeleteAlarmId(null)}
            >
              Cancel
            </button>
            <button
              type="button"
              className="mimo-chip active"
              style={{ background: '#c91d1d' }}
              onClick={() => {
                deleteAlarm(pendingDeleteAlarmId);
                setPendingDeleteAlarmId(null);
                setBubble('"Alarm deleted."');
                setMimiExpression('happy', false);
              }}
            >
              Confirm
            </button>
          </div>
        </div>
      )}

      {pendingClarification?.action === 'choose_voice' && (
        <div className="mimo-card-sm" style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          {(['Friendly', 'Calm', 'Caring / Soft', 'Strict', 'Motivational'] as const).map((voiceOption) => (
            <button
              key={voiceOption}
              type="button"
              className="mimo-chip"
              onClick={() => void executeCommand(voiceOption)}
            >
              {voiceOption}
            </button>
          ))}
        </div>
      )}

      {pendingClarification?.action === 'choose_language' && (
        <div className="mimo-card-sm" style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          {(['Auto-detect'] as const).map((langOpt) => (
            <button
              key={langOpt}
              type="button"
              className="mimo-chip"
              onClick={() => void executeCommand(langOpt)}
            >
              {langOpt}
            </button>
          ))}
          {SUPPORTED_LANGUAGES.map((language) => (
            <button
              key={language.code}
              type="button"
              className="mimo-chip"
              onClick={() => void executeCommand(language.name)}
            >
              {language.name}
              {language.nativeName !== language.name ? ` · ${language.nativeName}` : ''}
            </button>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        <button
          type="button"
          className="mimo-chip"
          style={{ background: '#fff', boxShadow: '0 4px 12px rgba(40,20,100,0.06)' }}
          disabled={processing || speaking}
          onClick={() => void triggerAssistantPrompt('What time should I set your alarm?', { action: 'set_alarm' })}
        >
          ⏰ Set an alarm
        </button>
        <button
          type="button"
          className="mimo-chip"
          style={{ background: '#fff', boxShadow: '0 4px 12px rgba(40,20,100,0.06)' }}
          disabled={processing || speaking}
          onClick={() => void executeCommand('Check the weather')}
        >
          ☀️ Check the weather
        </button>
        <button
          type="button"
          className="mimo-chip"
          style={{ background: '#fff', boxShadow: '0 4px 12px rgba(40,20,100,0.06)' }}
          disabled={processing || speaking}
          onClick={() =>
            void triggerAssistantPrompt(
              'Which voice style would you prefer: Friendly, Caring/Soft, Strict, or Motivational?',
              { action: 'choose_voice' }
            )
          }
        >
          🎙 Change my voice
        </button>
        <button
          type="button"
          className="mimo-chip"
          style={{ background: '#fff', boxShadow: '0 4px 12px rgba(40,20,100,0.06)' }}
          disabled={processing || speaking}
          onClick={() =>
            void triggerAssistantPrompt(
              `Which language would you like me to speak? Choose Auto-detect or one of: ${SUPPORTED_LANGUAGES.map((language) => language.name).join(', ')}.`,
              { action: 'choose_language' }
            )
          }
        >
          🌐 Change language
        </button>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!inputText.trim()) return;
            void executeCommand(inputText);
            setInputText('');
          }}
          className="mimo-input-wrap"
          style={{ background: '#fff' }}
        >
          <input
            type="text"
            placeholder='Try "Remind me to drink water at 4 PM"'
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
          />
          <button
            type="submit"
            aria-label="Send command"
            disabled={processing || speaking}
            style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', cursor: 'pointer', padding: 0 }}
          >
            <Send size={18} />
          </button>
        </form>

        {micNote && (
          <div style={{ fontSize: 12, color: micPermissionDenied ? '#c91d1d' : 'var(--mimo-muted)', textAlign: 'center' }}>
            {micNote}
            {micPermissionDenied && isAndroidVoiceBridgeAvailable() && (
              <div style={{ marginTop: 6 }}>
                <button
                  type="button"
                  className="mimo-chip"
                  onClick={() => void openNativeMicrophoneSettings()}
                >
                  Open App Settings
                </button>
              </div>
            )}
          </div>
        )}
        {voiceNotice && (
          <div style={{ fontSize: 11, color: 'var(--mimo-muted)', textAlign: 'center' }}>{voiceNotice}</div>
        )}
      </div>
    </div>
  );
};

export const RemindersListScreen: React.FC = () => {
  const {
    state,
    navigate,
    toggleReminderComplete,
    setEditingReminderId,
  } = useMimo();

  const [tab, setTab] = useState<'today' | 'upcoming'>('today');
  const t = getUIStrings(state.userPrefs.uiLanguage);
  const today = formatLocalYmd(new Date());

  const todayReminders = useMemo(
    () => state.reminders.filter((r) => r.dueDate === today),
    [state.reminders, today]
  );

  const upcomingGroups = useMemo(() => {
    const future = state.reminders
      .filter((r) => r.dueDate > today || !r.completed)
      .sort((a, b) => `${a.dueDate}T${a.dueTime}`.localeCompare(`${b.dueDate}T${b.dueTime}`));

    const map = new Map<string, Reminder[]>();
    future.forEach((r) => {
      const list = map.get(r.dueDate) ?? [];
      list.push(r);
      map.set(r.dueDate, list);
    });
    return [...map.entries()];
  }, [state.reminders, today]);

  const pendingUpcomingCount = state.reminders.filter((r) => !r.completed).length;

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <MimiCharacter expression="happy" size={48} interactiveLook={false} />
          <div>
            <h1 className="mimo-title-violet" style={{ fontSize: 27 }}>
              {tab === 'today' ? t.myReminders : t.upcoming}
            </h1>
            {tab === 'upcoming' && (
              <span
                style={{
                  display: 'inline-block',
                  background: '#ece6ff',
                  color: 'var(--mimo-primary)',
                  fontSize: 12,
                  fontWeight: 700,
                  padding: '2px 10px',
                  borderRadius: 999,
                  marginTop: 2,
                }}
              >
                {pendingUpcomingCount} pending
              </span>
            )}
          </div>
        </div>

      </div>

      {/* Segmented Toggle */}
      <div
        style={{
          background: '#fff',
          borderRadius: 999,
          padding: 4,
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          boxShadow: '0 6px 20px rgba(40,20,100,0.06)',
        }}
      >
        {(['today', 'upcoming'] as const).map((k) => {
          const active = tab === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              style={{
                border: 'none',
                borderRadius: 999,
                padding: '10px 14px',
                fontFamily: 'inherit',
                fontWeight: 700,
                fontSize: 14,
                cursor: 'pointer',
                background: active ? 'var(--mimo-primary)' : 'transparent',
                color: active ? '#fff' : 'var(--mimo-muted)',
              }}
            >
              {k === 'today' ? t.today : t.upcoming}
            </button>
          );
        })}
      </div>

      {tab === 'today' ? (
        todayReminders.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16, paddingTop: 28 }}>
            <MimiCharacter expression="happy" size={160} />
            <div className="mimo-speech-bubble" style={{ maxWidth: 290 }}>
              "Nothing to remember yet. Want me to add one?"
            </div>
            <button
              type="button"
              className="mimo-btn-primary"
              style={{ width: 'auto', padding: '14px 28px' }}
              onClick={() => {
                setEditingReminderId(null);
                navigate('reminder_form');
              }}
            >
              <Plus size={18} /> {t.addReminder}
            </button>
          </div>
        ) : (
          <>
            {todayReminders.map((rem) => (
              <div key={rem.id} className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <button
                  type="button"
                  onClick={() => toggleReminderComplete(rem.id)}
                  aria-label={`Mark ${rem.title} complete`}
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: '50%',
                    border: '2px solid var(--mimo-primary)',
                    background: rem.completed ? 'var(--mimo-primary)' : 'transparent',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                >
                  {rem.completed && <Check size={14} color="var(--mimo-on-primary)" />}
                </button>
                <div style={{ flex: 1, opacity: rem.completed ? 0.55 : 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 15, textDecoration: rem.completed ? 'line-through' : 'none' }}>
                    {rem.title}
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginTop: 2 }}>
                    {formatDueTime12h(rem.dueTime)} · {categoryLabel(rem.category)}
                  </div>
                </div>
                {categoryIcon(rem.category)}
                <button
                  type="button"
                  className="mimo-icon-circle"
                  style={{ width: 32, height: 32, background: '#f2eeff', boxShadow: 'none' }}
                  onClick={() => {
                    setEditingReminderId(rem.id);
                    navigate('reminder_form');
                  }}
                  aria-label={`Edit ${rem.title}`}
                >
                  <Pencil size={14} color="var(--mimo-primary)" />
                </button>
              </div>
            ))}

            <button
              type="button"
              className="mimo-btn-primary"
              onClick={() => {
                setEditingReminderId(null);
                navigate('reminder_form');
              }}
            >
              <Plus size={18} /> {t.addReminder}
            </button>

            <div className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'rgba(255,255,255,0.75)' }}>
              <MimiCharacter expression="caring" size={42} interactiveLook={false} />
              <div style={{ fontSize: 13.5, color: 'var(--mimo-text)' }}>
                "Stay hydrated today! I'll remind you right on time."
              </div>
            </div>
          </>
        )
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {upcomingGroups.map(([dateKey, items]) => (
            <div key={dateKey} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, fontWeight: 700 }}>
                <span style={{ color: 'var(--mimo-muted)', textTransform: 'uppercase' }}>
                  {dateKey === today ? 'TODAY' : dateKey}
                </span>
                <span style={{ color: 'var(--mimo-primary)' }}>{items.length} reminders</span>
              </div>
              {items.map((rem) => (
                <div key={rem.id} className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <button
                    type="button"
                    onClick={() => toggleReminderComplete(rem.id)}
                    style={{
                      width: 26,
                      height: 26,
                      borderRadius: '50%',
                      border: '2px solid var(--mimo-primary)',
                      background: rem.completed ? 'var(--mimo-primary)' : 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                    }}
                    aria-label={`Toggle ${rem.title}`}
                  >
                    {rem.completed && <Check size={14} color="var(--mimo-on-primary)" />}
                  </button>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 700, fontSize: 15 }}>{rem.title}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>
                      {formatDueTime12h(rem.dueTime)} · {categoryLabel(rem.category)}
                    </div>
                  </div>
                  {categoryIcon(rem.category)}
                  <button
                    type="button"
                    className="mimo-icon-circle"
                    style={{ width: 32, height: 32, background: '#f2eeff', boxShadow: 'none' }}
                    onClick={() => {
                      setEditingReminderId(rem.id);
                      navigate('reminder_form');
                    }}
                    aria-label={`Edit ${rem.title}`}
                  >
                    <Pencil size={14} color="var(--mimo-primary)" />
                  </button>
                </div>
              ))}
            </div>
          ))}

          <button
            type="button"
            className="mimo-btn-primary"
            onClick={() => {
              setEditingReminderId(null);
              navigate('reminder_form');
            }}
          >
            <Plus size={18} /> {t.addReminder}
          </button>
        </div>
      )}
    </div>
  );
};

export const ReminderFormScreen: React.FC = () => {
  const { state, editingReminderId, saveReminder, saveReminderAndNotify, deleteReminder, navigate } = useMimo();
  const existing = editingReminderId ? state.reminders.find((r) => r.id === editingReminderId) : null;

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [dueDate, setDueDate] = useState(existing?.dueDate ?? formatLocalYmd(new Date()));
  const [dueTime, setDueTime] = useState(existing?.dueTime ?? '08:00');
  const [category, setCategory] = useState<ReminderCategory>(existing?.category ?? 'personal_care');
  const [repeatRule, setRepeatRule] = useState<ReminderRepeat>(existing?.repeatRule ?? 'never');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [timeDraftHour, setTimeDraftHour] = useState('8');
  const [timeDraftMinute, setTimeDraftMinute] = useState('00');
  const [timeDraftPeriod, setTimeDraftPeriod] = useState<'AM' | 'PM'>('AM');
  const [formError, setFormError] = useState<string | null>(null);

  const categories: ReminderCategory[] = ['personal_care', 'study', 'work', 'health', 'other'];
  const repeats: ReminderRepeat[] = ['never', 'daily', 'weekly'];

  const handleSave = async () => {
    if (!title.trim()) {
      setFormError('Enter a title for this reminder.');
      return;
    }
    if (!isValidReminderDate(dueDate)) {
      setFormError('Choose a valid date.');
      return;
    }
    if (!isValidReminderTime(dueTime)) {
      setFormError('Choose a valid time.');
      return;
    }
    const duplicate = state.reminders.some(
      (reminder) =>
        reminder.id !== existing?.id &&
        reminder.title.trim().toLocaleLowerCase() === title.trim().toLocaleLowerCase() &&
        reminder.dueDate === dueDate &&
        reminder.dueTime === dueTime
    );
    if (duplicate) {
      setFormError('A reminder with this title, date, and time already exists.');
      return;
    }
    setFormError(null);
    const payload = {
      title: title.trim(),
      description: description.trim(),
      dueDate,
      dueTime,
      category,
      repeatRule,
    };
    if (Capacitor.isNativePlatform()) {
      const { scheduleResult } = await saveReminderAndNotify(payload, existing?.id ?? null);
      if (!scheduleResult.scheduled) {
        setFormError(
          `Reminder saved, but Android notification could not be scheduled: ${scheduleResult.reason ?? 'Check notification permission.'}`
        );
        return;
      }
    } else {
      saveReminder(payload, existing?.id ?? null);
    }
    navigate('reminders');
  };

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('reminders')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 23 }}>
          {existing ? 'Edit Reminder' : 'Add Reminder'}
        </h1>
      </div>

      {!existing && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <MimiCharacter expression="idle" size={56} />
          <div className="mimo-speech-bubble" style={{ flex: 1, padding: '10px 14px', fontSize: 14 }}>
            "What should I remind you about?"
          </div>
        </div>
      )}

      {formError && (
        <div role="alert" style={{ color: '#b91c1c', fontSize: 13, fontWeight: 600, paddingInline: 4 }}>
          {formError}
        </div>
      )}

      <div className="mimo-card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Reminder Title
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <input
              type="text"
              placeholder="Enter reminder title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormError(null);
              }}
            />
          </div>
        </label>

        <label style={{ fontSize: 14, fontWeight: 600 }}>
          Description (optional)
          <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
            <input
              type="text"
              placeholder="Notes or details"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </label>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <label style={{ fontSize: 14, fontWeight: 600 }}>
            Date
            <div className="mimo-input-wrap" style={{ marginTop: 6 }}>
              <Calendar size={16} color="var(--mimo-primary)" />
              <input
                type="date"
                aria-label="Reminder date"
                value={dueDate}
                onChange={(e) => {
                  setDueDate(e.target.value);
                  setFormError(null);
                }}
              />
            </div>
            <div className="mimo-subtitle" style={{ fontSize: 12, marginTop: 5 }}>
              {isValidReminderDate(dueDate) ? formatDueDate(dueDate) : 'Select a date'}
            </div>
          </label>

          <label style={{ fontSize: 14, fontWeight: 600 }}>
            Time
            <button
              type="button"
              className="mimo-input-wrap"
              aria-label="Choose reminder time"
              onClick={() => {
                const [hourText, minuteText] = dueTime.split(':');
                const hour = Number(hourText);
                setTimeDraftHour(String(hour % 12 || 12));
                setTimeDraftMinute(minuteText ?? '00');
                setTimeDraftPeriod(hour >= 12 ? 'PM' : 'AM');
                setShowTimePicker(true);
              }}
              style={{
                width: '100%',
                marginTop: 6,
                border: '1px solid #e3dcff',
                cursor: 'pointer',
                fontFamily: 'inherit',
                fontSize: 15,
                color: 'var(--mimo-text)',
                textAlign: 'left',
              }}
            >
              <Clock size={16} color="var(--mimo-primary)" />
              <span>{formatDueTime12h(dueTime)}</span>
            </button>
          </label>
        </div>

        <div>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Category</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                className={`mimo-chip ${category === c ? 'active' : ''}`}
                onClick={() => setCategory(c)}
              >
                {categoryLabel(c)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Repeat</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
            {repeats.map((r) => (
              <button
                key={r}
                type="button"
                className={`mimo-chip ${repeatRule === r ? 'active' : ''}`}
                onClick={() => setRepeatRule(r)}
                style={{ textTransform: 'capitalize' }}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" className="mimo-btn-primary" onClick={() => void handleSave()}>
          {existing ? 'Save Changes' : 'Save Reminder'}
        </button>
        {existing && (
          <button
            type="button"
            className="mimo-btn-secondary"
            style={{ color: 'var(--mimo-danger)', borderColor: '#f5c2c2' }}
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 size={16} /> Delete Reminder
          </button>
        )}
      </div>

      {showTimePicker && (
        <div className="mimo-modal-backdrop" role="presentation">
          <div className="mimo-modal-card" role="dialog" aria-modal="true" aria-labelledby="reminder-time-title">
            <h2 id="reminder-time-title" style={{ margin: '0 0 16px', fontSize: 20 }}>Select time</h2>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 10, textAlign: 'left' }}>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Hour
                <select
                  aria-label="Hour"
                  value={timeDraftHour}
                  onChange={(event) => setTimeDraftHour(event.target.value)}
                  className="mimo-time-select"
                >
                  {Array.from({ length: 12 }, (_, index) => String(index + 1)).map((hour) => (
                    <option key={hour} value={hour}>{hour}</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Minute
                <select
                  aria-label="Minute"
                  value={timeDraftMinute}
                  onChange={(event) => setTimeDraftMinute(event.target.value)}
                  className="mimo-time-select"
                >
                  {Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, '0')).map((minute) => (
                    <option key={minute} value={minute}>{minute}</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 700 }}>
                Period
                <select
                  aria-label="AM or PM"
                  value={timeDraftPeriod}
                  onChange={(event) => setTimeDraftPeriod(event.target.value as 'AM' | 'PM')}
                  className="mimo-time-select"
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 20 }}>
              <button type="button" className="mimo-btn-secondary" onClick={() => setShowTimePicker(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="mimo-btn-primary"
                onClick={() => {
                  const hour12 = Number(timeDraftHour) % 12;
                  const hour24 = hour12 + (timeDraftPeriod === 'PM' ? 12 : 0);
                  setDueTime(`${String(hour24).padStart(2, '0')}:${timeDraftMinute}`);
                  setFormError(null);
                  setShowTimePicker(false);
                }}
              >
                Set time
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && existing && (
        <div className="mimo-modal-backdrop">
          <div className="mimo-modal-card">
            <MimiCharacter expression="concerned" size={96} />
            <h2 style={{ margin: '12px 0 6px', fontSize: 22 }}>Delete this reminder?</h2>
            <p className="mimo-subtitle">This reminder won't notify you anymore.</p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 20 }}>
              <button type="button" className="mimo-btn-secondary" onClick={() => setConfirmDelete(false)}>
                Cancel
              </button>
              <button
                type="button"
                className="mimo-btn-primary"
                style={{ background: '#c91d1d' }}
                onClick={() => {
                  deleteReminder(existing.id);
                  setConfirmDelete(false);
                  navigate('reminders');
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
