import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class MockAudioElement {
  static instances: MockAudioElement[] = [];
  src: string;
  volume = 1;
  onplaying: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play = vi.fn(async () => undefined);
  pause = vi.fn();

  constructor(src: string) {
    this.src = src;
    MockAudioElement.instances.push(this);
  }
}

describe('ElevenLabs VoiceEngine Audio Lifecycle', () => {
  const originalAudio = globalThis.Audio;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  beforeEach(() => {
    vi.resetModules();
    MockAudioElement.instances.length = 0;
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key');
    vi.stubEnv('VITE_ENABLE_NEURAL_TTS', 'true');

    vi.stubGlobal('Audio', MockAudioElement);
    URL.createObjectURL = vi.fn(() => 'blob:mock-audio-1');
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    globalThis.Audio = originalAudio;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
    vi.restoreAllMocks();
  });

  function mockSupabaseSession() {
    vi.doMock('@supabase/supabase-js', () => ({
      createClient: () => ({
        auth: {
          getSession: async () => ({
            data: { session: { access_token: 'jwt-test-token' } },
            error: null,
          }),
        },
      }),
    }));
  }

  it('starts mouth callback only on audio playing and ends only on audio ended', async () => {
    mockSupabaseSession();
    let resolveFetch!: (value: Response) => void;
    vi.stubGlobal(
      'fetch',
      vi.fn(
        () =>
          new Promise<Response>((resolve) => {
            resolveFetch = resolve;
          })
      )
    );

    const speechCancel = vi.fn();
    const speechSpeak = vi.fn();
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [],
      cancel: speechCancel,
      speak: speechSpeak,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const voiceEngine = await import('../services/voiceEngine');
    const events: string[] = [];

    const speakPromise = voiceEngine.speakText({
      text: 'வணக்கம்!',
      bcp47Lang: 'ta-IN',
      personality: 'friendly',
      tone: 'natural',
      energy: 'medium',
      volumePercent: 80,
      onStart: () => events.push('start'),
      onEnd: () => events.push('end'),
    });

    // While fetch is still pending, mouth animation must NOT have started
    await Promise.resolve();
    expect(events).toEqual([]);

    resolveFetch(
      new Response(new Blob(['mp3-bytes'], { type: 'audio/mpeg' }), {
        status: 200,
        headers: { 'Content-Type': 'audio/mpeg' },
      })
    );

    await vi.waitFor(() => expect(MockAudioElement.instances).toHaveLength(1));
    // Still waiting for audio.onplaying before start fires
    expect(events).toEqual([]);

    const audio = MockAudioElement.instances[0];
    audio.onplaying?.();
    expect(events).toEqual(['start']);

    audio.onended?.();
    const result = await speakPromise;
    expect(result).toBe('spoken');
    expect(events).toEqual(['start', 'end']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-audio-1');
    expect(speechSpeak).not.toHaveBeenCalled();
  });

  it('stops audio and mouth animation immediately on stopSpeaking()', async () => {
    mockSupabaseSession();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Blob(['mp3'], { type: 'audio/mpeg' }), { status: 200 }))
    );

    const voiceEngine = await import('../services/voiceEngine');
    const events: string[] = [];

    const speakPromise = voiceEngine.speakText({
      text: 'Hello there',
      bcp47Lang: 'en-US',
      personality: 'caring',
      tone: 'soft',
      energy: 'low',
      volumePercent: 75,
      onStart: () => events.push('start'),
      onEnd: () => events.push('end'),
    });

    await vi.waitFor(() => expect(MockAudioElement.instances).toHaveLength(1));
    const audio = MockAudioElement.instances[0];
    audio.onplaying?.();
    expect(events).toEqual(['start']);

    voiceEngine.stopSpeaking();
    const result = await speakPromise;
    expect(result).toBe('unavailable');
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['start', 'end']);
  });

  it('aborts stale in-flight request when new speech starts and prevents overlap', async () => {
    mockSupabaseSession();
    const signals: AbortSignal[] = [];
    let callCount = 0;

    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        callCount += 1;
        if (init?.signal) signals.push(init.signal);
        if (callCount === 1) {
          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('The operation was aborted.', 'AbortError'));
            });
          });
        }
        return Promise.resolve(new Response(new Blob(['mp3-2'], { type: 'audio/mpeg' }), { status: 200 }));
      })
    );

    const voiceEngine = await import('../services/voiceEngine');
    const firstEvents: string[] = [];
    const secondEvents: string[] = [];

    const first = voiceEngine.speakText({
      text: 'First sentence',
      bcp47Lang: 'en-US',
      personality: 'friendly',
      tone: 'natural',
      energy: 'medium',
      volumePercent: 80,
      onStart: () => firstEvents.push('start'),
      onEnd: () => firstEvents.push('end'),
    });

    await vi.waitFor(() => expect(signals).toHaveLength(1));

    const second = voiceEngine.speakText({
      text: 'Second sentence',
      bcp47Lang: 'en-US',
      personality: 'friendly',
      tone: 'natural',
      energy: 'medium',
      volumePercent: 80,
      onStart: () => secondEvents.push('start'),
      onEnd: () => secondEvents.push('end'),
    });

    expect(signals[0].aborted).toBe(true);
    expect(await first).toBe('unavailable');
    expect(firstEvents).toEqual(['end']);

    await vi.waitFor(() => expect(MockAudioElement.instances).toHaveLength(1));
    MockAudioElement.instances[0].onplaying?.();
    MockAudioElement.instances[0].onended?.();
    expect(await second).toBe('spoken');
    expect(secondEvents).toEqual(['start', 'end']);
  });

  it('reports network/HTTP errors clearly without silently falling back to browser TTS', async () => {
    mockSupabaseSession();
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ error: 'ElevenLabs quota exceeded' }), { status: 429 }))
    );

    const speechSpeak = vi.fn();
    vi.stubGlobal('speechSynthesis', {
      getVoices: () => [{ name: 'Robotic', lang: 'en-US' } as SpeechSynthesisVoice],
      cancel: vi.fn(),
      speak: speechSpeak,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });

    const voiceEngine = await import('../services/voiceEngine');
    const onError = vi.fn();
    const onStart = vi.fn();
    const onEnd = vi.fn();

    const result = await voiceEngine.speakText({
      text: 'Testing error handling',
      bcp47Lang: 'en-US',
      personality: 'friendly',
      tone: 'natural',
      energy: 'medium',
      volumePercent: 80,
      onStart,
      onEnd,
      onError,
    });

    expect(result).toBe('unavailable');
    expect(onError).toHaveBeenCalledWith('ElevenLabs quota exceeded');
    expect(onStart).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(speechSpeak).not.toHaveBeenCalled();
  });

  it('respects volumePercent = 0 without playing audio or calling ElevenLabs', async () => {
    mockSupabaseSession();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const voiceEngine = await import('../services/voiceEngine');
    const onStart = vi.fn();
    const onEnd = vi.fn();
    const onError = vi.fn();

    const result = await voiceEngine.speakText({
      text: 'Muted speech test',
      bcp47Lang: 'en-US',
      personality: 'friendly',
      tone: 'natural',
      energy: 'medium',
      volumePercent: 0,
      onStart,
      onEnd,
      onError,
    });

    expect(result).toBe('unavailable');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(MockAudioElement.instances).toHaveLength(0);
    expect(onStart).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});
