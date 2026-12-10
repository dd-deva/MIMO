import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import type { Alarm, MimiExpression, VoiceTone } from '../types/mimo';

export type VoiceCommandIntent =
  | { type: 'set_alarm'; hour: number; minute: number; label: string; dateOffsetDays?: number }
  | { type: 'delete_alarm'; alarm: Alarm }
  | { type: 'create_reminder'; title: string; dueTime: string; dueDate: string }
  | { type: 'complete_reminder'; titleQuery: string }
  | { type: 'show_reminders'; scope?: 'today' | 'completed' | 'remaining' | 'meetings' | 'next' }
  | { type: 'check_weather' }
  | { type: 'change_voice_tone'; tone: VoiceTone }
  | { type: 'change_language'; langCode: string; bcp47: string; langName: string }
  | { type: 'open_sleep' }
  | { type: 'chat'; topic: 'greeting' | 'motivation' | 'wellbeing' | 'happy' | 'doing' | 'tired' | 'general' }
  | { type: 'clarify'; prompt: string; pendingAction?: 'set_alarm' | 'create_reminder' | 'choose_voice'; draftTitle?: string }
  | { type: 'unknown'; prompt: string };

export interface VoiceCommandResult {
  intent: VoiceCommandIntent;
  reply: string;
  expression: MimiExpression;
  requiresConfirmation?: boolean;
}

export function parseTimeFromText(text: string): { hour: number; minute: number } | null {
  const m = text.match(/(?:^|[^\w:])(\d{1,2})(?::(\d{2}))?(?![:\d])\s*(a\.?m\.?|p\.?m\.?)?\b/i);
  if (!m) return null;
  let hour = parseInt(m[1], 10);
  const minute = m[2] ? parseInt(m[2], 10) : 0;
  const ampm = m[3]?.replace(/\./g, '').toLowerCase();

  if (minute < 0 || minute > 59) return null;
  if (ampm && (hour < 1 || hour > 12)) return null;
  if (ampm === 'pm' && hour < 12) hour += 12;
  if (ampm === 'am' && hour === 12) hour = 0;
  if (!ampm && (hour < 0 || hour > 23)) return null;

  return { hour, minute };
}

function localTodayOffset(days = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function parseVoiceCommand(rawText: string, existingAlarms: Alarm[]): VoiceCommandResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      intent: {
        type: 'clarify',
        prompt: 'I did not catch that. Try saying "Set an alarm for 6 AM" or "Remind me to drink water at 4 PM".',
      },
      reply: 'I did not catch that. Try saying "Set an alarm for 6 AM" or "Remind me to drink water at 4 PM".',
      expression: 'concerned',
    };
  }

  if (/^(a\.?m\.?|p\.?m\.?|morning|evening|night|tonight|tomorrow)$/i.test(lower)) {
    return {
      intent: {
        type: 'clarify',
        prompt: 'I heard a time period, but not the exact hour. What time would you like—for example, 6:00 PM?',
      },
      reply: 'I heard a time period, but not the exact hour. What time would you like—for example, 6:00 PM?',
      expression: 'idle',
    };
  }

  // Greetings & simple everyday conversational small talk (English, Tamil/Tanglish, Hindi/Hinglish, ES, FR)
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|good night|vanakkam|namaste|hola|bonjour|வணக்கம்|नमस्ते)\b/i.test(lower)) {
    if (/how are you|eppadi|kaise|எப்படி|कैसे/i.test(lower)) {
      return {
        intent: { type: 'chat', topic: 'wellbeing' },
        reply: "I'm feeling bright and ready to help you today! How are you doing?",
        expression: 'happy',
      };
    }
    return {
      intent: { type: 'chat', topic: 'greeting' },
      reply: 'Hey there! Ready whenever you are—need an alarm, a reminder, or a quick chat?',
      expression: 'happy',
    };
  }

  if (/\bare you happy\b|\bfeeling happy\b/i.test(lower)) {
    return {
      intent: { type: 'chat', topic: 'happy' },
      reply: "Yes, I'm feeling happy and right here to support your day! Need an alarm, reminder, or self-care check-in?",
      expression: 'happy',
    };
  }

  if (/\bwhat are you doing\b|\bwhat['’]?s up\b/i.test(lower)) {
    return {
      intent: { type: 'chat', topic: 'doing' },
      reply: "I'm right here keeping an eye on your alarms, reminders, and daily care! How can I help?",
      expression: 'happy',
    };
  }

  if (/how are you|eppadi iruk|kaise ho|நீ எப்படி|आप कैसे/i.test(lower)) {
    return {
      intent: { type: 'chat', topic: 'wellbeing' },
      reply: "I'm doing great and right here with you! What's on your mind today?",
      expression: 'happy',
    };
  }

  // Tiredness -> empathetic support + optional rest break reminder
  if (/\b(tired|exhausted|sleepy|fatigued|drained|burnt out|burned out|need rest)\b|சோர்வா|தூக்கம்|थका|नींद/i.test(lower)) {
    return {
      intent: { type: 'chat', topic: 'tired' },
      reply: 'I hear you—feeling tired is completely okay. Take a gentle pause if you can. Would you like me to set a short rest break reminder?',
      expression: 'caring',
    };
  }

  // Motivation
  if (/(motivat|inspire|encourage|pep talk|cheer me|stressed)/i.test(lower)) {
    return {
      intent: { type: 'chat', topic: 'motivation' },
      reply: 'One small step right now beats waiting for a perfect moment. You have already got momentum—let us tackle your next task together!',
      expression: 'excited',
    };
  }

  // Delete alarm (destructive -> requires confirmation!)
  if (/(delete|remove|cancel)\b.*\balarm\b/i.test(lower)) {
    const parsedTime = parseTimeFromText(lower);
    let target: Alarm | undefined;
    if (parsedTime) {
      target = existingAlarms.find((a) => a.hour === parsedTime.hour && a.minute === parsedTime.minute);
    } else if (existingAlarms.length === 1) {
      target = existingAlarms[0];
    }

    if (!target) {
      return {
        intent: {
          type: 'clarify',
          prompt: 'Which alarm should I delete? Please mention the time, like "Delete my 7 AM alarm".',
        },
        reply: 'Which alarm should I delete? Please mention the time, like "Delete my 7 AM alarm".',
        expression: 'concerned',
      };
    }

    const h12 = target.hour % 12 === 0 ? 12 : target.hour % 12;
    const per = target.hour >= 12 ? 'PM' : 'AM';
    const formatted = `${h12}:${String(target.minute).padStart(2, '0')} ${per}`;
    return {
      intent: { type: 'delete_alarm', alarm: target },
      reply: `Are you sure you want to delete your ${formatted} "${target.label}" alarm?`,
      expression: 'concerned',
      requiresConfirmation: true,
    };
  }

  // Set alarm
 if (
  (/\b(set|add|create|schedule)\b.*\balarm\b/i.test(lower)) ||
  /\bwake me up\b/i.test(lower)
) {
    const parsedTime = parseTimeFromText(lower);
    if (!parsedTime) {
      return {
        intent: {
          type: 'clarify',
          pendingAction: 'set_alarm',
          prompt: 'What time should I set your alarm?',
        },
        reply: 'What time should I set your alarm?',
        expression: 'idle',
      };
    }
    const h12 = parsedTime.hour % 12 === 0 ? 12 : parsedTime.hour % 12;
    const per = parsedTime.hour >= 12 ? 'PM' : 'AM';
    const isTomorrow = /\btomorrow\b/i.test(lower);
    return {
      intent: {
        type: 'set_alarm',
        hour: parsedTime.hour,
        minute: parsedTime.minute,
        label: isTomorrow ? 'Tomorrow Alarm' : 'Voice Alarm',
        dateOffsetDays: isTomorrow ? 1 : 0,
      },
      reply: `Got it! I set your alarm for ${isTomorrow ? 'tomorrow at ' : ''}${h12}:${String(parsedTime.minute).padStart(2, '0')} ${per}.`,
      expression: 'happy',
    };
  }

  // Schedule / Task / Meeting queries
  if (/(what|show|list|do i have|any|how much|remaining|completed|next)\b.*\b(reminder|task|meeting|event|schedule|do next)/i.test(lower)) {
    let scope: 'today' | 'completed' | 'remaining' | 'meetings' | 'next' = 'today';
    if (/complet|done|finish/i.test(lower)) scope = 'completed';
    else if (/remain|left|pending|how much/i.test(lower)) scope = 'remaining';
    else if (/meeting|event|appointment/i.test(lower)) scope = 'meetings';
    else if (/next|should i do/i.test(lower)) scope = 'next';

    return {
      intent: { type: 'show_reminders', scope },
      reply: 'Let me check your real schedule right now.',
      expression: 'caring',
    };
  }

  // Complete a reminder
  if (/^(mark|complete|finish|done)\b/i.test(lower)) {
    const titleQuery = text.replace(/^(mark|complete|finish|done)( with)?/i, '').trim();
    if (titleQuery) {
      return {
        intent: { type: 'complete_reminder', titleQuery },
        reply: `Checking "${titleQuery}" off your list!`,
        expression: 'happy',
      };
    }
  }

  // Create reminder
if (/\bremind me (to|about|at)\b|\b(set|create|add) (a )?reminder\b/i.test(lower)) {
    const parsedTime = parseTimeFromText(lower);
    const cleaned = text
      .replace(/remind me (to )?/i, '')
      .replace(/\b(today|tomorrow)\b/gi, '')
      .replace(/\bat\s+\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)?/i, '')
      .trim();

    if (!cleaned) {
      return {
        intent: {
          type: 'clarify',
          pendingAction: 'create_reminder',
          prompt: 'What should I remind you about? Try "Remind me to drink water at 4 PM".',
        },
        reply: 'What should I remind you about? Try "Remind me to drink water at 4 PM".',
        expression: 'idle',
      };
    }

    if (!parsedTime) {
      const draftTitle = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
      return {
        intent: {
          type: 'clarify',
          pendingAction: 'create_reminder',
          draftTitle,
          prompt: `What time should I remind you to "${draftTitle}"?`,
        },
        reply: `What time should I remind you to "${draftTitle}"?`,
        expression: 'idle',
      };
    }

    const finalTime = parsedTime;
    const dueDate = /\btomorrow\b/i.test(lower) ? localTodayOffset(1) : localTodayOffset(0);
    const dueTime = `${String(finalTime.hour).padStart(2, '0')}:${String(finalTime.minute).padStart(2, '0')}`;
    const title = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
    const h12 = finalTime.hour % 12 === 0 ? 12 : finalTime.hour % 12;
    const per = finalTime.hour >= 12 ? 'PM' : 'AM';

    return {
      intent: { type: 'create_reminder', title, dueTime, dueDate },
      reply: `Done! I saved a reminder to "${title}" for ${h12}:${String(finalTime.minute).padStart(2, '0')} ${per}.`,
      expression: 'excited',
    };
  }

  // Check weather
  if (/\bweather\b|\brain\b|\btemperature\b|\bforecast\b/i.test(lower)) {
    return {
      intent: { type: 'check_weather' },
      reply: 'Checking your local weather right now...',
      expression: 'happy',
    };
  }

  // Change voice personality (Friendly, Calm, Gentle/Caring/Soft, Strict, Motivational) or tone
  if (/\b(friendly|calm|gentle|caring|motivational|strict)\b/i.test(lower) && /\b(voice|personality|tone|style|be|switch|change|make)\b/i.test(lower)) {
    const toneMatch = lower.match(/\b(friendly|calm|gentle|caring|motivational|strict)\b/i)?.[1].toLowerCase();
    return {
      intent: {
        type: 'change_voice_tone',
        tone:
          toneMatch === 'caring' || toneMatch === 'calm' || toneMatch === 'gentle'
            ? 'soft'
            : toneMatch === 'strict'
              ? 'firm'
              : toneMatch === 'motivational'
                ? 'energetic'
                : 'natural',
      },
      reply: `Sure! I switched my voice to ${toneMatch}.`,
      expression: toneMatch === 'strict' ? 'strict' : 'caring',
    };
  }

  // Ask which voice style when user says "change your voice" without specifying a style
  if (/\b(change|switch|update|select|choose)\b.*\b(your |my )?(voice|personality|tone|style)\b/i.test(lower)) {
    const prompt = 'Which voice style would you prefer? You can choose Friendly, Calm, Gentle (Caring), Strict, or Motivational.';
    return {
      intent: {
        type: 'clarify',
        pendingAction: 'choose_voice',
        prompt,
      },
      reply: prompt,
      expression: 'idle',
    };
  }

  // Change voice tone
  if (/\bvoice\b.*\b(soft|natural|energetic|firm)\b/i.test(lower)) {
    const toneMatch = lower.match(/\b(soft|natural|energetic|firm)\b/i);
    const tone = (toneMatch?.[1].toLowerCase() ?? 'soft') as VoiceTone;
    return {
      intent: { type: 'change_voice_tone', tone },
      reply: `Sure! I switched my voice tone to ${tone}.`,
      expression: 'caring',
    };
  }

  // Change speaking language
  if (/\b(speak|language|switch|voice)\b/i.test(lower)) {
    if (/\b(auto|automatic|detect)\b/i.test(lower)) {
      return {
        intent: {
          type: 'change_language',
          langCode: 'auto',
          bcp47: 'auto',
          langName: 'Auto-detect',
        },
        reply: 'Switched voice language to Auto-detect! Speak in English, Tamil, Hindi, or mixed Tamil-English and I will reply in the same language.',
        expression: 'happy',
      };
    }
    const found = SUPPORTED_LANGUAGES.find(
      (l) => lower.includes(l.name.toLowerCase()) || lower.includes(l.nativeName.toLowerCase())
    );
    if (found) {
      return {
        intent: {
          type: 'change_language',
          langCode: found.code,
          bcp47: found.bcp47,
          langName: found.name,
        },
        reply: `Switching my speaking voice to ${found.name} while keeping your app interface language unchanged!`,
        expression: 'happy',
      };
    }
  }

  // Sleep mode (only explicit sleep-mode command, not general knowledge questions about sleep)
  if (/^(open|start|turn on|play)\b.*\b(sleep|bedtime|rain sound)\b|\bsleep mode\b|\bsleep sounds?\b/i.test(lower)) {
    return {
      intent: { type: 'open_sleep' },
      reply: 'Opening sleep mode so you can rest peacefully.',
      expression: 'sleepy',
    };
  }

  return {
    intent: {
      type: 'chat',
      topic: 'general',
    },
    reply: 'I am here to help! Ask me about your alarms, reminders, progress, weather, or just chat with me.',
    expression: 'happy',
  };
}
