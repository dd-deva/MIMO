import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export interface MimoVoicePlugin {
  checkMicrophonePermission(): Promise<{ granted: boolean; canOpenSettings?: boolean }>;
  requestMicrophonePermission(): Promise<{ granted: boolean }>;
  openAppSettings(): Promise<void>;
  isSpeechRecognitionAvailable(): Promise<{ available: boolean }>;
  getSupportedRecognitionLanguages(): Promise<{
    available: boolean;
    enumerable: boolean;
    languages: string[];
  }>;
  startListening(options: { language: string }): Promise<{ started: boolean }>;
  stopListening(): Promise<{ stopped: boolean }>;
  getPendingAuthDeepLink(): Promise<{ url?: string | null }>;
  addListener(
    eventName: 'authDeepLink',
    listenerFunc: (data: { url: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechState',
    listenerFunc: (data: { state: 'listening' | 'processing' | 'idle' }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechPartial',
    listenerFunc: (data: { text: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechResult',
    listenerFunc: (data: { text: string }) => void
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'speechError',
    listenerFunc: (data: { code?: number; message: string }) => void
  ): Promise<PluginListenerHandle>;
}

const MimoVoice = registerPlugin<MimoVoicePlugin>('MimoVoice');

export interface SpeechRecognitionLanguageSupport {
  available: boolean;
  enumerable: boolean;
  languages: string[];
  error?: string;
}

export async function getSupportedSpeechRecognitionLanguages(
  languageTags: string[]
): Promise<SpeechRecognitionLanguageSupport> {
  if (isAndroidVoiceBridgeAvailable()) {
    return MimoVoice.getSupportedRecognitionLanguages();
  }
  if (typeof window === 'undefined') {
    return { available: false, enumerable: false, languages: [] };
  }

  const browserWindow = window as Window & {
    SpeechRecognition?: {
      available?: (options: { langs: string[]; processLocally?: boolean }) => Promise<string>;
    };
    webkitSpeechRecognition?: {
      available?: (options: { langs: string[]; processLocally?: boolean }) => Promise<string>;
    };
  };
  const SpeechRec = browserWindow.SpeechRecognition ?? browserWindow.webkitSpeechRecognition;
  if (!SpeechRec) {
    return { available: false, enumerable: false, languages: [] };
  }
  if (typeof SpeechRec.available !== 'function') {
    return { available: true, enumerable: false, languages: [] };
  }

  let queryError: string | undefined;
  const languages = await Promise.all(
    languageTags.map(async (language) => {
      try {
        return (await SpeechRec.available!({ langs: [language], processLocally: false })) === 'available'
          ? language
          : null;
      } catch (error) {
        queryError = error instanceof Error ? error.message : 'Speech language support query failed.';
        return null;
      }
    })
  );
  return {
    available: true,
    enumerable: !queryError,
    languages: languages.filter((language): language is string => language !== null),
    error: queryError,
  };
}

export function isAndroidVoiceBridgeAvailable(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function ensureNativeMicrophonePermission(): Promise<{
  granted: boolean;
  canOpenSettings: boolean;
}> {
  if (!isAndroidVoiceBridgeAvailable()) {
    return { granted: false, canOpenSettings: false };
  }
  try {
    const status = await MimoVoice.checkMicrophonePermission();
    if (status.granted) {
      return { granted: true, canOpenSettings: Boolean(status.canOpenSettings) };
    }
    const req = await MimoVoice.requestMicrophonePermission();
    return { granted: req.granted, canOpenSettings: true };
  } catch {
    return { granted: false, canOpenSettings: true };
  }
}

export async function openNativeMicrophoneSettings(): Promise<void> {
  if (!isAndroidVoiceBridgeAvailable()) return;
  try {
    await MimoVoice.openAppSettings();
  } catch {
    // Ignore when unavailable
  }
}

export async function startNativeVoiceRecognition(language: string): Promise<{
  started: boolean;
  reason?: 'permission_denied' | 'unavailable' | 'error';
}> {
  if (!isAndroidVoiceBridgeAvailable()) {
    return { started: false, reason: 'unavailable' };
  }
  const perm = await ensureNativeMicrophonePermission();
  if (!perm.granted) {
    return { started: false, reason: 'permission_denied' };
  }
  try {
    const avail = await MimoVoice.isSpeechRecognitionAvailable();
    if (!avail.available) {
      return { started: false, reason: 'unavailable' };
    }
    const res = await MimoVoice.startListening({ language });
    return { started: Boolean(res.started) };
  } catch {
    return { started: false, reason: 'error' };
  }
}

export async function stopNativeVoiceRecognition(): Promise<void> {
  if (!isAndroidVoiceBridgeAvailable()) return;
  try {
    await MimoVoice.stopListening();
  } catch {
    // Ignore
  }
}

export async function subscribeNativeVoiceEvents(handlers: {
  onState?: (state: 'listening' | 'processing' | 'idle') => void;
  onPartial?: (text: string) => void;
  onResult?: (text: string) => void;
  onError?: (message: string) => void;
}): Promise<() => void> {
  if (!isAndroidVoiceBridgeAvailable()) {
    return () => {};
  }
  const handles: PluginListenerHandle[] = [];
  if (handlers.onState) {
    handles.push(await MimoVoice.addListener('speechState', (d) => handlers.onState?.(d.state)));
  }
  if (handlers.onPartial) {
    handles.push(await MimoVoice.addListener('speechPartial', (d) => handlers.onPartial?.(d.text)));
  }
  if (handlers.onResult) {
    handles.push(await MimoVoice.addListener('speechResult', (d) => handlers.onResult?.(d.text)));
  }
  if (handlers.onError) {
    handles.push(await MimoVoice.addListener('speechError', (d) => handlers.onError?.(d.message)));
  }
  return () => {
    for (const handle of handles) {
      void handle.remove();
    }
  };
}

export async function subscribeAndroidAuthDeepLink(onUrl: (url: string) => void): Promise<() => void> {
  if (!isAndroidVoiceBridgeAvailable()) {
    return () => {};
  }
  try {
    const pending = await MimoVoice.getPendingAuthDeepLink();
    if (pending.url) {
      onUrl(pending.url);
    }
    const handle = await MimoVoice.addListener('authDeepLink', (d) => {
      if (d?.url) onUrl(d.url);
    });
    return () => {
      void handle.remove();
    };
  } catch {
    return () => {};
  }
}
