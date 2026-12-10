import type { EnergyLevel, PersonalityType, VoiceTone } from '../types/mimo';
import {
  getNativeTtsLanguageDiagnostics,
  getNativeTtsLanguages,
  isNativeAndroid,
  speakNativeVoice,
  stopNativeAlarmAudio,
} from './alarmEngine';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import { getLanguageForLocale, SUPPORTED_LANGUAGES, type SupportedLanguage } from '../i18n/languages';
import { getSupportedSpeechRecognitionLanguages } from './voiceBridge';

export interface NeuralTtsRequest {
  text: string;
  bcp47Lang: string;
  personality: PersonalityType;
  tone: VoiceTone;
  energy: EnergyLevel;
  volumePercent: number;
}

export interface NeuralTtsCallbacks {
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

export interface NeuralTtsProvider {
  name: string;
  synthesizeAndPlay: (req: NeuralTtsRequest, callbacks?: NeuralTtsCallbacks) => Promise<boolean>;
}

let customNeuralTtsProvider: NeuralTtsProvider | null = null;
let activeNeuralAudio: HTMLAudioElement | null = null;
let activeBlobUrl: string | null = null;
let activeAbortController: AbortController | null = null;
let activeCancelCallback: (() => void) | null = null;
let activeRequestId = 0;

export function setNeuralTtsProvider(provider: NeuralTtsProvider | null): void {
  customNeuralTtsProvider = provider;
}

export function stopNeuralAudio(): void {
  activeRequestId += 1;
  if (activeAbortController) {
    try {
      activeAbortController.abort();
    } catch {
      // Ignore abort errors
    }
    activeAbortController = null;
  }
  const cancelCb = activeCancelCallback;
  activeCancelCallback = null;
  if (cancelCb) {
    cancelCb();
  }
  if (activeNeuralAudio) {
    try {
      activeNeuralAudio.onplaying = null;
      activeNeuralAudio.onended = null;
      activeNeuralAudio.onerror = null;
      activeNeuralAudio.pause();
      activeNeuralAudio.src = '';
    } catch {
      // Ignore cleanup failures
    }
    activeNeuralAudio = null;
  }
  if (activeBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(activeBlobUrl);
    } catch {
      // Ignore URL cleanup errors
    }
    activeBlobUrl = null;
  }
}

async function trySpeakViaNeuralTts(
  req: NeuralTtsRequest,
  requestId: number,
  callbacks: NeuralTtsCallbacks
): Promise<'spoken' | 'unavailable'> {
  if (req.volumePercent <= 0) {
    callbacks.onEnd?.();
    return 'unavailable';
  }

  if (customNeuralTtsProvider) {
    let settled = false;
    let started = false;
    const wrappedCallbacks: NeuralTtsCallbacks = {
      onStart: () => {
        if (requestId !== activeRequestId || settled || started) return;
        started = true;
        callbacks.onStart?.();
      },
      onEnd: () => {
        if (settled) return;
        settled = true;
        activeCancelCallback = null;
        callbacks.onEnd?.();
      },
      onError: (msg) => {
        if (requestId !== activeRequestId) return;
        callbacks.onError?.(msg);
      },
    };
    activeCancelCallback = () => {
      wrappedCallbacks.onEnd?.();
    };
    try {
      const ok = await customNeuralTtsProvider.synthesizeAndPlay(req, wrappedCallbacks);
      if (requestId !== activeRequestId) {
        wrappedCallbacks.onEnd?.();
        return 'unavailable';
      }
      if (!ok) {
        wrappedCallbacks.onError?.('Neural TTS provider could not play audio.');
        wrappedCallbacks.onEnd?.();
        return 'unavailable';
      }
      if (!started) wrappedCallbacks.onStart?.();
      if (!settled) wrappedCallbacks.onEnd?.();
      return 'spoken';
    } catch (err) {
      wrappedCallbacks.onError?.(err instanceof Error ? err.message : 'Neural TTS failed.');
      wrappedCallbacks.onEnd?.();
      return 'unavailable';
    }
  }

  if (!isSupabaseConfigured || !supabase) {
    callbacks.onError?.('Supabase is not configured for ElevenLabs TTS.');
    callbacks.onEnd?.();
    return 'unavailable';
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    callbacks.onError?.('Offline: ElevenLabs TTS requires an internet connection.');
    callbacks.onEnd?.();
    return 'unavailable';
  }

  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
    const supabaseUrl = env.VITE_SUPABASE_URL?.trim();
    const supabaseAnonKey = env.VITE_SUPABASE_ANON_KEY?.trim();
    const { data: sessionData } = await supabase.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    if (requestId !== activeRequestId) {
      callbacks.onEnd?.();
      return 'unavailable';
    }

    if (!supabaseUrl || !supabaseAnonKey || !accessToken) {
      callbacks.onError?.('Sign in to your MIMO account to use ElevenLabs voice.');
      callbacks.onEnd?.();
      return 'unavailable';
    }

    const controller = new AbortController();
    activeAbortController = controller;

    const response = await fetch(`${supabaseUrl}/functions/v1/mimi-tts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        apikey: supabaseAnonKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req),
      signal: controller.signal,
    });

    if (activeAbortController === controller) {
      activeAbortController = null;
    }
    if (requestId !== activeRequestId) {
      callbacks.onEnd?.();
      return 'unavailable';
    }

    if (!response.ok) {
      let detail = `ElevenLabs TTS failed (${response.status}).`;
      try {
        const errJson = (await response.json()) as { error?: string };
        if (errJson?.error) detail = errJson.error;
      } catch {
        // Ignore non-JSON error body
      }
      callbacks.onError?.(detail);
      callbacks.onEnd?.();
      return 'unavailable';
    }

    const audioBlob = await response.blob();
    if (requestId !== activeRequestId) {
      callbacks.onEnd?.();
      return 'unavailable';
    }
    if (typeof Audio === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      callbacks.onError?.('Audio playback is unavailable in this environment.');
      callbacks.onEnd?.();
      return 'unavailable';
    }

    const objectUrl = URL.createObjectURL(audioBlob);
    activeBlobUrl = objectUrl;
    const audio = new Audio(objectUrl);
    audio.volume = Math.min(1, Math.max(0, req.volumePercent / 100));
    activeNeuralAudio = audio;

    return await new Promise<'spoken' | 'unavailable'>((resolve) => {
      let finished = false;
      let started = false;

      const finish = (status: 'spoken' | 'unavailable') => {
        if (finished) return;
        finished = true;
        if (activeCancelCallback === cancelPlayback) {
          activeCancelCallback = null;
        }
        if (activeNeuralAudio === audio) {
          audio.onplaying = null;
          audio.onended = null;
          audio.onerror = null;
          audio.pause();
          audio.src = '';
          activeNeuralAudio = null;
        }
        if (activeBlobUrl === objectUrl) {
          try {
            URL.revokeObjectURL(objectUrl);
          } catch {
            // Ignore cleanup errors
          }
          activeBlobUrl = null;
        }
        callbacks.onEnd?.();
        resolve(status);
      };

      const cancelPlayback = () => {
        finish('unavailable');
      };

      activeCancelCallback = cancelPlayback;

      audio.onplaying = () => {
        if (requestId !== activeRequestId || finished || started) return;
        started = true;
        callbacks.onStart?.();
      };
      audio.onended = () => {
        if (requestId !== activeRequestId) {
          finish('unavailable');
          return;
        }
        finish('spoken');
      };
      audio.onerror = () => {
        if (requestId === activeRequestId) {
          callbacks.onError?.('Could not play ElevenLabs audio stream.');
        }
        finish('unavailable');
      };

      void audio.play().catch((err) => {
        if (requestId === activeRequestId) {
          callbacks.onError?.(err instanceof Error ? err.message : 'Audio playback was blocked.');
        }
        finish('unavailable');
      });
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      callbacks.onEnd?.();
      return 'unavailable';
    }
    if (requestId === activeRequestId) {
      callbacks.onError?.(err instanceof Error ? err.message : 'Network error during ElevenLabs TTS.');
    }
    callbacks.onEnd?.();
    return 'unavailable';
  }
}

export interface VoiceAvailability {
  supported: boolean;
  voices: SpeechSynthesisVoice[];
  hasExactLanguageVoice: boolean;
  warningMessage: string | null;
}

export function getDeviceVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return [];
  }
  return window.speechSynthesis.getVoices();
}

export interface UnavailableVoiceLanguage {
  language: SupportedLanguage;
  reason: string;
  missingTtsData?: boolean;
}

export interface SupportedVoiceLanguages {
  languages: SupportedLanguage[];
  unavailableLanguages?: UnavailableVoiceLanguage[];
  warningMessage: string | null;
}

function getLocaleRegion(locale: string): string | null {
  return locale
    .replace(/_/g, '-')
    .split('-')
    .slice(1)
    .find((part) => /^[A-Za-z]{2}$|^\d{3}$/.test(part))
    ?.toUpperCase() ?? null;
}

function getLocaleScript(locale: string): string | null {
  return locale
    .replace(/_/g, '-')
    .split('-')
    .slice(1)
    .find((part) => /^[A-Za-z]{4}$/.test(part))
    ?.toLowerCase() ?? null;
}

function getCanonicalLocale(locale: string): string {
  const normalized = locale.trim().replace(/_/g, '-');
  if (getLocaleRegion(normalized) || getLocaleScript(normalized)) return normalized;
  const languageCode = normalized.split('-')[0].toLowerCase();
  return SUPPORTED_LANGUAGES.find((language) => language.code === languageCode)?.bcp47 ?? normalized;
}

function getCompatibleLocale(ttsLocale: string, recognitionLocale: string): string | null {
  const tts = ttsLocale.trim().replace(/_/g, '-');
  const recognition = recognitionLocale.trim().replace(/_/g, '-');
  const ttsParts = tts.split('-');
  const recognitionParts = recognition.split('-');
  if (ttsParts[0]?.toLowerCase() !== recognitionParts[0]?.toLowerCase()) return null;

  const ttsRegion = getLocaleRegion(tts);
  const recognitionRegion = getLocaleRegion(recognition);
  if (ttsRegion && recognitionRegion && ttsRegion !== recognitionRegion) return null;

  const ttsScript = getLocaleScript(tts);
  const recognitionScript = getLocaleScript(recognition);
  if (ttsScript && recognitionScript && ttsScript !== recognitionScript) return null;

  if (ttsRegion) return tts;
  if (recognitionRegion) return recognition;
  if (ttsScript) return tts;
  if (recognitionScript) return recognition;

  const languageCode = ttsParts[0].toLowerCase();
  return SUPPORTED_LANGUAGES.find((language) => language.code === languageCode)?.bcp47 ?? tts;
}

export async function getSupportedVoiceLanguages(preferredLanguage?: string): Promise<SupportedVoiceLanguages> {
  const nativeDiag = isNativeAndroid() ? await getNativeTtsLanguageDiagnostics() : null;
  const ttsLanguages = nativeDiag
    ? nativeDiag.installed
    : isNativeAndroid()
      ? await getNativeTtsLanguages()
      : getDeviceVoices().map((voice) => voice.lang);
  const missingDataBases = new Set((nativeDiag?.missingData ?? []).map((t) => t.split('-')[0].toLowerCase()));
  const uniqueTtsLanguages = [...new Set(ttsLanguages.map((language) => language.trim().replace(/_/g, '-')).filter(Boolean))];
  const installedTtsBases = new Set(uniqueTtsLanguages.map((t) => t.split('-')[0].toLowerCase()));

  const buildUnavailableList = (recognizedBases?: Set<string>): UnavailableVoiceLanguage[] =>
    SUPPORTED_LANGUAGES.filter((lang) => {
      const hasTts = installedTtsBases.has(lang.code.toLowerCase());
      const hasStt = recognizedBases ? recognizedBases.has(lang.code.toLowerCase()) : false;
      return !(hasTts && hasStt);
    }).map((lang) => {
      const hasTts = installedTtsBases.has(lang.code.toLowerCase());
      const missingData = missingDataBases.has(lang.code.toLowerCase());
      const hasStt = recognizedBases ? recognizedBases.has(lang.code.toLowerCase()) : false;
      const reason = !hasTts
        ? missingData
          ? 'TTS voice pack not downloaded yet'
          : 'No TTS voice installed on this device'
        : !hasStt
          ? 'Speech recognition not available for this language'
          : 'Not verified';
      return { language: lang, reason, missingTtsData: missingData };
    });

  if (uniqueTtsLanguages.length === 0) {
    return {
      languages: [],
      unavailableLanguages: buildUnavailableList(),
      warningMessage: 'No device text-to-speech languages are available yet.',
    };
  }

  const recognition = await getSupportedSpeechRecognitionLanguages(uniqueTtsLanguages.map(getCanonicalLocale));
  if (!recognition.available) {
    return {
      languages: [],
      unavailableLanguages: buildUnavailableList(),
      warningMessage: 'Speech recognition is unavailable on this device or browser.',
    };
  }
  if (!recognition.enumerable) {
    return {
      languages: [],
      unavailableLanguages: buildUnavailableList(),
      warningMessage:
        recognition.error ??
        'The speech recognition provider cannot report supported languages, so no voice languages can be confirmed.',
    };
  }

  const recognizedBases = new Set(recognition.languages.map((t) => t.split('-')[0].toLowerCase()));
  const byLocale = new Map<string, SupportedLanguage>();
  for (const ttsLocale of uniqueTtsLanguages) {
    const compatibleLocale = recognition.languages
      .map((recognitionLocale) => getCompatibleLocale(ttsLocale, recognitionLocale))
      .find((locale): locale is string => locale !== null);
    if (!compatibleLocale) continue;

    const option = getLanguageForLocale(compatibleLocale);
    byLocale.set(compatibleLocale.toLowerCase(), option);
  }

  const preferredLocale = preferredLanguage?.toLowerCase();
  const languages = [...byLocale.values()].sort((a, b) => {
    const preferredOrder =
      Number(b.bcp47.toLowerCase() === preferredLocale) - Number(a.bcp47.toLowerCase() === preferredLocale);
    return preferredOrder || a.name.localeCompare(b.name, 'en') || a.bcp47.localeCompare(b.bcp47, 'en');
  });
  const verifiedLocales = new Set(languages.map((l) => l.code.toLowerCase()));
  const unavailableLanguages = buildUnavailableList(recognizedBases).filter(
    (entry) => !verifiedLocales.has(entry.language.code.toLowerCase())
  );

  return {
    languages,
    unavailableLanguages,
    warningMessage:
      languages.length === 0
        ? 'No matching speech-recognition and text-to-speech languages are currently available.'
        : null,
  };
}

export function subscribeToVoiceChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return () => {};
  }
  const synth = window.speechSynthesis;
  const hasEventTarget =
    typeof synth.addEventListener === 'function' && typeof synth.removeEventListener === 'function';

  if (hasEventTarget) {
    synth.addEventListener('voiceschanged', onChange);
  }

  const prevHandler = synth.onvoiceschanged;
  const wrappedHandler = function (this: SpeechSynthesis, ev: Event) {
    if (typeof prevHandler === 'function') {
      prevHandler.call(this, ev);
    }
    if (!hasEventTarget) {
      onChange();
    }
  };

  if (!hasEventTarget) {
    synth.onvoiceschanged = wrappedHandler;
  }

  return () => {
    if (hasEventTarget) {
      synth.removeEventListener('voiceschanged', onChange);
    } else if (synth.onvoiceschanged === wrappedHandler) {
      synth.onvoiceschanged = prevHandler ?? null;
    }
  };
}

export function checkLanguageVoiceAvailability(bcp47Lang: string): VoiceAvailability {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return {
      supported: false,
      voices: [],
      hasExactLanguageVoice: false,
      warningMessage: 'Speech synthesis is unavailable in this browser. Install/use Chrome, Edge, or the Android app for spoken voice.',
    };
  }

  const allVoices = window.speechSynthesis.getVoices();
  const baseLang = bcp47Lang.split('-')[0].toLowerCase();
  const matching = allVoices.filter((v) => v.lang.toLowerCase().startsWith(baseLang));

  if (allVoices.length === 0) {
    return {
      supported: true,
      voices: [],
      hasExactLanguageVoice: false,
      warningMessage: 'Device voice list is loading or unavailable. Native Android TTS fallback will be used on mobile.',
    };
  }

  if (matching.length === 0) {
    return {
      supported: true,
      voices: [],
      hasExactLanguageVoice: false,
      warningMessage: `No ${bcp47Lang} TTS voice is installed on this device. Install the language pack in OS/Android TTS settings or pick an available fallback voice below.`,
    };
  }

  return {
    supported: true,
    voices: matching,
    hasExactLanguageVoice: true,
    warningMessage: null,
  };
}

export function pickBestVoice(bcp47Lang: string, preferredVoiceName?: string): SpeechSynthesisVoice | null {
  const voices = getDeviceVoices();
  if (!voices.length) return null;
  const baseLang = bcp47Lang.split('-')[0].toLowerCase();

  if (preferredVoiceName && preferredVoiceName !== 'auto') {
    const exact = voices.find(
      (voice) =>
        voice.name === preferredVoiceName && voice.lang.toLowerCase().startsWith(baseLang)
    );
    if (exact) return exact;
  }

  const naturalRe = /natural|neural|google|online|enhanced|premium/i;
  const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(baseLang));

  if (langVoices.length > 0) {
    return langVoices.find((v) => naturalRe.test(v.name)) ?? langVoices[0];
  }

  return null;
}

export function computeSpeechParams(
  personality: PersonalityType,
  tone: VoiceTone,
  energy: EnergyLevel,
  volumePercent: number
) {
  let rate = 0.96;
  let pitch = 1.15;

  if (personality === 'calm' || personality === 'caring') {
    rate = 0.84;
    pitch = 1.06;
  } else if (personality === 'strict') {
    rate = 1.05;
    pitch = 0.86;
  } else if (personality === 'motivational') {
    rate = 1.04;
    pitch = 1.22;
  }

  if (tone === 'soft') pitch -= 0.05;
  if (tone === 'energetic') rate += 0.06;
  if (tone === 'firm') pitch -= 0.1;

  if (energy === 'low') rate -= 0.06;
  if (energy === 'high') rate += 0.06;

  return {
    rate: Math.max(0.65, Math.min(1.4, Number(rate.toFixed(2)))),
    pitch: Math.max(0.65, Math.min(1.5, Number(pitch.toFixed(2)))),
    volume: Math.max(0, Math.min(1, volumePercent / 100)),
  };
}

export function getLanguageVoiceNotice(bcp47Lang: string, languageName: string): string | null {
  if (isNeuralTtsConfigured()) {
    return null;
  }
  const avail = checkLanguageVoiceAvailability(bcp47Lang);
  if (avail.hasExactLanguageVoice) return null;
  if (isNativeAndroid()) {
    return `${languageName} will use your Android system TTS voice if the ${languageName} language pack is installed in device Settings.`;
  }
  if (!avail.supported) {
    return 'Speech playback is unavailable on this browser.';
  }
  return `No native ${languageName} voice is installed on this browser, so Mimi cannot speak this language accurately. Install a ${languageName} OS voice pack or configure a compatible Neural TTS provider.`;
}

export function stopSpeaking() {
  stopNeuralAudio();
  void stopNativeAlarmAudio();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

function isNeuralTtsConfigured(): boolean {
  if (customNeuralTtsProvider) return true;
  const procFlag = typeof process !== 'undefined' ? process.env?.VITE_ENABLE_NEURAL_TTS : undefined;
  const envFlag = procFlag ?? import.meta.env.VITE_ENABLE_NEURAL_TTS;
  if (envFlag === 'false') return false;
  if (envFlag === 'true') return isSupabaseConfigured && Boolean(supabase);
  return isSupabaseConfigured && Boolean(supabase);
}

function isNeuralTtsExplicitlyForced(): boolean {
  const procFlag = typeof process !== 'undefined' ? process.env?.VITE_ENABLE_NEURAL_TTS : undefined;
  const envFlag = procFlag ?? import.meta.env.VITE_ENABLE_NEURAL_TTS;
  return envFlag === 'true';
}

export async function speakText(options: {
  text: string;
  bcp47Lang: string;
  personality: PersonalityType;
  tone: VoiceTone;
  energy: EnergyLevel;
  volumePercent: number;
  preferredVoiceName?: string;
  alarmAudio?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}): Promise<'spoken' | 'fallback_lang' | 'unavailable'> {
  stopSpeaking();
  const requestId = activeRequestId;

  if (options.volumePercent <= 0) {
    options.onEnd?.();
    return 'unavailable';
  }

  if (isNeuralTtsConfigured() && !options.alarmAudio) {
    let neuralError: string | null = null;
    let neuralStarted = false;
    const neuralResult = await trySpeakViaNeuralTts(
      {
        text: options.text,
        bcp47Lang: options.bcp47Lang,
        personality: options.personality,
        tone: options.tone,
        energy: options.energy,
        volumePercent: options.volumePercent,
      },
      requestId,
      {
        onStart: () => {
          neuralStarted = true;
          options.onStart?.();
        },
        onEnd: () => {
          if (neuralStarted || isNeuralTtsExplicitlyForced()) {
            options.onEnd?.();
          }
        },
        onError: (msg) => {
          neuralError = msg;
          if (isNeuralTtsExplicitlyForced()) {
            options.onError?.(msg);
          }
        },
      }
    );
    if (neuralResult === 'spoken' || requestId !== activeRequestId || isNeuralTtsExplicitlyForced()) {
      if (neuralError && isNeuralTtsExplicitlyForced()) {
        // Error already forwarded above
      }
      return neuralResult;
    }
    // Neural TTS was unavailable (e.g. unauthenticated or offline); fall back to device/Android TTS
  }

  return speakViaPlatformOrBrowser(options);
}

function speakViaPlatformOrBrowser(options: {
  text: string;
  bcp47Lang: string;
  personality: PersonalityType;
  tone: VoiceTone;
  energy: EnergyLevel;
  volumePercent: number;
  preferredVoiceName?: string;
  alarmAudio?: boolean;
  onStart?: () => void;
  onEnd?: () => void;
}): Promise<'spoken' | 'fallback_lang' | 'unavailable'> {
  const effectiveLang = options.bcp47Lang.toLowerCase() === 'auto' ? 'en-US' : options.bcp47Lang;
  const avail = checkLanguageVoiceAvailability(effectiveLang);
  const params = computeSpeechParams(options.personality, options.tone, options.energy, options.volumePercent);
  if (isNativeAndroid() && (options.alarmAudio || !avail.supported || !avail.hasExactLanguageVoice)) {
    let started = false;
    let settled = false;
    const startTimer = window.setTimeout(() => {
      if (!settled && !started) {
        started = true;
        options.onStart?.();
      }
    }, 80);
    return speakNativeVoice(options.text, effectiveLang, params.rate, params.pitch, options.alarmAudio, params.volume)
      .then((ok) => {
        settled = true;
        window.clearTimeout(startTimer);
        if (!ok && started) {
          options.onEnd?.();
        } else if (ok && started) {
          options.onEnd?.();
        }
        return ok ? 'spoken' : 'unavailable';
      });
  }

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      options.onEnd?.();
      resolve('unavailable');
      return;
    }

    const synth = window.speechSynthesis;
    synth.cancel();

    const voice = pickBestVoice(effectiveLang, options.preferredVoiceName);
    if (!voice && !isNativeAndroid()) {
      options.onEnd?.();
      resolve(avail.hasExactLanguageVoice ? 'unavailable' : 'fallback_lang');
      return;
    }

    const utterance = new SpeechSynthesisUtterance(options.text);
    utterance.rate = params.rate;
    utterance.pitch = params.pitch;
    utterance.volume = params.volume;

    if (voice) {
      utterance.voice = voice;
      utterance.lang = voice.lang;
    } else {
      utterance.lang = effectiveLang;
    }

    let finished = false;
    const finish = (result: 'spoken' | 'fallback_lang' | 'unavailable') => {
      if (finished) return;
      finished = true;
      options.onEnd?.();
      resolve(result);
    };

    utterance.onstart = () => {
      options.onStart?.();
    };
    utterance.onend = () => {
      finish(avail.hasExactLanguageVoice ? 'spoken' : 'fallback_lang');
    };
    utterance.onerror = () => {
      finish('unavailable');
    };

    // Safety timeout in case headless/blocked browser never fires onend
    window.setTimeout(() => finish(avail.hasExactLanguageVoice ? 'spoken' : 'fallback_lang'), 14000);
    window.setTimeout(() => {
      try {
        synth.speak(utterance);
      } catch {
        finish('unavailable');
      }
    }, 40);
  });
}
