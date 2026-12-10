// Protected Supabase Edge Function: Mimi AI Assistant
// Validates JWT, accepts conversation history + live user context, and uses Gemini structured tool calling.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.4';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const TOOL_DECLARATIONS = [
  {
    name: 'set_alarm',
    description: 'Create or schedule a wake-up alarm when exact hour and minute are known.',
    parameters: {
      type: 'OBJECT',
      properties: {
        hour: { type: 'INTEGER', description: '24-hour value 0..23' },
        minute: { type: 'INTEGER', description: 'Minute value 0..59' },
        label: { type: 'STRING', description: 'Short alarm label' },
        dateOffsetDays: { type: 'INTEGER', description: '0 for today, 1 for tomorrow' },
      },
      required: ['hour', 'minute'],
    },
  },
  {
    name: 'delete_alarm',
    description: 'Request deletion of an existing alarm (requires user confirmation on device).',
    parameters: {
      type: 'OBJECT',
      properties: {
        hour: { type: 'INTEGER' },
        minute: { type: 'INTEGER' },
        label: { type: 'STRING' },
      },
    },
  },
  {
    name: 'create_reminder',
    description: 'Create a reminder when title, dueDate (YYYY-MM-DD), and dueTime (HH:mm) are known.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        dueDate: { type: 'STRING', description: 'YYYY-MM-DD in user local date' },
        dueTime: { type: 'STRING', description: 'HH:mm 24-hour time' },
        category: { type: 'STRING', enum: ['personal_care', 'study', 'work', 'health', 'other'] },
      },
      required: ['title', 'dueDate', 'dueTime'],
    },
  },
  {
    name: 'complete_reminder',
    description: 'Mark an existing reminder complete by title.',
    parameters: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
      },
      required: ['title'],
    },
  },
  {
    name: 'get_weather',
    description: 'Fetch or report live local weather for the user.',
    parameters: { type: 'OBJECT', properties: {} },
  },
  {
    name: 'change_voice',
    description: "Change Mimi's speaking language (BCP-47 or language name), voice tone, or personality.",
    parameters: {
      type: 'OBJECT',
      properties: {
        languageName: { type: 'STRING' },
        voiceTone: { type: 'STRING', enum: ['soft', 'natural', 'energetic', 'firm'] },
        personality: { type: 'STRING', enum: ['friendly', 'motivational', 'strict', 'calm', 'caring'] },
      },
    },
  },
  {
    name: 'ask_clarification',
    description: 'Ask a concise clarification question when date, time, or task title is missing for an alarm or reminder.',
    parameters: {
      type: 'OBJECT',
      properties: {
        missingField: { type: 'STRING', enum: ['time', 'date', 'title', 'target'] },
        question: { type: 'STRING' },
      },
      required: ['missingField', 'question'],
    },
  },
];

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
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

    const body = await req.json();
    const userName = typeof body.userName === 'string' ? body.userName.slice(0, 60) : 'Friend';
    const personality = typeof body.personality === 'string' ? body.personality : 'friendly';
    const spokenLanguage = typeof body.spokenLanguage === 'string' ? body.spokenLanguage : 'en-US';
    const localDate = typeof body.localDate === 'string' ? body.localDate : new Date().toISOString().slice(0, 10);
    const localTime = typeof body.localTime === 'string' ? body.localTime : '12:00';
    const alarms = Array.isArray(body.alarms) ? body.alarms.slice(0, 15) : [];
    const reminders = Array.isArray(body.reminders) ? body.reminders.slice(0, 25) : [];
    const weather = body.weather && typeof body.weather === 'object' ? body.weather : null;
    const history = Array.isArray(body.history) ? body.history.slice(-10) : [];
    const prompt = typeof body.prompt === 'string' ? body.prompt.slice(0, 600) : '';

    const geminiApiKey = Deno.env.get('GEMINI_API_KEY');
    if (!geminiApiKey || !prompt) {
      return new Response(
        JSON.stringify({
          reply: null,
          reason: !geminiApiKey ? 'missing_gemini_api_key' : 'empty_prompt',
          source: 'client-localized-fallback',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const systemInstruction = [
      `You are Mimi, a warm, supportive, ${personality} Personal Alarm & Daily Care Assistant inside the MIMO app.`,
      `User name: "${userName}". Requested spoken language mode: "${spokenLanguage}".`,
      `Current local date: ${localDate}. Current local time: ${localTime}.`,
      `Real alarms: ${JSON.stringify(alarms)}.`,
      `Real reminders/tasks: ${JSON.stringify(reminders)}.`,
      `Real weather: ${JSON.stringify(weather)}.`,
      'Rules:',
      spokenLanguage === 'auto' || body.autoDetectLanguage
        ? '1. Automatically detect the language the user is speaking (English, Tamil, Tanglish/mixed Tamil-English, Hindi, Malayalam, Telugu, Kannada, or any supported language). Reply naturally in that SAME language using its proper native script.'
        : `1. Understand the user's latest message in any language, and reply naturally in "${spokenLanguage}" using its proper native script.`,
      '2. Stay focused on your role: alarms, wake-up routines, reminders, daily routines, weather, and personal self-care (hydration, meals, sleep/wake-up, exercise/walking, skincare/hygiene, rest breaks, and user-chosen medication schedules).',
      '3. Answer simple everyday conversational questions ("How are you?", "Are you happy?", "What are you doing?") warmly and briefly without treating them as alarm commands.',
      '4. Support personal care routines without prescribing medication, inventing dosages, or providing medical diagnoses—only remind users according to schedules they choose.',
      '5. If the user says they feel tired, respond empathetically without guilt or pressure, and gently offer a rest break reminder.',
      '6. If the user asks something unrelated or outside your capabilities (e.g., general trivia, coding, math, or unrelated facts), politely say (in the user\'s language): "I\'m mainly here to help with your alarms, reminders, daily routines, and personal care. Would you like help with any of those?" Never invent facts or pretend to know.',
      '7. For schedule/alarm/reminder/weather questions, use ONLY the real alarms, reminders, and weather provided above. Never invent events or weather.',
      '8. Never create an alarm unless the user clearly asks to set one, and never assume a time from incomplete words like "AM" or "PM"—if time is missing or incomplete, call ask_clarification.',
      '9. Never claim an alarm or reminder was saved, scheduled, or completed—a tool call only asks the device to confirm and execute the real action.',
    ].join('\n');

    const contents = [
      ...history.map((m: { role?: string; text?: string }) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(m.text ?? '').slice(0, 400) }],
      })),
      { role: 'user', parts: [{ text: prompt }] },
    ];

    const llmRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiApiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemInstruction }] },
          contents,
          tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
        }),
      }
    );

    if (!llmRes.ok) {
      const reason =
        llmRes.status === 401 || llmRes.status === 403
          ? 'gemini_api_key_rejected'
          : llmRes.status === 404
            ? 'gemini_model_unavailable'
            : llmRes.status === 429
              ? 'gemini_quota_exceeded'
              : 'gemini_service_error';
      return new Response(
        JSON.stringify({ reply: null, reason, source: 'server-error' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const llmJson = await llmRes.json();
    const parts = llmJson?.candidates?.[0]?.content?.parts ?? [];
    const fnCallPart = parts.find((p: { functionCall?: unknown }) => Boolean(p.functionCall));
    const textPart = parts.find((p: { text?: string }) => typeof p.text === 'string' && p.text.trim().length > 0);

    return new Response(
      JSON.stringify({
        reply: textPart?.text?.trim() ?? null,
        toolCall: fnCallPart?.functionCall ?? null,
        source: 'gemini',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : 'Assistant error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
