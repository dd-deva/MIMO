import { detectSpokenLanguage, getLanguageForLocale, normalizeProfileName, SUPPORTED_LANGUAGES } from '../i18n/languages';
import { formatLocalYmd, formatTime12h } from './alarmEngine';
import { isValidReminderDate, isValidReminderTime } from './reminderEngine';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { parseTimeFromText, parseVoiceCommand } from './voiceCommandEngine';
import { fetchWeatherByCity } from './weatherService';
import type {
  Alarm,
  MimiExpression,
  PersonalityType,
  Reminder,
  ReminderCategory,
  VoiceTone,
  WeatherState,
} from '../types/mimo';

function isReminderCategory(value: unknown): value is ReminderCategory {
  return value === 'personal_care' || value === 'study' || value === 'work' || value === 'health' || value === 'other';
}

export interface AssistantTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface AssistantPendingClarification {
  action:
    | 'set_alarm'
    | 'set_alarm_ampm'
    | 'create_reminder'
    | 'choose_voice'
    | 'choose_language'
    | 'enter_weather_city';
  draftTitle?: string;
  draftHour?: number;
  draftMinute?: number;
}

export type AssistantPendingConfirmation =
  | { action: 'set_alarm'; hour: number; minute: number; label: string; repeatDays: number[] }
  | {
      action: 'create_reminder';
      title: string;
      dueDate: string;
      dueTime: string;
      category: ReminderCategory;
    }
  | { action: 'complete_reminder'; reminderId: string; title: string };

export interface AssistantToolActions {
  saveAlarm: (input: {
    hour: number;
    minute: number;
    label: string;
    repeatDays: number[];
    enabled: boolean;
    voiceStyle: 'gentle' | 'cheerful' | 'motivational' | 'soft_calm';
  }) => Alarm;
  requestDeleteAlarm: (alarm: Alarm) => void;
  saveReminder: (input: {
    title: string;
    description: string;
    dueDate: string;
    dueTime: string;
    category: ReminderCategory;
    repeatRule: 'never' | 'daily' | 'weekly';
  }) => Reminder;
  toggleReminderComplete: (id: string) => void;
  refreshWeather: () => Promise<WeatherState | void>;
  updateVoicePrefs: (patch: {
    voiceTone?: VoiceTone;
    personality?: PersonalityType;
  }) => void;
  updateSpokenLanguage: (bcp47: string) => void;
  openSleepSetup: () => void;
}

export interface AssistantExecutionResult {
  reply: string;
  expression: MimiExpression;
  usedBackendAi: boolean;
  detectedLanguage?: string;
  pendingClarification: AssistantPendingClarification | null;
  pendingConfirmation?: AssistantPendingConfirmation | null;
}

function getConfirmationReply(action: AssistantPendingConfirmation, langCode: string): string {
  const base = langCode.split('-')[0].toLowerCase();
  if (base === 'ta') {
    if (action.action === 'set_alarm') return `இந்த அலாரத்தை அமைக்கலாமா?`;
    if (action.action === 'create_reminder') return `"${action.title}" நினைவூட்டலைச் சேர்க்கலாமா?`;
    return `"${action.title}" நினைவூட்டலை முடிந்ததாகக் குறிக்கலாமா?`;
  }
  if (base === 'hi') {
    if (action.action === 'set_alarm') return 'क्या मैं यह अलार्म सेट करूँ?';
    if (action.action === 'create_reminder') return `क्या मैं "${action.title}" रिमाइंडर जोड़ दूँ?`;
    return `क्या मैं "${action.title}" रिमाइंडर को पूरा चिह्नित करूँ?`;
  }
  if (base === 'ml') {
    if (action.action === 'set_alarm') return 'ഈ അലാം സെറ്റ് ചെയ്യട്ടെ?';
    if (action.action === 'create_reminder') return `"${action.title}" ഓർമ്മപ്പെടുത്തൽ ചേർക്കട്ടെ?`;
    return `"${action.title}" പൂർത്തിയായതായി അടയാളപ്പെടുത്തട്ടെ?`;
  }
  if (base === 'te') {
    if (action.action === 'set_alarm') return 'ఈ అలారం సెట్ చేయమంటారా?';
    if (action.action === 'create_reminder') return `"${action.title}" రిమైండర్ జోడించమంటారా?`;
    return `"${action.title}" పూర్తయినట్లు గుర్తించమంటారా?`;
  }
  if (base === 'kn') {
    if (action.action === 'set_alarm') return 'ಈ ಅಲಾರಂ ಅನ್ನು ಸೆಟ್ ಮಾಡಲೇ?';
    if (action.action === 'create_reminder') return `"${action.title}" ಜ್ಞಾಪನೆಯನ್ನು ಸೇರಿಸಲೇ?`;
    return `"${action.title}" ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಲೇ?`;
  }
  if (action.action === 'set_alarm') {
    const time = formatTime12h(action.hour, action.minute);
    return `Should I set the "${action.label}" alarm for ${time.time} ${time.period}?`;
  }
  if (action.action === 'create_reminder') {
    const [hour, minute] = action.dueTime.split(':').map(Number);
    const time = formatTime12h(hour, minute);
    return `Should I add "${action.title}" for ${action.dueDate} at ${time.time} ${time.period}?`;
  }
  return `Should I mark "${action.title}" as complete?`;
}

function summarizeReminders(
  reminders: Reminder[],
  scope: 'today' | 'completed' | 'remaining' | 'meetings' | 'next'
): string {
  const today = formatLocalYmd(new Date());
  const todayList = reminders.filter((r) => r.dueDate === today);
  const completedToday = todayList.filter((r) => r.completed);
  const remainingToday = todayList.filter((r) => !r.completed);

  if (scope === 'completed') {
    if (completedToday.length === 0) {
      return `You haven't completed any of today's ${todayList.length} tasks yet.`;
    }
    return `You have completed ${completedToday.length} of ${todayList.length} tasks today: ${completedToday
      .map((r) => r.title)
      .join(', ')}.`;
  }

  if (scope === 'remaining') {
    if (remainingToday.length === 0) {
      return todayList.length > 0
        ? `All ${todayList.length} tasks for today are complete!`
        : 'You have no tasks scheduled for today.';
    }
    const pct = Math.round((completedToday.length / Math.max(1, todayList.length)) * 100);
    return `${remainingToday.length} of ${todayList.length} tasks remaining today (${pct}% done): ${remainingToday
      .map((r) => r.title)
      .join(', ')}.`;
  }

  if (scope === 'meetings') {
    const meetings = todayList.filter((r) => /meeting|call|sync|appointment|standup/i.test(`${r.title} ${r.description}`));
    if (meetings.length === 0) {
      return 'You have no meetings saved in your reminders for today.';
    }
    return `You have ${meetings.length} meeting reminder${meetings.length > 1 ? 's' : ''} today: ${meetings
      .map((m) => `${m.title} at ${m.dueTime}`)
      .join(', ')}.`;
  }

  if (scope === 'next') {
    const next = remainingToday.sort((a, b) => a.dueTime.localeCompare(b.dueTime))[0];
    if (!next) {
      return 'Your today list is clear! Want to add a new reminder or relax?';
    }
    return `Your next task is "${next.title}" at ${next.dueTime}. Let's get that done!`;
  }

  if (remainingToday.length === 0) {
    return todayList.length > 0
      ? `All ${todayList.length} reminders for today are already completed!`
      : 'You have no reminders scheduled for today.';
  }
  return `You have ${remainingToday.length} pending reminders today: ${remainingToday
    .map((r) => `${r.title} (${r.dueTime})`)
    .join(', ')}.`;
}

export async function runMimiAssistantTurn(params: {
  input: string;
  userName: string;
  spokenLanguage: string;
  autoDetectLanguage?: boolean;
  conversationLanguage?: string | null;
  personality: PersonalityType;
  voiceStyle: 'gentle' | 'cheerful' | 'motivational' | 'soft_calm';
  alarms: Alarm[];
  reminders: Reminder[];
  weather: WeatherState;
  history: AssistantTurn[];
  pendingClarification: AssistantPendingClarification | null;
  actions: AssistantToolActions;
}): Promise<AssistantExecutionResult> {
  const raw = params.input.trim();
  const todayStr = formatLocalYmd(new Date());
  const isAuto = params.autoDetectLanguage || params.spokenLanguage.toLowerCase() === 'auto';
  const detectedFromInput = detectSpokenLanguage(raw);
  const resolvedLanguage = isAuto
    ? detectedFromInput ?? params.conversationLanguage ?? 'en-US'
    : params.spokenLanguage;
  // Handle clear reminder commands locally before calling backend AI
  const earlyParsed = parseVoiceCommand(raw, params.alarms);

  if (earlyParsed.intent.type === 'create_reminder') {
    const intent = earlyParsed.intent;
    const pendingConfirmation: AssistantPendingConfirmation = {
      action: 'create_reminder',
      title: intent.title,
      dueDate: intent.dueDate,
      dueTime: intent.dueTime,
      category: 'personal_care',
    };

    return {
      reply: getConfirmationReply(pendingConfirmation, resolvedLanguage),
      expression: 'idle',
      usedBackendAi: false,
      detectedLanguage: resolvedLanguage,
      pendingClarification: null,
      pendingConfirmation,
    };
  }

  // Resolve pending multi-turn clarification first if user supplied time, title, voice, or language
  if (params.pendingClarification) {
    if (params.pendingClarification.action === 'choose_voice') {
      const lowerRaw = raw.toLowerCase();
      let picked: PersonalityType | null = null;
      if (/\bfriendly\b/i.test(lowerRaw)) picked = 'friendly';
      else if (/\bcalm\b/i.test(lowerRaw)) picked = 'calm';
      else if (/\b(caring|soft|gentle)\b/i.test(lowerRaw)) picked = 'caring';
      else if (/\bstrict\b/i.test(lowerRaw)) picked = 'strict';
      else if (/\bmotivational\b/i.test(lowerRaw)) picked = 'motivational';

      if (picked) {
        const toneMap: Record<PersonalityType, VoiceTone> = {
          friendly: 'natural',
          caring: 'soft',
          calm: 'soft',
          strict: 'firm',
          motivational: 'energetic',
        };
        params.actions.updateVoicePrefs({ personality: picked, voiceTone: toneMap[picked] });
        const label =
          picked === 'caring'
            ? 'Caring / Soft'
            : picked.charAt(0).toUpperCase() + picked.slice(1);
        return {
          reply: `Got it! Switched my voice to ${label}. All future replies and alarms will use this style.`,
          expression: picked === 'strict' ? 'strict' : 'caring',
          usedBackendAi: false,
          detectedLanguage: resolvedLanguage,
          pendingClarification: null,
        };
      }
      return {
        reply: 'Please choose Friendly, Calm, Caring / Soft (Gentle), Strict, or Motivational.',
        expression: 'idle',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: { action: 'choose_voice' },
      };
    }

    if (params.pendingClarification.action === 'enter_weather_city') {
      const cityWeather = await fetchWeatherByCity(raw);
      const reply =
        cityWeather.status === 'ready'
          ? `It's ${cityWeather.temperatureC}°C (${cityWeather.summary}) in ${cityWeather.locationLabel ?? raw}.`
          : cityWeather.errorMessage || `I couldn't fetch weather for "${raw}". Please try another city name.`;
      return {
        reply,
        expression: cityWeather.status === 'ready' ? 'happy' : 'concerned',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: cityWeather.status === 'ready' ? null : { action: 'enter_weather_city' },
      };
    }

    if (params.pendingClarification.action === 'set_alarm_ampm') {
      const draftHour = params.pendingClarification.draftHour ?? 7;
      const draftMinute = params.pendingClarification.draftMinute ?? 0;
      const hasAm = /\b(a\.?m\.?|morning)\b/i.test(raw);
      const hasPm = /\b(p\.?m\.?|evening|night|afternoon)\b/i.test(raw);
      if (!hasAm && !hasPm) {
        const h12 = draftHour % 12 === 0 ? 12 : draftHour % 12;
        return {
          reply: `Did you mean ${h12}:${String(draftMinute).padStart(2, '0')} AM or PM?`,
          expression: 'idle',
          usedBackendAi: false,
          detectedLanguage: resolvedLanguage,
          pendingClarification: params.pendingClarification,
        };
      }
      let finalHour = draftHour % 12;
      if (hasPm) finalHour += 12;
      const pendingConfirmation: AssistantPendingConfirmation = {
        action: 'set_alarm',
        hour: finalHour,
        minute: draftMinute,
        label: 'Voice Alarm',
        repeatDays: [1, 2, 3, 4, 5],
      };
      return {
        reply: getConfirmationReply(pendingConfirmation, resolvedLanguage),
        expression: 'idle',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: null,
        pendingConfirmation,
      };
    }

    if (params.pendingClarification.action === 'choose_language') {
      const lowerRaw = raw.toLowerCase();
      if (/\b(auto|automatic|detect)\b/i.test(lowerRaw)) {
        params.actions.updateSpokenLanguage('auto');
        return {
          reply: 'Switched to Auto-detect! Speak in English, Tamil, Hindi, or any supported language and I will match it.',
          expression: 'happy',
          usedBackendAi: false,
          detectedLanguage: 'auto',
          pendingClarification: null,
        };
      }
      const matched = SUPPORTED_LANGUAGES.find(
        (l) => lowerRaw.includes(l.name.toLowerCase()) || lowerRaw.includes(l.nativeName.toLowerCase()) || lowerRaw.includes(l.bcp47.toLowerCase())
      );
      if (matched) {
        params.actions.updateSpokenLanguage(matched.bcp47);
        const confirmMap: Record<string, string> = {
          ta: 'சரி! இனி தமிழ் மொழியில் பேசுகிறேன்.',
          hi: 'ठीक है! अब मैं हिन्दी में बात करूँगी।',
          ml: 'ശരി! ഇനി മലയാളത്തിൽ സംസാരിക്കാം.',
          te: 'సరే! ఇకపై తెలుగులో మాట్లాడుతాను.',
          kn: 'ಸರಿ! ಇನ್ನು ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡುತ್ತೇನೆ.',
        };
        return {
          reply: confirmMap[matched.code] ?? `Language updated to ${matched.name}! I'll speak ${matched.name} from now on.`,
          expression: 'happy',
          usedBackendAi: false,
          detectedLanguage: matched.bcp47,
          pendingClarification: null,
        };
      }
      return {
        reply: 'Which language would you like? Try English, Tamil, Hindi, Malayalam, Telugu, Kannada, French, or Spanish.',
        expression: 'idle',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: { action: 'choose_language' },
      };
    }

    const time = parseTimeFromText(raw);
    if (params.pendingClarification.action === 'set_alarm' && time) {
      const explicitPeriod = /\b(a\.?m\.?|p\.?m\.?|morning|afternoon|evening|night)\b/i.test(raw);
      if (!explicitPeriod && time.hour >= 1 && time.hour <= 12) {
        return {
          reply: `Did you mean ${time.hour}:${String(time.minute).padStart(2, '0')} AM or PM?`,
          expression: 'idle',
          usedBackendAi: false,
          detectedLanguage: resolvedLanguage,
          pendingClarification: {
            action: 'set_alarm_ampm',
            draftHour: time.hour,
            draftMinute: time.minute,
          },
        };
      }
      const pendingConfirmation: AssistantPendingConfirmation = {
        action: 'set_alarm',
        hour: time.hour,
        minute: time.minute,
        label: 'Voice Alarm',
        repeatDays: [1, 2, 3, 4, 5],
      };
      return {
        reply: getConfirmationReply(pendingConfirmation, resolvedLanguage),
        expression: 'idle',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: null,
        pendingConfirmation,
      };
    }
    if (params.pendingClarification.action === 'create_reminder' && raw) {
      const dueTime = time ? `${String(time.hour).padStart(2, '0')}:${String(time.minute).padStart(2, '0')}` : '16:00';
      const title =
        params.pendingClarification.draftTitle ??
        (raw.replace(/\bat\s+\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)?/i, '').trim() || raw);
      const pendingConfirmation: AssistantPendingConfirmation = {
        action: 'create_reminder',
        title: title.charAt(0).toUpperCase() + title.slice(1),
        dueDate: todayStr,
        dueTime,
        category: 'personal_care',
      };
      return {
        reply: getConfirmationReply(pendingConfirmation, resolvedLanguage),
        expression: 'idle',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: null,
        pendingConfirmation,
      };
    }
  }

  if (earlyParsed.intent.type === 'chat' && earlyParsed.intent.topic !== 'general') {
    const base = resolvedLanguage.split('-')[0].toLowerCase();
    const cleanName = normalizeProfileName(params.userName);
    const localizedReply =
      base === 'ta'
        ? earlyParsed.intent.topic === 'greeting'
          ? `வணக்கம்${cleanName ? ` ${cleanName}` : ''}! நான் மிமி. அலாரம், நினைவூட்டல் அல்லது பொது கேள்விகள் எதுவும் கேளுங்கள்!`
          : earlyParsed.intent.topic === 'wellbeing'
            ? 'நான் நலமாக இருக்கிறேன்! நீங்கள் எப்படி இருக்கிறீர்கள்? இன்னைக்கு என்ன உதவி செய்யட்டும்?'
            : 'நீங்கள் சிறப்பாக செயல்படுவீர்கள்! ஒரு சிறிய அடி எடுத்து வையுங்கள், நான் கூடவே இருக்கிறேன்!'
        : base === 'hi'
          ? earlyParsed.intent.topic === 'greeting'
            ? `नमस्ते${cleanName ? ` ${cleanName}` : ''}! मैं मिमी हूँ। अलार्म, रिमाइंडर या कोई भी सवाल पूछें!`
            : earlyParsed.intent.topic === 'wellbeing'
              ? 'मैं बिल्कुल ठीक हूँ! आप कैसे हैं? आज मैं आपकी क्या मदद कर सकती हूँ?'
              : 'आप ज़रूर कर सकते हैं! बस एक छोटा कदम उठाएँ, मैं आपके साथ हूँ!'
          : earlyParsed.reply.replace(
              /^Hey there! Ready whenever you are—need an alarm, a reminder, or a quick chat\?$/,
              `Hey${cleanName ? `, ${cleanName}` : ''}! I'm doing great and ready to help. What would you like to do today?`
            );
    return {
      reply: localizedReply,
      expression: earlyParsed.expression,
      usedBackendAi: false,
      detectedLanguage: resolvedLanguage,
      pendingClarification: null,
    };
  }

  if (
    earlyParsed.intent.type === 'clarify' &&
    (earlyParsed.intent.pendingAction === 'set_alarm' || earlyParsed.intent.pendingAction === 'choose_voice')
  ) {
    return {
      reply: earlyParsed.reply,
      expression: earlyParsed.expression,
      usedBackendAi: false,
      detectedLanguage: resolvedLanguage,
      pendingClarification: { action: earlyParsed.intent.pendingAction },
    };
  }

  let backendReason: string | null = null;
  const canTryBackend =
    Boolean(isSupabaseConfigured && supabase) &&
    earlyParsed.intent.type === 'chat' &&
    earlyParsed.intent.topic === 'general' &&
    (typeof navigator === 'undefined' || navigator.onLine);
  let hasAuthSession = false;

  if (canTryBackend && supabase) {
    try {
      const { data, error } = await supabase.auth.getSession();
      hasAuthSession = Boolean(data.session);
      if (error) backendReason = error.message;
      else if (!data.session) backendReason = 'authentication_required';
    } catch {
      backendReason = 'authentication_session_unavailable';
    }
  }

  // 1. Try secure Supabase Edge Function AI model with structured tool calling when online & configured
  if (canTryBackend && hasAuthSession && supabase) {
    try {
      const now = new Date();
      const { data, error } = await supabase.functions.invoke('mimi-assistant', {
        body: {
          prompt: raw,
          userName: params.userName,
          personality: params.personality,
          spokenLanguage: isAuto ? 'auto' : resolvedLanguage,
          autoDetectLanguage: isAuto,
          detectedLanguage: resolvedLanguage,
          localDate: todayStr,
          localTime: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
          alarms: params.alarms.map((a) => ({
            id: a.id,
            hour: a.hour,
            minute: a.minute,
            label: a.label,
            enabled: a.enabled,
            repeatDays: a.repeatDays,
          })),
          reminders: params.reminders.map((r) => ({
            id: r.id,
            title: r.title,
            dueDate: r.dueDate,
            dueTime: r.dueTime,
            completed: r.completed,
            category: r.category,
          })),
          weather:
            params.weather.status === 'ready'
              ? {
                  temperatureC: params.weather.temperatureC,
                  summary: params.weather.summary,
                  locationLabel: params.weather.locationLabel,
                }
              : { status: params.weather.status },
          history: params.history.slice(-8),
        },
      });

      if (data && typeof data.reason === 'string') {
        backendReason = data.reason;
      }

      if (error) backendReason = error.message;

      if (!error && data && (data.reply || data.toolCall)) {
        const toolCall = data.toolCall as { name: string; args?: Record<string, unknown> } | null;
        if (toolCall) {
          const args = toolCall.args ?? {};
          switch (toolCall.name) {
            case 'set_alarm': {
              const hour = Number(args.hour);
              const minute = Number(args.minute ?? 0);
              if (Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isInteger(minute) && minute >= 0 && minute <= 59) {
                const pendingConfirmation: AssistantPendingConfirmation = {
                  action: 'set_alarm',
                  hour,
                  minute,
                  label: typeof args.label === 'string' && args.label ? args.label : 'Voice Alarm',
                  repeatDays: Number(args.dateOffsetDays) > 0 ? [] : [1, 2, 3, 4, 5],
                };
                return {
                  reply: getConfirmationReply(pendingConfirmation, params.spokenLanguage),
                  expression: 'idle',
                  usedBackendAi: true,
                  pendingClarification: null,
                  pendingConfirmation,
                };
              }
              break;
            }
            case 'delete_alarm': {
              const h = typeof args.hour === 'number' ? args.hour : null;
              const m = typeof args.minute === 'number' ? args.minute : 0;
              const match =
                h !== null
                  ? params.alarms.find((a) => a.hour === h && a.minute === m)
                  : params.alarms[0];
              if (match) {
                params.actions.requestDeleteAlarm(match);
                return {
                  reply:
                    params.spokenLanguage.split('-')[0].toLowerCase() === 'ta'
                      ? `"${match.label}" அலாரத்தை நீக்கலாமா?`
                      : params.spokenLanguage.split('-')[0].toLowerCase() === 'hi'
                        ? `क्या मैं "${match.label}" अलार्म हटाऊँ?`
                        : `Please confirm if you want me to delete "${match.label}".`,
                  expression: 'concerned',
                  usedBackendAi: true,
                  pendingClarification: null,
                };
              }
              break;
            }
            case 'create_reminder': {
              const title = typeof args.title === 'string' ? args.title.trim() : '';
              const dueTime = typeof args.dueTime === 'string' ? args.dueTime : '16:00';
              const dueDate = typeof args.dueDate === 'string' ? args.dueDate : todayStr;
              const category =
                args.category === undefined
                  ? 'personal_care'
                  : isReminderCategory(args.category)
                    ? args.category
                    : null;
              if (title && category && isValidReminderDate(dueDate) && isValidReminderTime(dueTime)) {
                const pendingConfirmation: AssistantPendingConfirmation = {
                  action: 'create_reminder',
                  title,
                  dueDate,
                  dueTime,
                  category,
                };
                return {
                  reply: getConfirmationReply(pendingConfirmation, params.spokenLanguage),
                  expression: 'idle',
                  usedBackendAi: true,
                  pendingClarification: null,
                  pendingConfirmation,
                };
              }
              break;
            }
            case 'complete_reminder': {
              const q = String(args.title ?? '').toLowerCase();
              const match = params.reminders.find((r) => !r.completed && r.title.toLowerCase().includes(q));
              if (match && q) {
                const pendingConfirmation: AssistantPendingConfirmation = {
                  action: 'complete_reminder',
                  reminderId: match.id,
                  title: match.title,
                };
                return {
                  reply: getConfirmationReply(pendingConfirmation, params.spokenLanguage),
                  expression: 'idle',
                  usedBackendAi: true,
                  pendingClarification: null,
                  pendingConfirmation,
                };
              }
              break;
            }
            case 'get_weather': {
              const refreshed = await params.actions.refreshWeather();
              const w = refreshed ?? params.weather;
              if (w.status === 'permission_denied') {
                return {
                  reply:
                    'Location permission is not enabled. Allow location in Settings, or tell me a city name (like Chennai or London) to check the weather.',
                  expression: 'concerned',
                  usedBackendAi: true,
                  pendingClarification: { action: 'enter_weather_city' },
                };
              }
              const weatherReply =
                w.status === 'ready'
                  ? `It's ${w.temperatureC}°C (${w.summary})${w.locationLabel ? ` in ${w.locationLabel}` : ''}.`
                  : w.errorMessage || 'Weather data is currently unavailable.';
              return {
                reply: weatherReply,
                expression: w.status === 'ready' ? 'happy' : 'concerned',
                usedBackendAi: true,
                pendingClarification: null,
              };
            }
            case 'change_voice': {
              const langName = typeof args.languageName === 'string' ? args.languageName.toLowerCase() : '';
              const lang = SUPPORTED_LANGUAGES.find(
                (l) => l.name.toLowerCase() === langName || l.bcp47.toLowerCase() === langName
              );
              const hasVoiceChoice = Boolean(lang || args.voiceTone || args.personality);
              if (!hasVoiceChoice) {
                return {
                  reply: 'Which voice style would you prefer? You can choose Friendly, Calm, Caring / Soft (Gentle), Strict, or Motivational.',
                  expression: 'idle',
                  usedBackendAi: true,
                  pendingClarification: { action: 'choose_voice' },
                };
              }
              if (lang) params.actions.updateSpokenLanguage(lang.bcp47);
              if (args.voiceTone || args.personality) {
                params.actions.updateVoicePrefs({
                  voiceTone: args.voiceTone as VoiceTone | undefined,
                  personality: args.personality as PersonalityType | undefined,
                });
              }
              return {
                reply: data.reply || 'Updated my voice settings for you!',
                expression: 'caring',
                usedBackendAi: true,
                pendingClarification: null,
              };
            }
            case 'ask_clarification': {
              return {
                reply: String(args.question ?? data.reply ?? 'Could you share the exact time?'),
                expression: 'idle',
                usedBackendAi: true,
                pendingClarification: {
                  action: args.missingField === 'title' ? 'create_reminder' : 'set_alarm',
                },
              };
            }
          }
        }

        if (typeof data.reply === 'string' && data.reply.trim()) {
          const replyText = data.reply.trim();
          const replyLang = isAuto ? detectSpokenLanguage(replyText) ?? resolvedLanguage : resolvedLanguage;
          return {
            reply: replyText,
            expression: 'happy',
            usedBackendAi: true,
            detectedLanguage: replyLang,
            pendingClarification: null,
          };
        }
      }
    } catch {
      backendReason = 'assistant_service_unavailable';
    }
  }

  // 2. Local NLU + real app state execution fallback (offline or AI unavailable)
  const parsed = parseVoiceCommand(raw, params.alarms);
  const intent = parsed.intent;

  switch (intent.type) {
    case 'set_alarm': {
      const pendingConfirmation: AssistantPendingConfirmation = {
        action: 'set_alarm',
        hour: intent.hour,
        minute: intent.minute,
        label: intent.label,
        repeatDays: intent.dateOffsetDays ? [] : [1, 2, 3, 4, 5],
      };
      return {
        reply: getConfirmationReply(pendingConfirmation, params.spokenLanguage),
        expression: 'idle',
        usedBackendAi: false,
        pendingClarification: null,
        pendingConfirmation,
      };
    }
    case 'delete_alarm': {
      params.actions.requestDeleteAlarm(intent.alarm);
      return {
        reply: parsed.reply,
        expression: 'concerned',
        usedBackendAi: false,
        pendingClarification: null,
      };
    }
    case 'create_reminder': {
      const pendingConfirmation: AssistantPendingConfirmation = {
        action: 'create_reminder',
        title: intent.title,
        dueDate: intent.dueDate,
        dueTime: intent.dueTime,
        category: 'personal_care',
      };
      return {
        reply: getConfirmationReply(pendingConfirmation, params.spokenLanguage),
        expression: 'idle',
        usedBackendAi: false,
        pendingClarification: null,
        pendingConfirmation,
      };
    }
    case 'complete_reminder': {
      const q = intent.titleQuery.toLowerCase();
      const match = params.reminders.find((r) => !r.completed && r.title.toLowerCase().includes(q));
      if (!match) {
        return {
          reply: `I couldn't find an active reminder matching "${intent.titleQuery}".`,
          expression: 'concerned',
          usedBackendAi: false,
          pendingClarification: null,
        };
      }
      const pendingConfirmation: AssistantPendingConfirmation = {
        action: 'complete_reminder',
        reminderId: match.id,
        title: match.title,
      };
      return {
        reply: getConfirmationReply(pendingConfirmation, params.spokenLanguage),
        expression: 'idle',
        usedBackendAi: false,
        pendingClarification: null,
        pendingConfirmation,
      };
    }
    case 'show_reminders': {
      return {
        reply: summarizeReminders(params.reminders, intent.scope ?? 'today'),
        expression: 'caring',
        usedBackendAi: false,
        pendingClarification: null,
      };
    }
    case 'check_weather': {
      const refreshed = await params.actions.refreshWeather();
      const w = refreshed ?? params.weather;
      if (w.status === 'permission_denied') {
        return {
          reply:
            'Location permission is not enabled. Allow location in Settings, or tell me a city name (like Chennai or London) to check the weather.',
          expression: 'concerned',
          usedBackendAi: false,
          pendingClarification: { action: 'enter_weather_city' },
        };
      }
      const weatherText =
        w.status === 'ready'
          ? `It's currently ${w.temperatureC}°C (${w.summary})${w.locationLabel ? ` in ${w.locationLabel}` : ''}.`
          : w.errorMessage || 'Weather data is currently unavailable.';
      return {
        reply: weatherText,
        expression: w.status === 'ready' ? 'happy' : 'concerned',
        usedBackendAi: false,
        pendingClarification: null,
      };
    }
    case 'change_voice_tone': {
      params.actions.updateVoicePrefs({ voiceTone: intent.tone });
      return {
        reply: parsed.reply,
        expression: 'caring',
        usedBackendAi: false,
        pendingClarification: null,
      };
    }
    case 'change_language': {
      params.actions.updateSpokenLanguage(intent.bcp47);
      return {
        reply: parsed.reply,
        expression: 'happy',
        usedBackendAi: false,
        detectedLanguage: intent.bcp47,
        pendingClarification: null,
      };
    }
    case 'open_sleep': {
      params.actions.openSleepSetup();
      return {
        reply: parsed.reply,
        expression: 'sleepy',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: null,
      };
    }
    case 'clarify': {
      return {
        reply: parsed.reply,
        expression: parsed.expression,
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: intent.pendingAction
          ? { action: intent.pendingAction, draftTitle: intent.draftTitle }
          : null,
      };
    }
    case 'chat': {
      const base = resolvedLanguage.split('-')[0].toLowerCase();
      const cleanName = normalizeProfileName(params.userName);
      if (intent.topic !== 'general') {
        const localizedChat =
          base === 'ta'
            ? intent.topic === 'greeting'
              ? `வணக்கம்${cleanName ? ` ${cleanName}` : ''}! நான் மிமி. அலாரம், நினைவூட்டல் அல்லது பொது கேள்விகள் எதுவும் கேளுங்கள்!`
              : intent.topic === 'wellbeing'
                ? 'நான் நலமாக இருக்கிறேன்! நீங்கள் எப்படி இருக்கிறீர்கள்? இன்னைக்கு என்ன உதவி செய்யட்டும்?'
                : 'நீங்கள் சிறப்பாக செயல்படுவீர்கள்! ஒரு சிறிய அடி எடுத்து வையுங்கள், நான் கூடவே இருக்கிறேன்!'
            : base === 'hi'
              ? intent.topic === 'greeting'
                ? `नमस्ते${cleanName ? ` ${cleanName}` : ''}! मैं मिमी हूँ। अलार्म, रिमाइंडर या कोई भी सवाल पूछें!`
                : intent.topic === 'wellbeing'
                  ? 'मैं बिल्कुल ठीक हूँ! आप कैसे हैं? आज मैं आपकी क्या मदद कर सकती हूँ?'
                  : 'आप ज़रूर कर सकते हैं! बस एक छोटा कदम उठाएँ, मैं आपके साथ हूँ!'
              : parsed.reply;
        return {
          reply: localizedChat,
          expression: parsed.expression,
          usedBackendAi: false,
          detectedLanguage: resolvedLanguage,
          pendingClarification: null,
        };
      }
      if (
        !backendReason &&
        /\b(two hours|2 hours|manage my time|time management|plan my (day|time)|finish my work|focus|productive|procrastinat|schedule my)\b/i.test(
          raw
        )
      ) {
        const pendingToday = params.reminders.filter((r) => r.dueDate === todayStr && !r.completed);
        const taskHint =
          pendingToday.length > 0
            ? ` You have ${pendingToday.length} pending task${pendingToday.length > 1 ? 's' : ''} today (starting with "${pendingToday[0].title}").`
            : '';
        return {
          reply: `Let's break it into focused blocks: pick your single highest-impact task first, work in 25-minute sprints with 5-minute breaks, and silence distractions.${taskHint} Would you like me to set a reminder for your next block?`,
          expression: 'caring',
          usedBackendAi: false,
          detectedLanguage: resolvedLanguage,
          pendingClarification: null,
        };
      }
      const backendErrorMessages: Record<string, string> = {
        missing_gemini_api_key:
          'The server-side GEMINI_API_KEY secret is not configured on the Supabase mimi-assistant Edge Function. Add it in Supabase Dashboard → Edge Functions → Secrets.',
        gemini_api_key_rejected:
          'Gemini rejected the server-side API key. Verify GEMINI_API_KEY in Supabase Edge Function Secrets and confirm the Gemini API is enabled for its Google Cloud project.',
        gemini_model_unavailable:
          'The configured Gemini model is unavailable to this project. Check the model access enabled for the server-side Gemini API key.',
        gemini_quota_exceeded:
          'Gemini usage has reached its current quota. Review the Google AI project quota or billing configuration.',
      };
      const reply =
        backendErrorMessages[backendReason ?? ''] ??
        (!isSupabaseConfigured
          ? 'General AI requires VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the app environment, the deployed mimi-assistant Supabase Edge Function, and a server-side GEMINI_API_KEY secret.'
          : backendReason === 'authentication_required'
            ? 'Sign in to your MIMO account to use general AI questions. Alarm, reminder, and weather actions remain available locally.'
            : backendReason === 'assistant_service_unavailable'
              ? 'Mimi AI is temporarily unavailable. Check the deployed mimi-assistant Edge Function and its server-side Gemini configuration.'
              : base === 'ta'
                ? 'பொதுக் கேள்விகளுக்கு நீங்கள் Supabase கணக்கில் உள்நுழைந்து இணையத்தில் இருக்க வேண்டும். அலாரங்கள் மற்றும் நினைவூட்டல்களில் இப்போது உதவ முடியும்.'
                : base === 'hi'
                  ? 'सामान्य सवालों के जवाब के लिए Supabase साइन-इन और इंटरनेट आवश्यक है। अभी मैं अलार्म और रिमाइंडर में मदद कर सकती हूँ।'
                  : "I couldn't reach Mimi's AI service right now. Check your internet connection or sign in to your Supabase account, or ask me to set an alarm, reminder, or check weather.");
      return {
        reply,
        expression: 'concerned',
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: null,
      };
    }
    default: {
      const base = resolvedLanguage.split('-')[0].toLowerCase();
      const langLabel = getLanguageForLocale(resolvedLanguage).name;
      const fallbackReply =
        base === 'ta'
          ? 'இந்த பொதுக் கேள்விக்கு Mimi AI சேவை தேவை. இப்போது ஆஃப்லைன்/இணைப்பு இல்லை; ஆனால் அலாரம் அல்லது நினைவூட்டல் அமைக்க உதவுவேன்.'
          : base === 'hi'
            ? 'इस सामान्य प्रश्न के लिए Mimi AI सेवा आवश्यक है। अभी संपर्क नहीं हो पा रहा, लेकिन मैं अलार्म और रिमाइंडर सेट कर सकती हूँ।'
            : isAuto && resolvedLanguage !== 'en-US'
              ? `Detected ${langLabel}, but Mimi's AI service is unreachable right now for general questions.`
              : parsed.reply;
      return {
        reply: fallbackReply,
        expression: parsed.expression,
        usedBackendAi: false,
        detectedLanguage: resolvedLanguage,
        pendingClarification: null,
      };
    }
  }
}
