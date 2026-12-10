// Protected Supabase Edge Function: Mimi ElevenLabs Text-to-Speech
// Validates JWT, reads ELEVENLABS_API_KEY from server secrets, and streams audio/mpeg.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const DEFAULT_VOICE_ID = 'r1KmysJdVYZjJCm4mL3b';
const DEFAULT_MODEL_ID = 'eleven_flash_v2_5';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SUPPORTED_ELEVENLABS_LANGS = new Set([
  'en',
  'ta',
  'hi',
  'ml',
  'te',
  'kn',
  'fr',
  'es',
  'de',
  'it',
  'pt',
  'ru',
  'ja',
  'ko',
  'zh',
  'ar',
  'id',
  'tr',
  'vi',
  'th',
]);

function mapVoiceSettings(personality: string, tone: string, energy: string) {
  let stability = 0.5;
  let similarityBoost = 0.78;
  let style = 0.32;
  let speed = 1.0;

  switch (personality) {
    case 'caring':
    case 'calm':
      stability = 0.62;
      style = 0.25;
      speed = 0.94;
      break;
    case 'motivational':
      stability = 0.42;
      similarityBoost = 0.8;
      style = 0.48;
      speed = 1.04;
      break;
    case 'strict':
      stability = 0.68;
      similarityBoost = 0.82;
      style = 0.18;
      speed = 1.02;
      break;
    default:
      stability = 0.48;
      style = 0.35;
      speed = 1.0;
      break;
  }

  if (tone === 'soft') stability = Math.min(0.85, stability + 0.06);
  if (tone === 'energetic') speed = Math.min(1.15, speed + 0.04);
  if (energy === 'low') speed = Math.max(0.85, speed - 0.05);
  if (energy === 'high') speed = Math.min(1.15, speed + 0.04);

  return {
    stability: Number(stability.toFixed(2)),
    similarity_boost: Number(similarityBoost.toFixed(2)),
    style: Number(style.toFixed(2)),
    use_speaker_boost: true,
    speed: Number(speed.toFixed(2)),
  };
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await supabase.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const apiKey = Deno.env.get('ELEVENLABS_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'ELEVENLABS_API_KEY is not configured in Supabase Edge Function secrets.' }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const body = await req.json();
    const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1200) : '';
    if (!text) {
      return new Response(JSON.stringify({ error: 'Missing text to synthesize.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const bcp47Lang = typeof body.bcp47Lang === 'string' ? body.bcp47Lang : 'en-US';
    const baseLang = bcp47Lang.split('-')[0].toLowerCase();
    const languageCode = SUPPORTED_ELEVENLABS_LANGS.has(baseLang) ? baseLang : undefined;

    const personality = typeof body.personality === 'string' ? body.personality : 'friendly';
    const tone = typeof body.tone === 'string' ? body.tone : 'natural';
    const energy = typeof body.energy === 'string' ? body.energy : 'medium';

    const voiceId = Deno.env.get('ELEVENLABS_VOICE_ID') ?? DEFAULT_VOICE_ID;
    const modelId = Deno.env.get('ELEVENLABS_MODEL_ID') ?? DEFAULT_MODEL_ID;

    const elevenPayload: Record<string, unknown> = {
      text,
      model_id: modelId,
      voice_settings: mapVoiceSettings(personality, tone, energy),
    };
    if (languageCode) {
      elevenPayload.language_code = languageCode;
    }

    const elevenRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}/stream?output_format=mp3_44100_128`,
      {
        method: 'POST',
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
          Accept: 'audio/mpeg',
        },
        body: JSON.stringify(elevenPayload),
      }
    );

    if (!elevenRes.ok || !elevenRes.body) {
      const errText = await elevenRes.text().catch(() => '');
      return new Response(
        JSON.stringify({
          error: `ElevenLabs TTS failed (${elevenRes.status})`,
          detail: errText.slice(0, 300),
        }),
        {
          status: elevenRes.status >= 400 ? elevenRes.status : 502,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(elevenRes.body, {
      status: 200,
      headers: {
        ...corsHeaders,
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error instanceof Error ? error.message : 'TTS server error' }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
