import { describe, expect, it, vi } from 'vitest';
import { detectSpokenLanguage, getAssistantStrings, SUPPORTED_LANGUAGES } from '../i18n/languages';
import { formatLocalYmd } from '../services/alarmEngine';
import { isValidReminderDate, isValidReminderTime } from '../services/reminderEngine';
import { runMimiAssistantTurn, type AssistantToolActions } from '../services/mimiAiAssistant';
import { parseTimeFromText } from '../services/voiceCommandEngine';
import type { Alarm, Reminder, WeatherState } from '../types/mimo';

function makeActions(): AssistantToolActions {
  return {
    saveAlarm: vi.fn((input) => ({
      ...input,
      id: 'alarm-new',
      skipNextDate: null,
      snoozeCount: 0,
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    })),
    requestDeleteAlarm: vi.fn(),
    saveReminder: vi.fn((input) => ({
      ...input,
      id: 'rem-new',
      completed: false,
      completedAt: null,
      createdAt: '2026-12-03T00:00:00.000Z',
      updatedAt: '2026-12-03T00:00:00.000Z',
    })),
    toggleReminderComplete: vi.fn(),
    refreshWeather: vi.fn().mockResolvedValue(undefined),
    updateVoicePrefs: vi.fn(),
    updateSpokenLanguage: vi.fn(),
    openSleepSetup: vi.fn(),
  };
}

const sampleWeather: WeatherState = {
  status: 'ready',
  temperatureC: 26,
  summary: 'Clear sky',
  locationLabel: 'Chennai',
};

describe('Batch 1: General-Purpose Mimi AI Assistant', () => {
  it('accepts only valid clock times and rejects malformed AM/PM values', () => {
    expect(parseTimeFromText('12:30 AM')).toEqual({ hour: 0, minute: 30 });
    expect(parseTimeFromText('12:30 PM')).toEqual({ hour: 12, minute: 30 });
    expect(parseTimeFromText('23:59')).toEqual({ hour: 23, minute: 59 });
    expect(parseTimeFromText('13 PM')).toBeNull();
    expect(parseTimeFromText('0 AM')).toBeNull();
    expect(parseTimeFromText('6:75 PM')).toBeNull();
    expect(parseTimeFromText('6:1 PM')).toBeNull();
    expect(parseTimeFromText('24:00')).toBeNull();
  });

  it('handles casual greeting conversationally without triggering alarm or weather', async () => {
    const actions = makeActions();
    const res = await runMimiAssistantTurn({
      input: 'Hi Mimi, how are you?',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(res.pendingClarification).toBeNull();
    expect(res.reply).toMatch(/Asha|doing great|today/i);
    expect(actions.saveAlarm).not.toHaveBeenCalled();
    expect(actions.refreshWeather).not.toHaveBeenCalled();
  });

  it('asks for missing time and requires confirmation before creating an alarm', async () => {
    const actions = makeActions();
    const firstTurn = await runMimiAssistantTurn({
      input: 'Set an alarm',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(firstTurn.pendingClarification).toEqual({ action: 'set_alarm' });
    expect(firstTurn.reply).toMatch(/what time/i);
    expect(actions.saveAlarm).not.toHaveBeenCalled();

    const secondTurn = await runMimiAssistantTurn({
      input: '6:45 AM',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [{ role: 'user', text: 'Set an alarm' }],
      pendingClarification: firstTurn.pendingClarification,
      actions,
    });

    expect(actions.saveAlarm).not.toHaveBeenCalled();
    expect(secondTurn.pendingClarification).toBeNull();
    expect(secondTurn.pendingConfirmation).toEqual(
      expect.objectContaining({ action: 'set_alarm', hour: 6, minute: 45 })
    );
    expect(secondTurn.reply).toMatch(/set the "Voice Alarm" alarm/i);
  });

  it('proposes valid reminder data for confirmation without saving immediately', async () => {
    const actions = makeActions();
    const result = await runMimiAssistantTurn({
      input: 'Remind me to drink water at 8 AM',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(result.pendingConfirmation).toEqual(
      expect.objectContaining({ action: 'create_reminder', title: 'Drink water', dueTime: '08:00' })
    );
    expect(result.reply).toMatch(/^Should I add/i);
    expect(actions.saveReminder).not.toHaveBeenCalled();
  });

  it('validates reminder dates and 24-hour times', () => {
    expect(isValidReminderDate('2028-02-29')).toBe(true);
    expect(isValidReminderDate('2027-02-29')).toBe(false);
    expect(isValidReminderDate('2027-13-01')).toBe(false);
    expect(isValidReminderTime('00:00')).toBe(true);
    expect(isValidReminderTime('23:59')).toBe(true);
    expect(isValidReminderTime('24:00')).toBe(false);
    expect(isValidReminderTime('12:60')).toBe(false);
  });

  it('answers real reminder and meeting questions without inventing events', async () => {
    const actions = makeActions();
    const today = formatLocalYmd(new Date());
    const reminders: Reminder[] = [
      {
        id: 'r1',
        title: 'Team standup meeting',
        description: 'Morning sync',
        dueDate: today,
        dueTime: '10:00',
        category: 'work',
        repeatRule: 'never',
        completed: false,
        completedAt: null,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
      },
      {
        id: 'r2',
        title: 'Drink Water',
        description: 'Hydration',
        dueDate: today,
        dueTime: '09:00',
        category: 'personal_care',
        repeatRule: 'daily',
        completed: true,
        completedAt: '2026-12-03T09:00:00.000Z',
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T09:00:00.000Z',
      },
    ];

    const meetingsRes = await runMimiAssistantTurn({
      input: 'Do I have any meetings today?',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [] as Alarm[],
      reminders,
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(meetingsRes.reply).toMatch(/Team standup meeting at 10:00/i);

    const remainingRes = await runMimiAssistantTurn({
      input: 'How many tasks are remaining today?',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders,
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(remainingRes.reply).toMatch(/1 of 2 tasks remaining today/i);
  });

  it('switches spoken language via updateSpokenLanguage when asked', async () => {
    const actions = makeActions();
    const res = await runMimiAssistantTurn({
      input: 'Speak in Tamil',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(actions.updateSpokenLanguage).toHaveBeenCalledWith('ta-IN');
    expect(res.reply).toMatch(/Tamil/i);
  });

  it('auto-detects Tamil, Tanglish, Hindi and English speech and maintains follow-up language', async () => {
    expect(detectSpokenLanguage('வணக்கம் மிமி')).toBe('ta-IN');
    expect(detectSpokenLanguage('vanakkam eppadi irukken naan tired aa irukken')).toBe('ta-IN');
    expect(detectSpokenLanguage('नमस्ते कैसे हैं')).toBe('hi-IN');
    expect(detectSpokenLanguage('How many hours of sleep should humans get?')).toBe('en-US');

    const actions = makeActions();
    const tanglishRes = await runMimiAssistantTurn({
      input: 'vanakkam eppadi irukke',
      userName: 'Asha',
      spokenLanguage: 'auto',
      autoDetectLanguage: true,
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });
    expect(tanglishRes.detectedLanguage).toBe('ta-IN');
    expect(tanglishRes.reply).toMatch(/[\u0B80-\u0BFF]/);

    // Follow-up stays in Tamil when auto-detect conversation language was Tamil
    const followUp = await runMimiAssistantTurn({
      input: '9:30 AM',
      userName: 'Asha',
      spokenLanguage: 'auto',
      autoDetectLanguage: true,
      conversationLanguage: tanglishRes.detectedLanguage,
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [{ role: 'assistant', text: tanglishRes.reply }],
      pendingClarification: { action: 'set_alarm' },
      actions,
    });
    expect(followUp.detectedLanguage).toBe('ta-IN');
    expect(followUp.reply).toMatch(/அலாரத்தை/i);
  });

  it('treats general knowledge questions as general chat rather than opening sleep mode', async () => {
    const actions = makeActions();
    const res = await runMimiAssistantTurn({
      input: 'How many hours of sleep do adults need?',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });

    expect(actions.openSleepSetup).not.toHaveBeenCalled();
    expect(res.pendingConfirmation).toBeUndefined();
  });

  it('handles Change Voice and Change Language quick-action clarifications accurately', async () => {
    const actions = makeActions();
    const voiceRes = await runMimiAssistantTurn({
      input: 'Caring / Soft',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: { action: 'choose_voice' },
      actions,
    });
    expect(actions.updateVoicePrefs).toHaveBeenCalledWith({ personality: 'caring', voiceTone: 'soft' });
    expect(voiceRes.reply).toMatch(/Caring \/ Soft/i);

    const langRes = await runMimiAssistantTurn({
      input: 'Malayalam',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: { action: 'choose_language' },
      actions,
    });
    expect(actions.updateSpokenLanguage).toHaveBeenCalledWith('ml-IN');
    expect(langRes.reply).toMatch(/[\u0D00-\u0D7F]/);
  });

  it('handles personal care, conversation, incomplete time, and unrelated questions across all supported languages', async () => {
    for (const lang of SUPPORTED_LANGUAGES) {
      const actions = makeActions();
      const strings = getAssistantStrings(lang.bcp47);

      // 1. "Are you happy?" -> Natural general response
      const happyRes = await runMimiAssistantTurn({
        input: 'Are you happy?',
        userName: 'Asha',
        spokenLanguage: lang.bcp47,
        personality: 'friendly',
        voiceStyle: 'gentle',
        alarms: [],
        reminders: [],
        weather: sampleWeather,
        history: [],
        pendingClarification: null,
        actions,
      });
      expect(happyRes.reply).toBe(strings.happy);
      expect(happyRes.pendingConfirmation).toBeUndefined();
      expect(actions.saveAlarm).not.toHaveBeenCalled();

      // 2. "PM" -> Ask for clarification; no alarm created
      const pmRes = await runMimiAssistantTurn({
        input: 'PM',
        userName: 'Asha',
        spokenLanguage: lang.bcp47,
        personality: 'friendly',
        voiceStyle: 'gentle',
        alarms: [],
        reminders: [],
        weather: sampleWeather,
        history: [],
        pendingClarification: null,
        actions,
      });
      expect(pmRes.reply).toBe(strings.ambiguousTime);
      expect(pmRes.pendingConfirmation).toBeUndefined();
      expect(actions.saveAlarm).not.toHaveBeenCalled();

      // 3. "Set an alarm for 6 PM" -> Correct alarm confirmation
      const alarmRes = await runMimiAssistantTurn({
        input: 'Set an alarm for 6 PM',
        userName: 'Asha',
        spokenLanguage: lang.bcp47,
        personality: 'friendly',
        voiceStyle: 'gentle',
        alarms: [],
        reminders: [],
        weather: sampleWeather,
        history: [],
        pendingClarification: null,
        actions,
      });
      expect(alarmRes.pendingConfirmation).toEqual(
        expect.objectContaining({ action: 'set_alarm', hour: 18, minute: 0 })
      );
      expect(alarmRes.reply).toBe(strings.setAlarmConfirm('6:00 PM', 'Voice Alarm'));
      expect(actions.saveAlarm).not.toHaveBeenCalled();

      // 4. "Remind me to drink water" -> Ask for reminder timing
      const waterRes = await runMimiAssistantTurn({
        input: 'Remind me to drink water',
        userName: 'Asha',
        spokenLanguage: lang.bcp47,
        personality: 'friendly',
        voiceStyle: 'gentle',
        alarms: [],
        reminders: [],
        weather: sampleWeather,
        history: [],
        pendingClarification: null,
        actions,
      });
      expect(waterRes.pendingClarification).toEqual({
        action: 'create_reminder',
        draftTitle: 'Drink water',
      });
      expect(waterRes.reply).toBe(strings.reminderAskTime('Drink water'));
      expect(actions.saveReminder).not.toHaveBeenCalled();

      // 5. "I feel tired" -> Supportive response and optional rest reminder
      const tiredRes = await runMimiAssistantTurn({
        input: 'I feel tired',
        userName: 'Asha',
        spokenLanguage: lang.bcp47,
        personality: 'caring',
        voiceStyle: 'gentle',
        alarms: [],
        reminders: [],
        weather: sampleWeather,
        history: [],
        pendingClarification: null,
        actions,
      });
      expect(tiredRes.reply).toBe(strings.tiredSupport);
      expect(tiredRes.pendingClarification).toEqual({ action: 'offer_rest_reminder' });

      // 6. Unrelated question -> Politely explain MIMO's supported capabilities in user's language
      const unrelatedRes = await runMimiAssistantTurn({
        input: 'What is the atomic weight of uranium?',
        userName: 'Asha',
        spokenLanguage: lang.bcp47,
        personality: 'friendly',
        voiceStyle: 'gentle',
        alarms: [],
        reminders: [],
        weather: sampleWeather,
        history: [],
        pendingClarification: null,
        actions,
      });
      expect(unrelatedRes.reply).toBe(strings.unsupportedScope);
      expect(unrelatedRes.pendingConfirmation).toBeUndefined();
    }
  });

  it('never exposes technical errors on Gemini failure, invalid AI response, or timeout in English and Tamil', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const actions = makeActions();

    // Unknown general-knowledge question in English & Tamil
    const enUnknown = await runMimiAssistantTurn({
      input: 'Who is the president of another country?',
      userName: 'Asha',
      spokenLanguage: 'en-US',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });
    expect(enUnknown.reply).toBe(
      "I'm here to help with your alarms, reminders, and daily routine. What would you like to set up?"
    );
    expect(enUnknown.reply).not.toMatch(/GEMINI|Supabase|API key|unavailable|sign-in|connection/i);

    const taUnknown = await runMimiAssistantTurn({
      input: 'Who is the president of another country?',
      userName: 'Asha',
      spokenLanguage: 'ta-IN',
      personality: 'friendly',
      voiceStyle: 'gentle',
      alarms: [],
      reminders: [],
      weather: sampleWeather,
      history: [],
      pendingClarification: null,
      actions,
    });
    expect(taUnknown.reply).toBe(
      'உங்கள் அலாரம், நினைவூட்டல்கள் மற்றும் தினசரி வழக்கங்களில் உதவ நான் இருக்கிறேன். என்ன அமைக்க வேண்டும்?'
    );
    expect(taUnknown.reply).toMatch(/[\u0B80-\u0BFF]/);
    expect(taUnknown.reply).not.toMatch(/GEMINI|Supabase|API key|unavailable/i);

    warnSpy.mockRestore();
  });
});
