import type { PersonalityType } from '../types/mimo';

export interface SupportedLanguage {
  code: string; // e.g. 'en', 'ta'
  bcp47: string; // e.g. 'en-US', 'ta-IN'
  name: string;
  nativeName: string;
}

export function getLanguageForLocale(bcp47: string): SupportedLanguage {
  if (bcp47.trim().toLowerCase() === 'auto') {
    return {
      code: 'auto',
      bcp47: 'auto',
      name: 'Auto-detect',
      nativeName: 'English / Tamil / Hindi',
    };
  }
  const code = bcp47.split('-')[0].toLowerCase();
  const knownLanguage = SUPPORTED_LANGUAGES.find((language) => language.code === code);
  if (knownLanguage) {
    return { ...knownLanguage, bcp47 };
  }

  type IntlWithDisplayNames = typeof Intl & {
    DisplayNames?: new (
      locales: string | string[],
      options: { type: 'language' }
    ) => { of: (language: string) => string | undefined };
  };
  const DisplayNames = (Intl as IntlWithDisplayNames).DisplayNames;
  const name = DisplayNames ? new DisplayNames('en', { type: 'language' }).of(code) ?? code.toUpperCase() : code.toUpperCase();
  const nativeName = DisplayNames
    ? new DisplayNames(code, { type: 'language' }).of(code) ?? name
    : name;
  return { code, bcp47, name, nativeName };
}

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  { code: 'en', bcp47: 'en-US', name: 'English', nativeName: 'English' },
  { code: 'ta', bcp47: 'ta-IN', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'hi', bcp47: 'hi-IN', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'te', bcp47: 'te-IN', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'kn', bcp47: 'kn-IN', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', bcp47: 'ml-IN', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'bn', bcp47: 'bn-IN', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'mr', bcp47: 'mr-IN', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'pa', bcp47: 'pa-IN', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
  { code: 'es', bcp47: 'es-ES', name: 'Spanish', nativeName: 'Español' },
  { code: 'fr', bcp47: 'fr-FR', name: 'French', nativeName: 'Français' },
  { code: 'de', bcp47: 'de-DE', name: 'German', nativeName: 'Deutsch' },
  { code: 'ja', bcp47: 'ja-JP', name: 'Japanese', nativeName: '日本語' },
  { code: 'ko', bcp47: 'ko-KR', name: 'Korean', nativeName: '한국어' },
  { code: 'zh', bcp47: 'zh-CN', name: 'Chinese', nativeName: '中文' },
  { code: 'ar', bcp47: 'ar-SA', name: 'Arabic', nativeName: 'العربية' },
  { code: 'pt', bcp47: 'pt-BR', name: 'Portuguese', nativeName: 'Português' },
  { code: 'it', bcp47: 'it-IT', name: 'Italian', nativeName: 'Italiano' },
  { code: 'ru', bcp47: 'ru-RU', name: 'Russian', nativeName: 'Русский' },
  { code: 'id', bcp47: 'id-ID', name: 'Indonesian', nativeName: 'Bahasa Indonesia' },
  { code: 'tr', bcp47: 'tr-TR', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'vi', bcp47: 'vi-VN', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'th', bcp47: 'th-TH', name: 'Thai', nativeName: 'ไทย' },
];

export interface UIStrings {
  goodMorning: string;
  goodAfternoon: string;
  goodEvening: string;
  readyPrompt: string;
  nextAlarm: string;
  weather: string;
  streak: string;
  days: string;
  todaysFocus: string;
  talkToMimi: string;
  talkSub: string;
  myAlarms: string;
  myAlarmsSub: string;
  addAlarm: string;
  myReminders: string;
  today: string;
  upcoming: string;
  addReminder: string;
  myProfile: string;
  imAwake: string;
  snooze5: string;
  snooze10: string;
  cancelAlarm: string;
  noMoreSnoozes: string;
  didYouRestWell: string;
  startMyDay: string;
  restWellTonight: string;
  goodNight: string;
  mimiVoice: string;
  tapToSpeak: string;
  saveAlarm: string;
  saveReminder: string;
  saveChanges: string;
  logout: string;
}

const EN_STRINGS: UIStrings = {
  goodMorning: 'Good morning',
  goodAfternoon: 'Good afternoon',
  goodEvening: 'Good evening',
  readyPrompt: '"Ready to make today amazing?"',
  nextAlarm: 'Next Alarm',
  weather: 'Weather',
  streak: 'Streak',
  days: 'days',
  todaysFocus: "Today's Focus",
  talkToMimi: 'Talk to Mimi',
  talkSub: "Need anything? I'm here!",
  myAlarms: 'My Alarms',
  myAlarmsSub: 'Your mornings, your way.',
  addAlarm: 'Add Alarm',
  myReminders: 'My Reminders',
  today: 'Today',
  upcoming: 'Upcoming',
  addReminder: 'Add Reminder',
  myProfile: 'My Profile',
  imAwake: "I'm awake",
  snooze5: 'Snooze 5 min',
  snooze10: 'Snooze 10 min',
  cancelAlarm: 'Cancel alarm',
  noMoreSnoozes: 'No more snoozes, time to get up!',
  didYouRestWell: 'Did you rest well?',
  startMyDay: 'Start my day',
  restWellTonight: 'Rest well tonight',
  goodNight: 'Good night',
  mimiVoice: 'Mimi Voice',
  tapToSpeak: 'Tap below to speak with Mimi.',
  saveAlarm: 'Save Alarm',
  saveReminder: 'Save Reminder',
  saveChanges: 'Save Changes',
  logout: 'Log out',
};

const TRANSLATIONS: Record<string, Partial<UIStrings>> = {
  en: EN_STRINGS,
  ta: {
    goodMorning: 'காலை வணக்கம்',
    goodAfternoon: 'மதிய வணக்கம்',
    goodEvening: 'மாலை வணக்கம்',
    readyPrompt: '"இன்றைய நாளை சிறப்பாக்கத் தயாரா?"',
    nextAlarm: 'அடுத்த அலாரம்',
    weather: 'வானிலை',
    streak: 'தொடர்ச்சி',
    days: 'நாட்கள்',
    todaysFocus: 'இன்றைய இலக்கு',
    talkToMimi: 'மீமியுடன் பேசு',
    talkSub: 'உதவி வேண்டுமா? நான் இருக்கிறேன்!',
    myAlarms: 'என் அலாரங்கள்',
    myAlarmsSub: 'உங்கள் காலை, உங்கள் விருப்பம்.',
    addAlarm: 'அலாரம் சேர்',
    myReminders: 'நினைவூட்டல்கள்',
    today: 'இன்று',
    upcoming: 'வரவிருக்கும்',
    addReminder: 'நினைவூட்டல் சேர்',
    myProfile: 'என் சுயவிவரம்',
    imAwake: 'நான் எழுந்துவிட்டேன்',
    snooze5: '5 நிமிடம் தள்ளிப்போடு',
    snooze10: '10 நிமிடம் தள்ளிப்போடு',
    cancelAlarm: 'அலாரத்தை நிறுத்து',
    noMoreSnoozes: 'இனி தள்ளிப்போட முடியாது, உடனே எழுந்திரு!',
    didYouRestWell: 'நன்றாகத் தூங்கினீர்களா?',
    startMyDay: 'நாளைத் தொடங்கு',
    restWellTonight: 'இரவு நிம்மதியாகத் தூங்குங்கள்',
    goodNight: 'இனிய இரவு',
    mimiVoice: 'மீமி குரல்',
    tapToSpeak: 'பேச கீழே தட்டவும்.',
    saveAlarm: 'அலாரத்தைச் சேமி',
    saveReminder: 'நினைவூட்டலைச் சேமி',
    saveChanges: 'மாற்றங்களைச் சேமி',
    logout: 'வெளியேறு',
  },
  hi: {
    goodMorning: 'सुप्रभात',
    goodAfternoon: 'नमस्ते',
    goodEvening: 'शुभ संध्या',
    readyPrompt: '"आज का दिन शानदार बनाने के लिए तैयार?"',
    nextAlarm: 'अगला अलार्म',
    weather: 'मौसम',
    streak: 'लगातार दिन',
    days: 'दिन',
    todaysFocus: 'आज का लक्ष्य',
    talkToMimi: 'मीमी से बात करें',
    talkSub: 'कुछ चाहिए? मैं यहाँ हूँ!',
    myAlarms: 'मेरे अलार्म',
    myAlarmsSub: 'आपकी सुबह, आपके तरीके से।',
    addAlarm: 'अलार्म जोड़ें',
    myReminders: 'रिमाइंडर',
    today: 'आज',
    upcoming: 'आगामी',
    addReminder: 'रिमाइंडर जोड़ें',
    myProfile: 'मेरी प्रोफ़ाइल',
    imAwake: 'मैं जाग गया',
    snooze5: '5 मिनट स्नूज़',
    snooze10: '10 मिनट स्नूज़',
    cancelAlarm: 'अलार्म बंद करें',
    noMoreSnoozes: 'अब और स्नूज़ नहीं, उठने का समय हो गया!',
    didYouRestWell: 'क्या आपने अच्छी नींद ली?',
    startMyDay: 'दिन की शुरुआत करें',
    restWellTonight: 'रात को आराम से सोएं',
    goodNight: 'शुभ रात्रि',
    mimiVoice: 'मीमी आवाज़',
    tapToSpeak: 'बोलने के लिए नीचे टैप करें।',
    saveAlarm: 'अलार्म सहेजें',
    saveReminder: 'रिमाइंडर सहेजें',
    saveChanges: 'बदलाव सहेजें',
    logout: 'लॉग आउट',
  },
  es: {
    goodMorning: 'Buenos días',
    goodAfternoon: 'Buenas tardes',
    goodEvening: 'Buenas noches',
    readyPrompt: '"¿Listo para hacer hoy increíble?"',
    nextAlarm: 'Próxima alarma',
    weather: 'Clima',
    streak: 'Racha',
    days: 'días',
    todaysFocus: 'Enfoque de hoy',
    talkToMimi: 'Habla con Mimi',
    talkSub: '¿Necesitas algo? ¡Aquí estoy!',
    myAlarms: 'Mis Alarmas',
    myAlarmsSub: 'Tus mañanas, a tu manera.',
    addAlarm: 'Añadir Alarma',
    myReminders: 'Mis Recordatorios',
    today: 'Hoy',
    upcoming: 'Próximos',
    addReminder: 'Añadir Recordatorio',
    myProfile: 'Mi Perfil',
    imAwake: 'Ya desperté',
    snooze5: 'Posponer 5 min',
    snooze10: 'Posponer 10 min',
    cancelAlarm: 'Cancelar alarma',
    noMoreSnoozes: '¡No más posposiciones, es hora de levantarse!',
    didYouRestWell: '¿Descansaste bien?',
    startMyDay: 'Comenzar mi día',
    restWellTonight: 'Descansa bien esta noche',
    goodNight: 'Buenas noches',
    mimiVoice: 'Voz de Mimi',
    tapToSpeak: 'Toca abajo para hablar con Mimi.',
    saveAlarm: 'Guardar Alarma',
    saveReminder: 'Guardar Recordatorio',
    saveChanges: 'Guardar Cambios',
    logout: 'Cerrar sesión',
  },
  fr: {
    goodMorning: 'Bonjour',
    goodAfternoon: 'Bon après-midi',
    goodEvening: 'Bonsoir',
    readyPrompt: '"Prêt à passer une super journée ?"',
    nextAlarm: 'Prochaine alarme',
    weather: 'Météo',
    streak: 'Série',
    days: 'jours',
    todaysFocus: "Objectif du jour",
    talkToMimi: 'Parler à Mimi',
    talkSub: 'Besoin de quoi que ce soit ? Je suis là !',
    myAlarms: 'Mes Alarmes',
    myAlarmsSub: 'Vos matins, à votre façon.',
    addAlarm: 'Ajouter une alarme',
    myReminders: 'Mes Rappels',
    today: "Aujourd'hui",
    upcoming: 'À venir',
    addReminder: 'Ajouter un rappel',
    myProfile: 'Mon Profil',
    imAwake: 'Je suis réveillé',
    snooze5: 'Répéter 5 min',
    snooze10: 'Répéter 10 min',
    cancelAlarm: "Annuler l'alarme",
    noMoreSnoozes: 'Plus de répétition, il est temps de se lever !',
    didYouRestWell: 'Avez-vous bien dormi ?',
    startMyDay: 'Commencer ma journée',
    restWellTonight: 'Reposez-vous bien ce soir',
    goodNight: 'Bonne nuit',
    mimiVoice: 'Voix de Mimi',
    tapToSpeak: 'Appuyez ci-dessous pour parler à Mimi.',
    saveAlarm: "Enregistrer l'alarme",
    saveReminder: 'Enregistrer le rappel',
    saveChanges: 'Enregistrer',
    logout: 'Se déconnecter',
  },
  de: {
    goodMorning: 'Guten Morgen',
    goodAfternoon: 'Guten Tag',
    goodEvening: 'Guten Abend',
    readyPrompt: '"Bereit, den Tag großartig zu machen?"',
    nextAlarm: 'Nächster Wecker',
    weather: 'Wetter',
    streak: 'Serie',
    days: 'Tage',
    todaysFocus: 'Heutiger Fokus',
    talkToMimi: 'Mit Mimi sprechen',
    talkSub: 'Brauchst du etwas? Ich bin da!',
    myAlarms: 'Meine Wecker',
    addAlarm: 'Wecker hinzufügen',
    myReminders: 'Meine Erinnerungen',
    today: 'Heute',
    upcoming: 'Anstehend',
    addReminder: 'Erinnerung hinzufügen',
    myProfile: 'Mein Profil',
    imAwake: 'Ich bin wach',
    snooze5: '5 Min. schlummern',
    snooze10: '10 Min. schlummern',
    noMoreSnoozes: 'Kein Schlummern mehr, Zeit aufzustehen!',
    startMyDay: 'Tag starten',
    goodNight: 'Gute Nacht',
    logout: 'Abmelden',
  },
  ja: {
    goodMorning: 'おはようございます',
    goodAfternoon: 'こんにちは',
    goodEvening: 'こんばんは',
    readyPrompt: '"今日も素晴らしい一日にしよう！"',
    nextAlarm: '次のアラーム',
    weather: '天気',
    streak: '連続記録',
    days: '日',
    todaysFocus: '今日の目標',
    talkToMimi: 'ミミと話す',
    myAlarms: 'アラーム',
    addAlarm: 'アラームを追加',
    myReminders: 'リマインダー',
    today: '今日',
    upcoming: '予定',
    addReminder: 'リマインダーを追加',
    myProfile: 'プロフィール',
    imAwake: '起きました',
    snooze5: '5分スヌーズ',
    snooze10: '10分スヌーズ',
    noMoreSnoozes: 'スヌーズはここまで！起きる時間です！',
    startMyDay: '一日を始める',
    goodNight: 'おやすみなさい',
    logout: 'ログアウト',
  },
  ko: {
    goodMorning: '좋은 아침이에요',
    goodAfternoon: '안녕하세요',
    goodEvening: '좋은 저녁이에요',
    nextAlarm: '다음 알람',
    weather: '날씨',
    streak: '연속',
    days: '일',
    todaysFocus: '오늘의 목표',
    talkToMimi: '미미와 대화하기',
    myAlarms: '내 알람',
    myReminders: '내 리마인더',
    today: '오늘',
    upcoming: '예정',
    myProfile: '내 프로필',
    imAwake: '일어났어요',
    noMoreSnoozes: '더 이상 미룰 수 없어요, 일어날 시간이에요!',
    logout: '로그아웃',
  },
};

export function getUIStrings(_langCode: string): UIStrings {
  return { ...EN_STRINGS, ...(TRANSLATIONS.en ?? {}) };
}

export function getTimeOfDayKey(hour = new Date().getHours()): 'morning' | 'afternoon' | 'evening' | 'night' {
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function normalizeProfileName(name?: string | null): string | null {
  const trimmed = (name ?? '').trim();
  if (!trimmed) return null;
  if (/^(mimo user|user|friend|guest)$/i.test(trimmed)) return null;
  return trimmed;
}

export function getLocalizedGreeting(langCode: string, name: string, hour = new Date().getHours()): string {
  const s = getUIStrings(langCode);
  const tod = getTimeOfDayKey(hour);
  const prefix =
    tod === 'morning'
      ? s.goodMorning
      : tod === 'afternoon'
        ? s.goodAfternoon
        : tod === 'evening'
          ? s.goodEvening
          : s.goodNight;
  const cleanName = normalizeProfileName(name);
  return cleanName ? `${prefix}, ${cleanName}` : prefix;
}

export function detectSpokenLanguage(text: string): string | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  if (/[\u0B80-\u0BFF]/.test(trimmed)) return 'ta-IN';
  if (/[\u0900-\u097F]/.test(trimmed)) return 'hi-IN';
  if (/[\u0C00-\u0C7F]/.test(trimmed)) return 'te-IN';
  if (/[\u0C80-\u0CFF]/.test(trimmed)) return 'kn-IN';
  if (/[\u0D00-\u0D7F]/.test(trimmed)) return 'ml-IN';
  if (/[\u0980-\u09FF]/.test(trimmed)) return 'bn-IN';
  if (/[\u0A00-\u0A7F]/.test(trimmed)) return 'pa-IN';
  if (/[\u0600-\u06FF]/.test(trimmed)) return 'ar-SA';
  if (/[\u3040-\u30FF]/.test(trimmed)) return 'ja-JP';
  if (/[\uAC00-\uD7AF]/.test(trimmed)) return 'ko-KR';
  if (/[\u4E00-\u9FFF]/.test(trimmed)) return 'zh-CN';

  const lower = trimmed.toLowerCase();
  // Mixed Tamil-English (Tanglish) recognition
  if (
    /\b(vanakkam|eppadi|enna|naan|naa|irukken|iruku|irukka|illa|aama|sari|sollu|sollunga|kaalai|maalai|iravu|thoongu|thookam|thoonguren|kalai|mani|ninaivootu|pannu|panna|vaanga|ponga|romba|nalla|konjam|mudichiten|elunthiten|tired aa|tired-a)\b/i.test(
      lower
    )
  ) {
    return 'ta-IN';
  }
  // Hinglish / romanized Hindi recognition
  if (/\b(namaste|kaise|kya|mujhe|haan|nahi|subah|baje|yaad|karna|theek|thakan|neend|utho|soja)\b/i.test(lower)) {
    return 'hi-IN';
  }
  if (/\b(hola|buenos|gracias|despierta|recordatorio)\b/i.test(lower)) return 'es-ES';
  if (/\b(bonjour|merci|comment|rappel|reveille)\b/i.test(lower)) return 'fr-FR';
  if (/\b(hallo|guten|danke|wecker|erinnerung)\b/i.test(lower)) return 'de-DE';

  const strippedForEnglishCheck = trimmed
    .replace(/\b\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?)\b/gi, '')
    .replace(/[\d\s.,:!?;'"()-]+/g, '');
  if (/[a-zA-Z]/.test(strippedForEnglishCheck)) return 'en-US';
  return null;
}

const TIME_GREETINGS: Record<string, Record<'morning' | 'afternoon' | 'evening' | 'night', string>> = {
  en: { morning: 'Good morning', afternoon: 'Good afternoon', evening: 'Good evening', night: 'Good night' },
  ta: { morning: 'காலை வணக்கம்', afternoon: 'மதிய வணக்கம்', evening: 'மாலை வணக்கம்', night: 'இரவு வணக்கம்' },
  hi: { morning: 'सुप्रभात', afternoon: 'नमस्ते', evening: 'शुभ संध्या', night: 'शुभ रात्रि' },
  te: { morning: 'శుభోదయం', afternoon: 'శుభ మధ్యాహ్నం', evening: 'శుభ సాయంత్రం', night: 'శుభ రాత్రి' },
  ml: { morning: 'സുപ്രഭാതം', afternoon: 'ശുഭ മധ്യാഹ്നം', evening: 'ശുഭ സായാഹ്നം', night: 'ശുഭ രാത്രി' },
  kn: { morning: 'ಶುಭೋದಯ', afternoon: 'ಶುಭ ಮಧ್ಯಾಹ್ನ', evening: 'ಶುಭ ಸಂಜೆ', night: 'ಶುಭ ರಾತ್ರಿ' },
  es: { morning: '¡Buenos días', afternoon: '¡Buenas tardes', evening: '¡Buenas tardes', night: '¡Buenas noches' },
  fr: { morning: 'Bonjour', afternoon: 'Bon après-midi', evening: 'Bonsoir', night: 'Bonne nuit' },
};

const PERSONALITY_OPENERS: Record<string, Record<PersonalityType, (name: string | null, greeting: string) => string>> = {
  en: {
    friendly: (n, g) => `${g}${n ? `, ${n}` : ''}! It's time to wake up. Today is a fresh start—how are you feeling?`,
    motivational: (n, g) => `${g}${n ? `, ${n}` : ''}! Rise and shine—you've got everything it takes to make today amazing!`,
    strict: (n, g) => `${g}${n ? `, ${n}` : ''}. It's time to wake up now. Let's get moving right on schedule.`,
    calm: (n, g) => `${g}${n ? `, ${n}` : ''}... take a slow, gentle breath. It's time to wake up peacefully.`,
    caring: (n, g) => `${g}${n ? `, ${n}` : ''}. I hope you rested softly. Take your time waking up—how are you feeling?`,
  },
  ta: {
    friendly: (n, g) => `${g}${n ? ` ${n}` : ''}! எழுந்திருக்க நேரம் ஆச்சு. இன்று ஒரு அழகான புதிய தொடக்கம்—எப்படி உணர்றீங்க?`,
    motivational: (n, g) => `${g}${n ? ` ${n}` : ''}! எழுந்திருங்க, இன்றைய நாளை நீங்க அருமையா வெல்ல முடியும்!`,
    strict: (n, g) => `${g}${n ? ` ${n}` : ''}. சரியான நேரம் ஆச்சு, உடனே எழுந்திருங்க.`,
    calm: (n, g) => `${g}${n ? ` ${n}` : ''}... மெதுவா மூச்சு விட்டு நிம்மதியா எழுந்திருங்க.`,
    caring: (n, g) => `${g}${n ? ` ${n}` : ''}, நல்லா தூங்கினீங்களா? எழுந்திருக்க நேரம் ஆச்சு—எப்படி இருக்கீங்க?`,
  },
  hi: {
    friendly: (n, g) => `${g}${n ? ` ${n}` : ''}! उठने का समय हो गया है। आज एक नई शुरुआत है—कैसा महसूस कर रहे हैं?`,
    motivational: (n, g) => `${g}${n ? ` ${n}` : ''}! उठो और पूरे उत्साह के साथ आज का दिन शानदार बनाओ!`,
    strict: (n, g) => `${g}${n ? ` ${n}` : ''}। अब उठने का समय हो गया है—बिना देर किए शुरुआत करें।`,
    calm: (n, g) => `${g}${n ? ` ${n}` : ''}... गहरी सांस लें और शांति से दिन की शुरुआत करें।`,
    caring: (n, g) => `${g}${n ? ` ${n}` : ''}, उम्मीद है अच्छी नींद आई। आराम से उठें—आज कैसा लग रहा है?`,
  },
  ml: {
    friendly: (n, g) => `${g}${n ? ` ${n}` : ''}! ഉണരാൻ സമയമായി. ഇന്നത്തെ ദിവസം മനോഹരമാകട്ടെ—എങ്ങനെയുണ്ട്?`,
    motivational: (n, g) => `${g}${n ? ` ${n}` : ''}! എഴുന്നേൽക്കൂ, ഇന്നത്തെ ദിവസം നിങ്ങൾക്ക് മികച്ചതാക്കാം!`,
    strict: (n, g) => `${g}${n ? ` ${n}` : ''}. സമയമായി, ഇപ്പോൾ തന്നെ എഴുന്നേൽക്കൂ.`,
    calm: (n, g) => `${g}${n ? ` ${n}` : ''}... സാവധാനം ശ്വാസം എടുത്തു ശാന്തമായി ഉണരൂ.`,
    caring: (n, g) => `${g}${n ? ` ${n}` : ''}, നന്നായി ഉറങ്ങിയോ? സാവധാനം എഴുന്നേൽക്കൂ.`,
  },
  te: {
    friendly: (n, g) => `${g}${n ? ` ${n}` : ''}! నిద్రలేచే సమయం అయింది. ఈ రోజు శుభంగా మొదలవ్వాలి—ఎలా ఉన్నారు?`,
    motivational: (n, g) => `${g}${n ? ` ${n}` : ''}! లేవండి, ఈ రోజు మీరు అద్భుతంగా చేయగలరు!`,
    strict: (n, g) => `${g}${n ? ` ${n}` : ''}. సమయం అయింది, వెంటనే లేవండి.`,
    calm: (n, g) => `${g}${n ? ` ${n}` : ''}... ప్రశాంతంగా శ్వాస తీసుకుంటూ మెల్లగా లేవండి.`,
    caring: (n, g) => `${g}${n ? ` ${n}` : ''}, బాగా నిద్రపోయారా? మెల్లగా లేవండి—ఎలా అనిపిస్తోంది?`,
  },
  kn: {
    friendly: (n, g) => `${g}${n ? ` ${n}` : ''}! ಏಳುವ ಸಮಯವಾಗಿದೆ. ಇಂದಿನ ದಿನ ಸುಂದರವಾಗಿರಲಿ—ಹೇಗಿದ್ದೀರಿ?`,
    motivational: (n, g) => `${g}${n ? ` ${n}` : ''}! ಏಳಿ, ಇಂದಿನ ದಿನವನ್ನು ನೀವು ಅದ್ಭುತವಾಗಿಸಬಹುದು!`,
    strict: (n, g) => `${g}${n ? ` ${n}` : ''}. ಸಮಯವಾಗಿದೆ, ಈಗಲೇ ಏಳಿ.`,
    calm: (n, g) => `${g}${n ? ` ${n}` : ''}... ನಿಧಾನವಾಗಿ ಉಸಿರಾಡಿ ಶಾಂತವಾಗಿ ಎದ್ದೇಳಿ.`,
    caring: (n, g) => `${g}${n ? ` ${n}` : ''}, ಚೆನ್ನಾಗಿ ನಿದ್ದೆ ಬಂತಾ? ನಿಧಾನವಾಗಿ ಏಳಿ—ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?`,
  },
  es: {
    friendly: (n, g) => `${g}${n ? `, ${n}` : ''}! Es hora de despertar. ¿Cómo te sientes hoy?`,
    motivational: (n, g) => `${g}${n ? `, ${n}` : ''}! ¡Arriba, hoy va a ser un gran día!`,
    strict: (n, g) => `${g}${n ? `, ${n}` : ''}. Es hora de levantarse ya.`,
    calm: (n, g) => `${g}${n ? `, ${n}` : ''}... respira suave y despierta con calma.`,
    caring: (n, g) => `${g}${n ? `, ${n}` : ''}, espero que hayas descansado bien. ¿Cómo te sientes?`,
  },
  fr: {
    friendly: (n, g) => `${g}${n ? ` ${n}` : ''} ! Il est temps de se réveiller. Comment te sens-tu aujourd'hui ?`,
    motivational: (n, g) => `${g}${n ? ` ${n}` : ''} ! Debout, une belle journée t'attend !`,
    strict: (n, g) => `${g}${n ? ` ${n}` : ''}. Il est temps de te lever maintenant.`,
    calm: (n, g) => `${g}${n ? ` ${n}` : ''}... respire doucement et réveille-toi en paix.`,
    caring: (n, g) => `${g}${n ? ` ${n}` : ''}, j'espère que tu as bien dormi. Comment te sens-tu ?`,
  },
};

const STRICT_LIMIT_MESSAGES: Record<string, (n: string | null) => string> = {
  en: (n) => `No more snoozes${n ? `, ${n}` : ''}! This is your last wake-up. Time to get up!`,
  ta: (n) => `மூணு தடவை தள்ளிப்போட்டாச்சு${n ? ` ${n}` : ''}! இதுதான் கடைசி அலாரம், உடனே எழுந்திருங்க!`,
  hi: (n) => `तीन बार स्नूज़ हो चुका है${n ? ` ${n}` : ''}! अब और स्नूज़ नहीं—उठने का समय हो गया है!`,
  ml: (n) => `ഇനി സ്നൂസ് ഇല്ല${n ? ` ${n}` : ''}! എഴുന്നേൽക്കാൻ സമയമായി!`,
  te: (n) => `ఇక స్నూజ్ లేదు${n ? ` ${n}` : ''}! నిద్రలేచే సమయం అయింది!`,
  kn: (n) => `ಇನ್ನು ಸ್ನೂಜ್ ಇಲ್ಲ${n ? ` ${n}` : ''}! ಏಳುವ ಸಮಯವಾಗಿದೆ!`,
  es: (n) => `¡Ya van 3 veces${n ? `, ${n}` : ''}! No más posposiciones, ¡es hora de levantarse!`,
  fr: (n) => `C'est le 3e rappel${n ? `, ${n}` : ''} ! Plus de répétition, il est temps de se lever !`,
};

export function buildWakeFollowupMessage(params: {
  langCode: string;
  name: string;
  kind: 'no_response_1' | 'no_response_2' | 'no_response_3' | 'no_response_4' | 'tired_offer' | 'stopped';
  personality?: PersonalityType;
}): string {
  const base = params.langCode.split('-')[0].toLowerCase();
  const n = normalizeProfileName(params.name);
  const p = params.personality ?? 'caring';

  if (base === 'ta') {
    switch (params.kind) {
      case 'no_response_1':
        if (p === 'strict') return `${n ? `${n}, ` : ''}நேரமாச்சு! இப்போவே எழுந்திருங்க.`;
        if (p === 'motivational') return `வாங்க${n ? ` ${n}` : ''}! புதிய நாள் காத்திருக்கு—எழுந்திருக்கத் தயாரா?`;
        if (p === 'calm') return `மெதுவா மூச்சு விடுங்க${n ? ` ${n}` : ''}... இன்னும் தூங்குறீங்களா?`;
        return `ஹே${n ? ` ${n}` : ''}, இன்னும் தூங்குறீங்களா? எப்படி உணர்றீங்க? இன்னைக்கு சோர்வா இருக்கா?`;
      case 'no_response_2':
        if (p === 'strict') return `தாமதிக்காதீங்க${n ? ` ${n}` : ''}. எழுந்து வேலையைத் தொடங்குங்க!`;
        if (p === 'motivational') return `இன்னைக்கு உங்க நாள்${n ? `, ${n}` : ''}! ஒரு சின்ன அடி எடுத்து வையுங்கள்.`;
        return `மெதுவா எழுந்திருங்க${n ? ` ${n}` : ''}. இன்னும் கொஞ்சம் ஓய்வு வேணுமா, இல்லனா தயாரா இருக்கீங்களா?`;
      case 'no_response_3':
        return `சோர்வா இருந்தா சொல்லுங்க, 5 நிமிடம் snooze பண்ணலாம். இல்லனா I'm awake அப்படின்னு சொல்லுங்க.`;
      case 'no_response_4':
        return `நான் இங்கே தான் இருக்கேன்${n ? ` ${n}` : ''}. தயாரானதும் I'm awake சொல்லுங்க, இன்றைய நாளை தொடங்கலாம்.`;
      case 'tired_offer':
        return 'இன்னைக்கு சோர்வா இருக்கா? இன்னும் 5 நிமிடம் தூங்கணுமா?';
      case 'stopped':
        return `சரி${n ? ` ${n}` : ''}, அலாரத்தை நிறுத்திட்டேன். அருமையான நாளா அமைய வாழ்த்துகள்!`;
    }
  }
  if (base === 'hi') {
    switch (params.kind) {
      case 'no_response_1':
        if (p === 'strict') return `${n ? `${n}, ` : ''}समय हो गया है! अब तुरंत उठ जाइए।`;
        if (p === 'motivational') return `चलिए${n ? ` ${n}` : ''}! आज का दिन आपका है—क्या आप उठने के लिए तैयार हैं?`;
        if (p === 'calm') return `गहरी सांस लें${n ? ` ${n}` : ''}... क्या आप अभी भी आराम कर रहे हैं?`;
        return `अरे${n ? ` ${n}` : ''}, क्या आप अभी भी सो रहे हैं? आज थकान महसूस हो रही है क्या?`;
      case 'no_response_2':
        if (p === 'strict') return `और देर मत कीजिए${n ? ` ${n}` : ''}। अब उठकर दिन की शुरुआत करें।`;
        return `आराम से उठें${n ? ` ${n}` : ''}। अगर थकान है तो बताएं, या तैयार हों तो I'm awake कहें।`;
      case 'no_response_3':
        return 'क्या पाँच मिनट का स्नूज़ चाहिए, या अब उठने के लिए तैयार हैं?';
      case 'no_response_4':
        return `मैं यहीं हूँ${n ? ` ${n}` : ''}। जब तैयार हों तो I'm awake कह दें।`;
      case 'tired_offer':
        return 'क्या आज आपको थकान लग रही है? क्या पाँच मिनट और सोना चाहेंगे?';
      case 'stopped':
        return `ठीक है${n ? ` ${n}` : ''}, अलार्म बंद कर दिया है। आपका दिन शुभ हो!`;
    }
  }
  if (base === 'ml') {
    switch (params.kind) {
      case 'no_response_1':
        return `ഹേയ്${n ? ` ${n}` : ''}, ഇതുവരെ ഉണർന്നില്ലേ? സുഖമായി ഉറങ്ങിയോ?`;
      case 'no_response_2':
        return `പതുക്കെ എഴുന്നേൽക്കൂ${n ? ` ${n}` : ''}. ക്ഷീണം തോന്നുന്നുണ്ടോ?`;
      case 'no_response_3':
        return 'അഞ്ചു മിനിറ്റ് കൂടി വേണമെങ്കിൽ പറയൂ, അല്ലെങ്കിൽ I\'m awake എന്ന് പറയൂ.';
      case 'no_response_4':
        return `ഞാൻ ഇവിടെയുണ്ട്${n ? ` ${n}` : ''}. തയ്യാറാകുമ്പോൾ I'm awake എന്ന് പറയൂ.`;
      case 'tired_offer':
        return 'ഇന്ന് ക്ഷീണം തോന്നുന്നുണ്ടോ? അഞ്ചു മിനിറ്റ് കൂടി ഉറങ്ങണോ?';
      case 'stopped':
        return `ശരി${n ? ` ${n}` : ''}, അലാം നിർത്തിയിട്ടുണ്ട്. നല്ലൊരു ദിവസം ആശംസിക്കുന്നു!`;
    }
  }
  if (base === 'te') {
    switch (params.kind) {
      case 'no_response_1':
        return `హే${n ? ` ${n}` : ''}, ఇంకా నిద్రలోనే ఉన్నారా? ఎలా అనిపిస్తోంది?`;
      case 'no_response_2':
        return `నెమ్మదిగా లేవండి${n ? ` ${n}` : ''}. అలసటగా ఉంటే చెప్పండి, లేదంటే సిద్ధంగా ఉన్నారా?`;
      case 'no_response_3':
        return 'ఐదు నిమిషాలు స్నూజ్ కావాలా, లేక లేవడానికి సిద్ధమా?';
      case 'no_response_4':
        return `నేను ఇక్కడే ఉన్నాను${n ? ` ${n}` : ''}. సిద్ధంగా ఉన్నప్పుడు I'm awake అని చెప్పండి.`;
      case 'tired_offer':
        return 'ఈ రోజు అలసటగా ఉందా? మరో ఐదు నిమిషాలు నిద్ర కావాలా?';
      case 'stopped':
        return `సరే${n ? ` ${n}` : ''}, అలారం ఆపేశాను. మీ రోజు శుభంగా ఉండాలని కోరుకుంటున్నాను!`;
    }
  }
  if (base === 'kn') {
    switch (params.kind) {
      case 'no_response_1':
        return `ಹೇ${n ? ` ${n}` : ''}, ಇನ್ನೂ ಮಲಗಿದ್ದೀರಾ? ಹೇಗೆ ಅನಿಸುತ್ತಿದೆ?`;
      case 'no_response_2':
        return `ನಿಧಾನವಾಗಿ ಏಳಿ${n ? ` ${n}` : ''}. ಆಯಾಸವಾಗಿದ್ದರೆ ಹೇಳಿ, ಅಥವಾ ಸಿದ್ಧವಾಗಿದ್ದೀರಾ?`;
      case 'no_response_3':
        return 'ಐದು ನಿಮಿಷ ಸ್ನೂಜ್ ಬೇಕಾ, ಅಥವಾ ಈಗ ಏಳಲು ಸಿದ್ಧರಿದ್ದೀರಾ?';
      case 'no_response_4':
        return `ನಾನು ಇಲ್ಲೇ ಇದ್ದೇನೆ${n ? ` ${n}` : ''}. ಸಿದ್ಧವಾದಾಗ I'm awake ಎಂದು ಹೇಳಿ.`;
      case 'tired_offer':
        return 'ಇಂದು ಆಯಾಸವಾಗಿದೆಯಾ? ಇನ್ನೂ ಐದು ನಿಮಿಷ ನಿದ್ದೆ ಬೇಕಾ?';
      case 'stopped':
        return `ಸರಿ${n ? ` ${n}` : ''}, ಅಲಾರಂ ನಿಲ್ಲಿಸಿದ್ದೇನೆ. ಶುಭ ದಿನವಾಗಲಿ!`;
    }
  }

  switch (params.kind) {
    case 'no_response_1':
      if (p === 'strict') {
        return `Hey${n ? ` ${n}` : ''}, are you still resting? Your alarm is ringing—time to sit up and get moving.`;
      }
      if (p === 'motivational') {
        return `Rise and shine${n ? `, ${n}` : ''}! Are you still resting? Today is full of momentum waiting for you.`;
      }
      if (p === 'calm') {
        return `Take a slow breath${n ? `, ${n}` : ''}... are you still resting? Let's ease into the morning gently.`;
      }
      return `Hey${n ? ` ${n}` : ''}, are you still resting? Take a breath—how are you feeling right now?`;
    case 'no_response_2':
      if (p === 'strict') {
        return `Don't let the morning slip away${n ? `, ${n}` : ''}. Speak up or tap I'm awake so we can start your day.`;
      }
      if (p === 'motivational') {
        return `One small step right now${n ? `, ${n}` : ''}—stretch your arms and let me know you're ready!`;
      }
      if (p === 'calm') {
        return `No rush${n ? `, ${n}` : ''}. Open your eyes slowly and tell me if you need five more minutes.`;
      }
      return `Just checking in gently${n ? `, ${n}` : ''}. If you're feeling tired, let me know and we can take five more minutes.`;
    case 'no_response_3':
      if (p === 'strict') {
        return `This is your third check-in${n ? `, ${n}` : ''}. Time to get out of bed—say I'm awake or snooze if you must.`;
      }
      if (p === 'motivational') {
        return `You've got great things ahead today${n ? `, ${n}` : ''}! Ready to wake up, or need a quick 5-minute snooze?`;
      }
      return `You don't have to rush${n ? `, ${n}` : ''}, though it's time to get up soon. Are you feeling tired, or ready to wake up?`;
    case 'no_response_4':
      if (p === 'strict') {
        return `I'm still here${n ? `, ${n}` : ''}. Say I'm awake right now to stop the alarm and start strong.`;
      }
      return `I'm right here with you${n ? `, ${n}` : ''}. Say I'm awake when you're up, or tap Snooze if you need a short rest.`;
    case 'tired_offer':
      return 'Are you feeling tired today? Would you like five more minutes of sleep?';
    case 'stopped':
      return `Great${n ? `, ${n}` : ''}! I've turned off the alarm. Have a gentle and wonderful day ahead!`;
  }
}

export function buildPersonalizedWakeMessage(params: {
  langCode: string;
  name: string;
  personality: PersonalityType;
  nextReminderTitle?: string;
  alarmLabel?: string;
  snoozeLimitReached?: boolean;
  hour?: number;
}): string {
  const base = params.langCode.split('-')[0].toLowerCase();
  const cleanName = normalizeProfileName(params.name);

  if (params.snoozeLimitReached) {
    return (STRICT_LIMIT_MESSAGES[base] ?? STRICT_LIMIT_MESSAGES.en)(cleanName);
  }

  const tod = getTimeOfDayKey(params.hour ?? new Date().getHours());
  const greetingMap = TIME_GREETINGS[base] ?? TIME_GREETINGS.en;
  const greeting = greetingMap[tod];
  const openers = PERSONALITY_OPENERS[base] ?? PERSONALITY_OPENERS.en;
  let message = openers[params.personality](cleanName, greeting);

  if (params.nextReminderTitle) {
    if (base === 'ta') {
      message += ` இன்று உனக்கு "${params.nextReminderTitle}" நினைவூட்டல் இருக்கு.`;
    } else if (base === 'hi') {
      message += ` आज आपका "${params.nextReminderTitle}" का रिमाइंडर है।`;
    } else if (base === 'ml') {
      message += ` ഇന്ന് നിങ്ങൾക്ക് "${params.nextReminderTitle}" എന്ന ഓർമ്മപ്പെടുത്തൽ ഉണ്ട്.`;
    } else if (base === 'te') {
      message += ` ఈ రోజు మీకు "${params.nextReminderTitle}" రిమైండర్ ఉంది.`;
    } else if (base === 'kn') {
      message += ` ಇಂದು ನಿಮಗೆ "${params.nextReminderTitle}" ಜ್ಞಾಪನೆ ಇದೆ.`;
    } else if (base === 'es') {
      message += ` Hoy tienes pendiente: ${params.nextReminderTitle}.`;
    } else if (base === 'fr') {
      message += ` Tu as un rappel aujourd'hui : ${params.nextReminderTitle}.`;
    } else {
      message += ` Today you have "${params.nextReminderTitle}" scheduled. Let's get ready!`;
    }
  } else if (params.alarmLabel && params.alarmLabel.trim()) {
    if (base === 'en') {
      message += ` Time for ${params.alarmLabel}.`;
    }
  }

  return message;
}

export function buildReminderAnnouncement(params: {
  langCode: string;
  personality: PersonalityType;
  title: string;
}): string {
  const base = params.langCode.split('-')[0].toLowerCase();
  const t = params.title;

  if (base === 'ta') {
    if (params.personality === 'strict') return `கவனம்! இப்போது "${t}" நேரம் ஆச்சு. உடனே செய்!`;
    if (params.personality === 'calm') return `மெதுவா நினைவூட்டுறேன்... "${t}" நேரம் ஆகிவிட்டது.`;
    return `ஹே! இப்போது "${t}" நேரம்! மறக்காம பண்ணுங்க.`;
  }
  if (base === 'hi') {
    if (params.personality === 'strict') return `ध्यान दें! "${t}" का समय हो गया है। अभी पूरा करें!`;
    return `नमस्ते! अब "${t}" का समय है।`;
  }

  switch (params.personality) {
    case 'strict':
      return `Reminder alert: It's time for "${t}". Complete it now!`;
    case 'calm':
      return `Gentle reminder... it's time for "${t}". Take a calm moment for it.`;
    case 'caring':
      return `Hey there, just caring for you—it's time to "${t}".`;
    case 'motivational':
      return `Let's keep that momentum going! Time for "${t}"—you've got this!`;
    default:
      return `Hey! It's time to ${t}. Take a little break and stay on track!`;
  }
}

export interface AssistantLocaleStrings {
  happy: string;
  doing: string;
  wellbeing: string;
  ambiguousTime: string;
  reminderAskTime: (title: string) => string;
  tiredSupport: string;
  unsupportedScope: string;
  setAlarmConfirm: (timeStr: string, label: string) => string;
  createReminderConfirm: (title: string, dueDate: string, timeStr: string) => string;
  completeReminderConfirm: (title: string) => string;
}

const ASSISTANT_STRINGS: Record<string, AssistantLocaleStrings> = {
  en: {
    happy: "Yes, I'm feeling happy and right here to support your day! Need an alarm, reminder, or self-care check-in?",
    doing: "I'm right here keeping an eye on your alarms, reminders, and daily care! How can I help?",
    wellbeing: "I'm doing great and right here with you! What's on your mind today?",
    ambiguousTime: 'I heard a time period, but not the exact hour. What time would you like—for example, 6:00 PM?',
    reminderAskTime: (title) => `What time should I remind you to "${title}"?`,
    tiredSupport: 'I hear you—feeling tired is completely okay. Take a gentle pause if you can. Would you like me to set a short rest break reminder?',
    unsupportedScope: "I'm mainly here to help with your alarms, reminders, daily routines, and personal care. Would you like help with any of those?",
    setAlarmConfirm: (timeStr, label) => `Should I set the "${label}" alarm for ${timeStr}?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Should I add "${title}" for ${dueDate} at ${timeStr}?`,
    completeReminderConfirm: (title) => `Should I mark "${title}" as complete?`,
  },
  ta: {
    happy: 'ஆமாம், நான் மகிழ்ச்சியாக இருக்கிறேன்! அலாரம், நினைவூட்டல் அல்லது சுய-கவனிப்பு உதவி தேவையா?',
    doing: 'நான் உங்கள் அலாரங்கள், நினைவூட்டல்கள் மற்றும் தினசரி பராமரிப்பைக் கவனித்துக்கொண்டிருக்கிறேன்! என்ன உதவி செய்யட்டும்?',
    wellbeing: 'நான் நலமாக இருக்கிறேன்! நீங்கள் எப்படி இருக்கிறீர்கள்? இன்னைக்கு என்ன உதவி செய்யட்டும்?',
    ambiguousTime: 'சரியான நேரம் தெளிவாக இல்லை. உதாரணமாக 6:00 PM போல முழு நேரத்தைச் சொல்லுங்கள்.',
    reminderAskTime: (title) => `"${title}" நினைவூட்டலை எந்த நேரத்தில் அமைக்க வேண்டும்?`,
    tiredSupport: 'சோர்வாக உணர்வது இயல்புதான்—சிறிது ஓய்வு எடுங்கள். ஒரு குறுகிய ஓய்வு நினைவூட்டல் அமைக்கட்டுமா?',
    unsupportedScope: 'நான் முக்கியமாக உங்கள் அலாரங்கள், நினைவூட்டல்கள், தினசரி பழக்கங்கள் மற்றும் தனிப்பட்ட பராமரிப்பில் உதவவே இருக்கிறேன். அவற்றில் ஏதேனும் உதவி வேண்டுமா?',
    setAlarmConfirm: (timeStr, label) => `${timeStr}க்கு "${label}" அலாரத்தை அமைக்கலாமா?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate} அன்று ${timeStr}க்கு "${title}" நினைவூட்டலைச் சேர்க்கலாமா?`,
    completeReminderConfirm: (title) => `"${title}" நினைவூட்டலை முடிந்ததாகக் குறிக்கலாமா?`,
  },
  hi: {
    happy: 'हाँ, मैं बहुत खुश हूँ और आपकी मदद के लिए तैयार हूँ! क्या आपको अलार्म, रिमाइंडर या सेल्फ़-केयर में मदद चाहिए?',
    doing: 'मैं आपके अलार्म, रिमाइंडर और दैनिक देखभाल पर ध्यान दे रही हूँ! आज मैं आपकी क्या मदद कर सकती हूँ?',
    wellbeing: 'मैं बिल्कुल ठीक हूँ! आप कैसे हैं? आज मैं आपकी क्या मदद कर सकती हूँ?',
    ambiguousTime: 'कृपया पूरा समय बताएं—जैसे 6:00 PM, ताकि मैं सही समय समझ सकूँ।',
    reminderAskTime: (title) => `मैं आपको "${title}" की याद किस समय दिलाऊँ?`,
    tiredSupport: 'मैं समझती हूँ—थकान महसूस होना बिल्कुल स्वाभाविक है। थोड़ा आराम कर लें। क्या मैं एक छोटा रेस्ट-ब्रेक रिमाइंडर सेट कर दूँ?',
    unsupportedScope: 'मैं मुख्य रूप से आपके अलार्म, रिमाइंडर, दैनिक दिनचर्या और व्यक्तिगत देखभाल में मदद करने के लिए हूँ। क्या आप इनमें से किसी में मदद चाहेंगे?',
    setAlarmConfirm: (timeStr, label) => `क्या मैं ${timeStr} के लिए "${label}" अलार्म सेट करूँ?`,
    createReminderConfirm: (title, dueDate, timeStr) => `क्या मैं ${dueDate} को ${timeStr} के लिए "${title}" रिमाइंडर जोड़ दूँ?`,
    completeReminderConfirm: (title) => `क्या मैं "${title}" रिमाइंडर को पूरा चिह्नित करूँ?`,
  },
  te: {
    happy: 'అవును, నేను సంతోషంగా ఉన్నాను! అలారం, రిమైండర్ లేదా వ్యక్తిగత సంరక్షణలో సహాయం కావాలా?',
    doing: 'నేను మీ అలారాలు, రిమైండర్లు మరియు రోజువారీ సంరక్షణను చూసుకుంటున్నాను! ఎలా సహాయం చేయమంటారు?',
    wellbeing: 'నేను చాలా బాగున్నాను! మీరు ఎలా ఉన్నారు?',
    ambiguousTime: 'దయచేసి పూర్తి సమయం చెప్పండి—ఉదాహరణకు 6:00 PM.',
    reminderAskTime: (title) => `"${title}" కోసం ఏ సమయానికి రిమైండర్ పెట్టమంటారు?`,
    tiredSupport: 'అలసటగా అనిపించడం సహజమే. కాసేపు విశ్రాంతి తీసుకోండి. చిన్న రెస్ట్ బ్రేక్ రిమైండర్ పెట్టమంటారా?',
    unsupportedScope: 'నేను ప్రధానంగా మీ అలారాలు, రిమైండర్లు, రోజువారీ దినచర్య మరియు వ్యక్తిగత సంరక్షణలో సహాయం చేయడానికి ఉన్నాను. వాటిలో ఏదైనా సహాయం కావాలా?',
    setAlarmConfirm: (timeStr, label) => `${timeStr}కు "${label}" అలారం సెట్ చేయమంటారా?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate}న ${timeStr}కు "${title}" రిమైండర్ జోడించమంటారా?`,
    completeReminderConfirm: (title) => `"${title}" పూర్తయినట్లు గుర్తించమంటారా?`,
  },
  kn: {
    happy: 'ಹೌದು, ನಾನು ಸಂತೋಷವಾಗಿದ್ದೇನೆ! ಅಲಾರಂ, ಜ್ಞಾಪನೆ ಅಥವಾ ವೈಯಕ್ತಿಕ ಆರೈಕೆಯಲ್ಲಿ ಸಹಾಯ ಬೇಕೇ?',
    doing: 'ನಾನು ನಿಮ್ಮ ಅಲಾರಂಗಳು, ಜ್ಞಾಪನೆಗಳು ಮತ್ತು ದೈನಂದಿನ ಆರೈಕೆಯನ್ನು ನೋಡಿಕೊಳ್ಳುತ್ತಿದ್ದೇನೆ! ಹೇಗೆ ಸಹಾಯ ಮಾಡಲಿ?',
    wellbeing: 'ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ! ನೀವು ಹೇಗಿದ್ದೀರಿ?',
    ambiguousTime: 'ದಯವಿಟ್ಟು ನಿಖರವಾದ ಸಮಯವನ್ನು ಹೇಳಿ—ಉದಾಹರಣೆಗೆ 6:00 PM.',
    reminderAskTime: (title) => `"${title}" ಜ್ಞಾಪನೆಯನ್ನು ಯಾವ ಸಮಯಕ್ಕೆ ಹೊಂದಿಸಬೇಕು?`,
    tiredSupport: 'ಆಯಾಸವಾಗುವುದು ಸಹಜ. ಸ್ವಲ್ಪ ವಿಶ್ರಾಂತಿ ತೆಗೆದುಕೊಳ್ಳಿ. ಸಣ್ಣ ವಿಶ್ರಾಂತಿ ವಿರಾಮದ ಜ್ಞಾಪನೆಯನ್ನು ಹೊಂದಿಸಲೇ?',
    unsupportedScope: 'ನಾನು ಮುಖ್ಯವಾಗಿ ನಿಮ್ಮ ಅಲಾರಂಗಳು, ಜ್ಞಾಪನೆಗಳು, ದೈನಂದಿನ ದಿನಚರಿ ಮತ್ತು ವೈಯಕ್ತಿಕ ಆರೈಕೆಯಲ್ಲಿ ಸಹಾಯ ಮಾಡಲು ಇದ್ದೇನೆ. ಅವುಗಳಲ್ಲಿ ಯಾವುದಾದರೂ ಸಹಾಯ ಬೇಕೇ?',
    setAlarmConfirm: (timeStr, label) => `${timeStr}ಕ್ಕೆ "${label}" ಅಲಾರಂ ಅನ್ನು ಸೆಟ್ ಮಾಡಲೇ?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate} ರಂದು ${timeStr}ಕ್ಕೆ "${title}" ಜ್ಞಾಪನೆಯನ್ನು ಸೇರಿಸಲೇ?`,
    completeReminderConfirm: (title) => `"${title}" ಪೂರ್ಣಗೊಂಡಿದೆ ಎಂದು ಗುರುತಿಸಲೇ?`,
  },
  ml: {
    happy: 'അതെ, ഞാൻ സന്തോഷവതിയാണ്! അലാറം, ഓർമ്മപ്പെടുത്തൽ, അല്ലെങ്കിൽ ദൈനംദിന പരിചരണത്തിൽ സഹായം വേണോ?',
    doing: 'ഞാൻ നിങ്ങളുടെ അലാറങ്ങളും ഓർമ്മപ്പെടുത്തലുകളും ശ്രദ്ധിച്ചുകൊണ്ടിരിക്കുകയാണ്! എന്ത് സഹായമാണ് വേണ്ടത്?',
    wellbeing: 'ഞാൻ സുഖമായിരിക്കുന്നു! നിങ്ങൾക്ക് സുഖമാണോ?',
    ambiguousTime: 'ദയവായി കൃത്യമായ സമയം പറയൂ—ഉദാഹരണത്തിന് 6:00 PM.',
    reminderAskTime: (title) => `"${title}" എപ്പോൾ ഓർമ്മിപ്പിക്കണം?`,
    tiredSupport: 'ക്ഷീണം തോന്നുന്നത് സ്വാഭാവികമാണ്. അല്പം വിശ്രമിക്കൂ. ഒരു ചെറിയ റെസ്റ്റ് ബ്രേക്ക് ഓർമ്മപ്പെടുത്തൽ വെക്കട്ടെ?',
    unsupportedScope: 'ഞാൻ പ്രധാനമായും നിങ്ങളുടെ അലാറങ്ങൾ, ഓർമ്മപ്പെടുത്തലുകൾ, ദിനചര്യകൾ, വ്യക്തിഗത പരിചരണം എന്നിവയിൽ സഹായിക്കാനാണ് ഉള്ളത്. ഇതിൽ ഏതെങ്കിലും സഹായം വേണോ?',
    setAlarmConfirm: (timeStr, label) => `${timeStr}-ന് "${label}" അലാം സെറ്റ് ചെയ്യട്ടെ?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate}-ന് ${timeStr}-ന് "${title}" ഓർമ്മപ്പെടുത്തൽ ചേർക്കട്ടെ?`,
    completeReminderConfirm: (title) => `"${title}" പൂർത്തിയായതായി അടയാളപ്പെടുത്തട്ടെ?`,
  },
  bn: {
    happy: 'হ্যাঁ, আমি খুব খুশি আছি! আপনার অ্যালার্ম, রিমাইন্ডার বা দৈনন্দিন যত্নে কোনো সাহায্য লাগবে?',
    doing: 'আমি আপনার অ্যালার্ম, রিমাইন্ডার আর দৈনন্দিন রুটিন সামলাতে সাহায্য করছি! কীভাবে সাহায্য করতে পারি?',
    wellbeing: 'আমি ভালো আছি! আপনি কেমন আছেন?',
    ambiguousTime: 'দয়া করে সঠিক সময়টা বলুন—যেমন সন্ধ্যা ৬:০০ বা 6:00 PM।',
    reminderAskTime: (title) => `"${title}" রিমাইন্ডারটি কোন সময়ের জন্য সেট করব?`,
    tiredSupport: 'ক্লান্ত লাগা খুবই স্বাভাবিক। একটু বিশ্রাম নিন। আমি কি একটি ছোট বিশ্রামের রিমাইন্ডার সেট করে দেব?',
    unsupportedScope: 'আমি মূলত আপনার অ্যালার্ম, রিমাইন্ডার, দৈনন্দিন রুটিন এবং ব্যক্তিগত যত্নে সাহায্য করার জন্য আছি। এগুলোর কোনোটিতে সাহায্য লাগবে?',
    setAlarmConfirm: (timeStr, label) => `${timeStr}-এর জন্য "${label}" অ্যালার্ম কি সেট করব?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate} তারিখে ${timeStr}-এ "${title}" রিমাইন্ডার যোগ করব কি?`,
    completeReminderConfirm: (title) => `"${title}" সম্পূর্ণ হিসেবে চিহ্নিত করব কি?`,
  },
  mr: {
    happy: 'हो, मी आनंदात आहे! तुम्हाला अलार्म, रिमाइंडर किंवा वैयक्तिक काळजीसाठी मदत हवी आहे का?',
    doing: 'मी तुमचे अलार्म, रिमाइंडर्स आणि दैनंदिन दिनचर्या सांभाळत आहे! कशी मदत करू?',
    wellbeing: 'मी छान आहे! तुम्ही कसे आहात?',
    ambiguousTime: 'कृपया अचूक वेळ सांगा—उदाहरणार्थ 6:00 PM.',
    reminderAskTime: (title) => `"${title}" साठी किती वाजता रिमाइंडर लावू?`,
    tiredSupport: 'थकवा जाणवणे अगदी स्वाभाविक आहे. थोडी विश्रांती घ्या. मी एक छोटा विश्रांतीचा रिमाइंडर सेट करू का?',
    unsupportedScope: 'मी मुख्यतः तुमचे अलार्म, रिमाइंडर्स, दैनंदिन दिनचर्या आणि वैयक्तिक काळजी यात मदत करण्यासाठी आहे. यापैकी कशात मदत हवी आहे का?',
    setAlarmConfirm: (timeStr, label) => `${timeStr} साठी "${label}" अलार्म सेट करू का?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate} रोजी ${timeStr} साठी "${title}" रिमाइंडर जोडू का?`,
    completeReminderConfirm: (title) => `"${title}" पूर्ण झाले म्हणून चिन्हांकित करू का?`,
  },
  pa: {
    happy: 'ਹਾਂ, ਮੈਂ ਖੁਸ਼ ਹਾਂ! ਕੀ ਤੁਹਾਨੂੰ ਅਲਾਰਮ, ਰੀਮਾਈਂਡਰ ਜਾਂ ਰੋਜ਼ਾਨਾ ਦੇਖਭਾਲ ਵਿੱਚ ਮਦਦ ਚਾਹੀਦੀ ਹੈ?',
    doing: 'ਮੈਂ ਤੁਹਾਡੇ ਅਲਾਰਮ, ਰੀਮਾਈਂਡਰ ਅਤੇ ਰੋਜ਼ਾਨਾ ਰੁਟੀਨ ਦਾ ਧਿਆਨ ਰੱਖ ਰਹੀ ਹਾਂ! ਮੈਂ ਕਿਵੇਂ ਮਦਦ ਕਰਾਂ?',
    wellbeing: 'ਮੈਂ ਬਿਲਕੁਲ ਠੀਕ ਹਾਂ! ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?',
    ambiguousTime: 'ਕਿਰਪਾ ਕਰਕੇ ਪੂਰਾ ਸਮਾਂ ਦੱਸੋ—ਜਿਵੇਂ 6:00 PM।',
    reminderAskTime: (title) => `"${title}" ਲਈ ਕਿਹੜੇ ਸਮੇਂ ਰੀਮਾਈਂਡਰ ਸੈੱਟ ਕਰਾਂ?`,
    tiredSupport: 'ਥਕਾਵਟ ਮਹਿਸੂਸ ਹੋਣਾ ਸੁਭਾਵਿਕ ਹੈ। ਥੋੜ੍ਹਾ ਆਰਾਮ ਕਰ ਲਓ। ਕੀ ਮੈਂ ਇੱਕ ਛੋਟਾ ਆਰਾਮ-ਬ੍ਰੇਕ ਰੀਮਾਈਂਡਰ ਲਗਾ ਦੇਵਾਂ?',
    unsupportedScope: 'ਮੈਂ ਮੁੱਖ ਤੌਰ ਤੇ ਤੁਹਾਡੇ ਅਲਾਰਮ, ਰੀਮਾਈਂਡਰ, ਰੋਜ਼ਾਨਾ ਰੁਟੀਨ ਅਤੇ ਨਿੱਜੀ ਦੇਖਭਾਲ ਵਿੱਚ ਮਦਦ ਕਰਨ ਲਈ ਹਾਂ। ਕੀ ਤੁਹਾਨੂੰ ਇਹਨਾਂ ਵਿੱਚੋਂ ਕਿਸੇ ਵਿੱਚ ਮਦਦ ਚਾਹੀਦੀ ਹੈ?',
    setAlarmConfirm: (timeStr, label) => `ਕੀ ਮੈਂ ${timeStr} ਲਈ "${label}" ਅਲਾਰਮ ਸੈੱਟ ਕਰਾਂ?`,
    createReminderConfirm: (title, dueDate, timeStr) => `ਕੀ ਮੈਂ ${dueDate} ਨੂੰ ${timeStr} ਲਈ "${title}" ਰੀਮਾਈਂਡਰ ਜੋੜਾਂ?`,
    completeReminderConfirm: (title) => `ਕੀ ਮੈਂ "${title}" ਨੂੰ ਪੂਰਾ ਹੋਇਆ ਮਾਰਕ ਕਰਾਂ?`,
  },
  es: {
    happy: '¡Sí, estoy muy feliz y lista para ayudarte! ¿Necesitas una alarma, un recordatorio o algo de cuidado personal?',
    doing: 'Estoy aquí cuidando tus alarmas, recordatorios y rutina diaria. ¿En qué te ayudo?',
    wellbeing: '¡Estoy muy bien y aquí contigo! ¿Cómo te sientes hoy?',
    ambiguousTime: 'Escuché una parte de la hora, pero falta la hora exacta. Por ejemplo: 6:00 PM.',
    reminderAskTime: (title) => `¿A qué hora quieres que te recuerde "${title}"?`,
    tiredSupport: 'Te entiendo—sentirse cansado es normal. Tómate una pausa tranquila. ¿Quieres que programe un recordatorio de descanso?',
    unsupportedScope: 'Estoy aquí principalmente para ayudarte con tus alarmas, recordatorios, rutinas diarias y cuidado personal. ¿Te gustaría ayuda con alguno de ellos?',
    setAlarmConfirm: (timeStr, label) => `¿Debo configurar la alarma "${label}" para las ${timeStr}?`,
    createReminderConfirm: (title, dueDate, timeStr) => `¿Agrego "${title}" para el ${dueDate} a las ${timeStr}?`,
    completeReminderConfirm: (title) => `¿Marco "${title}" como completado?`,
  },
  fr: {
    happy: "Oui, je suis ravie et là pour t'aider ! Besoin d'une alarme, d'un rappel ou d'un moment de bien-être ?",
    doing: 'Je veille sur tes alarmes, tes rappels et ta routine quotidienne. Comment puis-je aider ?',
    wellbeing: 'Je vais très bien et je suis là avec toi ! Comment te sens-tu ?',
    ambiguousTime: "J'ai besoin de l'heure exacte, par exemple 18:00 ou 6:00 PM.",
    reminderAskTime: (title) => `À quelle heure dois-je te rappeler "${title}" ?`,
    tiredSupport: "Je comprends—c'est normal de se sentir fatigué. Prends une petite pause si tu peux. Veux-tu un rappel de pause repos ?",
    unsupportedScope: 'Je suis principalement là pour tes alarmes, rappels, routines quotidiennes et soins personnels. Souhaites-tu de l’aide avec cela ?',
    setAlarmConfirm: (timeStr, label) => `Dois-je régler l'alarme "${label}" pour ${timeStr} ?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Dois-je ajouter "${title}" pour le ${dueDate} à ${timeStr} ?`,
    completeReminderConfirm: (title) => `Dois-je marquer "${title}" comme terminé ?`,
  },
  de: {
    happy: 'Ja, ich bin glücklich und gern für dich da! Brauchst du einen Wecker, eine Erinnerung oder etwas Selbstfürsorge?',
    doing: 'Ich kümmere mich um deine Wecker, Erinnerungen und deine Tagesroutine. Wie kann ich helfen?',
    wellbeing: 'Mir geht es prima! Wie fühlst du dich heute?',
    ambiguousTime: 'Bitte nenne mir eine genaue Uhrzeit, zum Beispiel 18:00 oder 6:00 PM.',
    reminderAskTime: (title) => `Um wie viel Uhr soll ich dich an "${title}" erinnern?`,
    tiredSupport: 'Ich verstehe dich—müde zu sein ist völlig in Ordnung. Gönn dir eine kurze Pause. Soll ich eine kleine Ruheerinnerung einstellen?',
    unsupportedScope: 'Ich helfe hauptsächlich bei deinen Weckern, Erinnerungen, Tagesroutinen und deiner Selbstfürsorge. Möchtest du dabei Hilfe?',
    setAlarmConfirm: (timeStr, label) => `Soll ich den Wecker "${label}" für ${timeStr} stellen?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Soll ich "${title}" für ${dueDate} um ${timeStr} hinzufügen?`,
    completeReminderConfirm: (title) => `Soll ich "${title}" als erledigt markieren?`,
  },
  ja: {
    happy: 'はい、とても元気で嬉しいです！アラームやリマインダー、日々のケアのお手伝いは必要ですか？',
    doing: 'あなたのアラームやリマインダー、毎日のケアを見守っています！何かお手伝いしましょうか？',
    wellbeing: 'とても元気ですよ！今日の調子はいかがですか？',
    ambiguousTime: '正確な時刻を教えてください（例：6:00 PM）。',
    reminderAskTime: (title) => `「${title}」のリマインダーは何時に設定しますか？`,
    tiredSupport: '疲れているのですね、無理しないでくださいね。短い休憩リマインダーを設定しましょうか？',
    unsupportedScope: '私は主にアラーム、リマインダー、毎日のルーティン、セルフケアのお手伝いをしています。これらについてお手伝いしましょうか？',
    setAlarmConfirm: (timeStr, label) => `${timeStr}に「${label}」のアラームを設定しますか？`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate}の${timeStr}に「${title}」を追加しますか？`,
    completeReminderConfirm: (title) => `「${title}」を完了にしますか？`,
  },
  ko: {
    happy: '네, 기분이 좋고 도와드릴 준비가 되어 있어요! 알람, 알림, 또는 일상 케어가 필요하신가요?',
    doing: '알람, 알림, 그리고 매일의 케어를 챙기고 있어요! 무엇을 도와드릴까요?',
    wellbeing: '저는 아주 좋아요! 오늘 기분은 어떠신가요?',
    ambiguousTime: '정확한 시간을 알려주세요. 예를 들어 6:00 PM처럼 말씀해 주세요.',
    reminderAskTime: (title) => `"${title}" 알림을 몇 시에 설정할까요?`,
    tiredSupport: '피곤하신 건 당연해요. 잠시 쉬어가셔도 괜찮아요. 짧은 휴식 알림을 설정해 드릴까요?',
    unsupportedScope: '저는 주로 알람, 알림, 일상 루틴 및 개인 케어를 도와드리기 위해 있어요. 이 중 도움이 필요하신가요?',
    setAlarmConfirm: (timeStr, label) => `${timeStr}에 "${label}" 알람을 설정할까요?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate} ${timeStr}에 "${title}" 알림을 추가할까요?`,
    completeReminderConfirm: (title) => `"${title}"을(를) 완료로 표시할까요?`,
  },
  zh: {
    happy: '是的，我很开心，也很乐意陪你！需要设置闹钟、提醒或日常护理吗？',
    doing: '我正守护着你的闹钟、提醒和日常护理！有什么可以帮你的吗？',
    wellbeing: '我很好！你今天感觉怎么样？',
    ambiguousTime: '请告诉我具体时间，例如 6:00 PM。',
    reminderAskTime: (title) => `你想让我在几点提醒你“${title}”？`,
    tiredSupport: '累了很正常，别给自己压力，休息一下吧。要我为你设一个短暂的休息提醒吗？',
    unsupportedScope: '我主要帮助你管理闹钟、提醒、日常作息和个人护理。你需要这些方面的帮助吗？',
    setAlarmConfirm: (timeStr, label) => `要将“${label}”闹钟设为 ${timeStr} 吗？`,
    createReminderConfirm: (title, dueDate, timeStr) => `要在 ${dueDate} ${timeStr} 添加“${title}”提醒吗？`,
    completeReminderConfirm: (title) => `要将“${title}”标记为已完成吗？`,
  },
  ar: {
    happy: 'نعم، أنا سعيدة ومستعدة لمساعدتك! هل تحتاج إلى منبه أو تذكير أو روتين عناية يومي؟',
    doing: 'أنا هنا أتابع منبهاتك وتذكيراتك وعنايتك اليومية! كيف يمكنني مساعدتك؟',
    wellbeing: 'أنا بخير تماماً! كيف حالك اليوم؟',
    ambiguousTime: 'يرجى تحديد الوقت بدقة، مثلاً 6:00 PM.',
    reminderAskTime: (title) => `في أي وقت تريد أن أذكرك بـ "${title}"؟`,
    tiredSupport: 'أتفهم شعورك بالتعب، خذ استراحة لطيفة إذا استطعت. هل تريد أن أضبط تذكيراً لوقت راحة قصير؟',
    unsupportedScope: 'أنا هنا بشكل أساسي لمساعدتك في المنبهات والتذكيرات والروتين اليومي والعناية الشخصية. هل تود المساعدة في أي منها؟',
    setAlarmConfirm: (timeStr, label) => `هل أضبط منبه "${label}" للساعة ${timeStr}؟`,
    createReminderConfirm: (title, dueDate, timeStr) => `هل أضيف تذكير "${title}" ليوم ${dueDate} الساعة ${timeStr}؟`,
    completeReminderConfirm: (title) => `هل أحدد "${title}" كمكتمل؟`,
  },
  pt: {
    happy: 'Sim, estou muito feliz e pronta para ajudar! Precisa de um alarme, lembrete ou cuidado diário?',
    doing: 'Estou aqui cuidando dos seus alarmes, lembretes e rotina diária. Como posso ajudar?',
    wellbeing: 'Estou ótima e aqui com você! Como está se sentindo hoje?',
    ambiguousTime: 'Por favor, informe o horário exato, como 6:00 PM.',
    reminderAskTime: (title) => `A que horas devo lembrar você de "${title}"?`,
    tiredSupport: 'Eu entendo—sentir cansaço é normal. Faça uma pausa tranquila se puder. Quer que eu crie um lembrete de descanso?',
    unsupportedScope: 'Estou aqui principalmente para ajudar com seus alarmes, lembretes, rotinas diárias e cuidados pessoais. Gostaria de ajuda com algum deles?',
    setAlarmConfirm: (timeStr, label) => `Devo definir o alarme "${label}" para ${timeStr}?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Devo adicionar "${title}" para ${dueDate} às ${timeStr}?`,
    completeReminderConfirm: (title) => `Devo marcar "${title}" como concluído?`,
  },
  it: {
    happy: 'Sì, sono felice e pronta ad aiutarti! Hai bisogno di una sveglia, un promemoria o un momento di cura personale?',
    doing: 'Sono qui a tenere d’occhio le tue sveglie, i promemoria e la tua routine quotidiana! Come posso aiutarti?',
    wellbeing: 'Sto benissimo e sono qui con te! Come stai oggi?',
    ambiguousTime: 'Per favore indicami l’orario esatto, ad esempio 6:00 PM.',
    reminderAskTime: (title) => `A che ora devo ricordarti "${title}"?`,
    tiredSupport: 'Ti capisco—sentirsi stanchi è del tutto normale. Fai una piccola pausa se puoi. Vuoi che imposti un promemoria per riposare?',
    unsupportedScope: 'Sono qui soprattutto per aiutarti con sveglie, promemoria, routine quotidiane e cura personale. Vuoi aiuto con uno di questi?',
    setAlarmConfirm: (timeStr, label) => `Imposto la sveglia "${label}" per le ${timeStr}?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Aggiungo "${title}" per il ${dueDate} alle ${timeStr}?`,
    completeReminderConfirm: (title) => `Segno "${title}" come completato?`,
  },
  ru: {
    happy: 'Да, я счастлива и готова помочь! Нужен будильник, напоминание или забота о себе?',
    doing: 'Я слежу за твоими будильниками, напоминаниями и ежедневным уходом! Чем помочь?',
    wellbeing: 'У меня всё отлично! Как твоё самочувствие сегодня?',
    ambiguousTime: 'Пожалуйста, уточни точное время, например 6:00 PM.',
    reminderAskTime: (title) => `На какое время поставить напоминание «${title}»?`,
    tiredSupport: 'Понимаю, уставать — это совершенно нормально. Сделай небольшой перерыв. Поставить напоминание об отдыхе?',
    unsupportedScope: 'Я в основном помогаю с будильниками, напоминаниями, распорядком дня и уходом за собой. Помочь с чем-то из этого?',
    setAlarmConfirm: (timeStr, label) => `Поставить будильник «${label}» на ${timeStr}?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Добавить «${title}» на ${dueDate} в ${timeStr}?`,
    completeReminderConfirm: (title) => `Отметить «${title}» как выполненное?`,
  },
  id: {
    happy: 'Ya, aku merasa senang dan siap menemanimu! Perlu alarm, pengingat, atau perawatan harian?',
    doing: 'Aku sedang menjaga alarm, pengingat, dan rutinitas harianmu! Ada yang bisa kubantu?',
    wellbeing: 'Aku baik-baik saja! Bagaimana perasaanmu hari ini?',
    ambiguousTime: 'Tolong sebutkan jam pastinya, misalnya 6:00 PM.',
    reminderAskTime: (title) => `Jam berapa aku harus mengingatkanmu untuk "${title}"?`,
    tiredSupport: 'Aku mengerti—merasa lelah itu wajar sekali. Istirahatlah sebentar jika bisa. Mau kubuatkan pengingat istirahat singkat?',
    unsupportedScope: 'Aku terutama di sini untuk membantu alarm, pengingat, rutinitas harian, dan perawatan dirimu. Mau dibantu salah satunya?',
    setAlarmConfirm: (timeStr, label) => `Apakah aku atur alarm "${label}" untuk ${timeStr}?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Tambahkan "${title}" untuk ${dueDate} pukul ${timeStr}?`,
    completeReminderConfirm: (title) => `Tandai "${title}" sebagai selesai?`,
  },
  tr: {
    happy: 'Evet, çok mutluyum ve yanındayım! Alarm, hatırlatıcı veya günlük bakım konusunda yardım ister misin?',
    doing: 'Alarmlarını, hatırlatıcılarını ve günlük bakımını takip ediyorum! Nasıl yardımcı olabilirim?',
    wellbeing: 'Çok iyiyim! Sen nasılsın?',
    ambiguousTime: 'Lütfen tam saati söyle, örneğin 6:00 PM.',
    reminderAskTime: (title) => `"${title}" hatırlatıcısını saat kaçta kurayım?`,
    tiredSupport: 'Seni anlıyorum—yorgun hissetmek çok normal. Kısa bir mola verebilirsin. Küçük bir dinlenme hatırlatıcısı kurmamı ister misin?',
    unsupportedScope: 'Ben esas olarak alarmların, hatırlatıcıların, günlük rutinlerin ve kişisel bakımın için buradayım. Bunlardan biriyle yardımcı olmamı ister misin?',
    setAlarmConfirm: (timeStr, label) => `"${label}" alarmını ${timeStr} için kurayım mı?`,
    createReminderConfirm: (title, dueDate, timeStr) => `${dueDate} tarihinde ${timeStr} için "${title}" ekleyeyim mi?`,
    completeReminderConfirm: (title) => `"${title}" tamamlandı olarak işaretlensin mi?`,
  },
  vi: {
    happy: 'Có chứ, mình rất vui và luôn sẵn sàng hỗ trợ bạn! Bạn cần đặt báo thức, nhắc nhở hay chăm sóc bản thân không?',
    doing: 'Mình đang theo dõi báo thức, nhắc nhở và thói quen hằng ngày cho bạn! Mình giúp gì được nào?',
    wellbeing: 'Mình rất khỏe! Hôm nay bạn thế nào?',
    ambiguousTime: 'Bạn hãy nói rõ giờ cụ thể nhé, ví dụ 6:00 PM.',
    reminderAskTime: (title) => `Bạn muốn mình nhắc "${title}" vào lúc mấy giờ?`,
    tiredSupport: 'Mình hiểu—cảm thấy mệt là chuyện bình thường. Hãy nghỉ ngơi một chút nếu có thể. Bạn có muốn mình đặt nhắc nhở nghỉ ngơi ngắn không?',
    unsupportedScope: 'Mình chủ yếu hỗ trợ về báo thức, nhắc nhở, thói quen hằng ngày và chăm sóc bản thân. Bạn có muốn mình giúp việc nào trong số đó không?',
    setAlarmConfirm: (timeStr, label) => `Mình đặt báo thức "${label}" lúc ${timeStr} nhé?`,
    createReminderConfirm: (title, dueDate, timeStr) => `Mình thêm nhắc nhở "${title}" vào ${dueDate} lúc ${timeStr} nhé?`,
    completeReminderConfirm: (title) => `Mình đánh dấu "${title}" là đã xong nhé?`,
  },
  th: {
    happy: 'ใช่ค่ะ ฉันมีความสุขและพร้อมดูแลคุณ! ต้องการตั้งปลุก เตือนความจำ หรือดูแลตัวเองไหมคะ?',
    doing: 'ฉันกำลังดูแลนาฬิกาปลุก การแจ้งเตือน และกิจวัตรประจำวันของคุณอยู่ค่ะ ให้ช่วยอะไรดีคะ?',
    wellbeing: 'ฉันสบายดีค่ะ! วันนี้คุณเป็นอย่างไรบ้างคะ?',
    ambiguousTime: 'กรุณาระบุเวลาที่ชัดเจน เช่น 6:00 PM ค่ะ',
    reminderAskTime: (title) => `ให้เตือนเรื่อง "${title}" ตอนกี่โมงดีคะ?`,
    tiredSupport: 'เข้าใจเลยค่ะ การรู้สึกเหนื่อยเป็นเรื่องธรรมดา ลองพักสักครู่ดูไหมคะ ให้ฉันตั้งเตือนพักผ่อนสั้นๆ ไหม?',
    unsupportedScope: 'ฉันอยู่ที่นี่เพื่อช่วยเรื่องนาฬิกาปลุก การแจ้งเตือน กิจวัตรประจำวัน และการดูแลตัวเองเป็นหลัก ต้องการให้ช่วยเรื่องไหนไหมคะ?',
    setAlarmConfirm: (timeStr, label) => `ตั้งปลุก "${label}" เวลา ${timeStr} เลยไหมคะ?`,
    createReminderConfirm: (title, dueDate, timeStr) => `เพิ่ม "${title}" วันที่ ${dueDate} เวลา ${timeStr} เลยไหมคะ?`,
    completeReminderConfirm: (title) => `ทำเครื่องหมายว่า "${title}" เสร็จแล้วใช่ไหมคะ?`,
  },
};

export function getAssistantStrings(langCode: string): AssistantLocaleStrings {
  const base = langCode.split('-')[0].toLowerCase();
  return ASSISTANT_STRINGS[base] ?? ASSISTANT_STRINGS.en;
}
