import React, { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowLeft,
  Bell,
  Check,
  ChevronRight,
  Clock,
  Globe,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Mic,
  Monitor,
  Moon,
  Play,
  Search,
  Shield,
  Sun,
  Volume2,
  AudioLines,
} from 'lucide-react';
import { MimiCharacter } from '../components/MimiCharacter';
import { useSupportedVoiceLanguages } from '../hooks/useSupportedVoiceLanguages';
import { useVoiceAvailability } from '../hooks/useVoiceAvailability';
import { buildPersonalizedWakeMessage, getLanguageForLocale, getUIStrings } from '../i18n/languages';
import { isNativeAndroid, openNativeTtsSettings } from '../services/alarmEngine';
import { useMimo } from '../state/MimoContext';
import type { EnergyLevel, PersonalityType, ThemePreference, VoiceTone } from '../types/mimo';

export const ProfileScreen: React.FC = () => {
  const { state, navigate, updateUserPrefs, updateNotifSettings, logout, updateAccountPassword, theme, setTheme } =
    useMimo();
  const t = getUIStrings(state.userPrefs.uiLanguage);
  const [showPwModal, setShowPwModal] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwBusy, setPwBusy] = useState(false);

  const spokenLanguage = getLanguageForLocale(state.userPrefs.spokenLanguage);

  const missingPerm =
    !state.notifSettings.notificationsEnabled || !state.notifSettings.alarmAccessEnabled;

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      <h1 className="mimo-title-violet" style={{ fontSize: 27 }}>
        {t.myProfile}
      </h1>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 6 }}>
        <MimiCharacter expression="happy" size={102} />
        <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>{state.profile.name}</div>
        <div style={{ fontSize: 13, color: 'var(--mimo-muted)', textTransform: 'capitalize' }}>
          Morning Companion · {state.voicePrefs.personality} Mimi
        </div>
      </div>

      {/* ACCOUNT */}
      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        ACCOUNT
      </div>
      <div className="mimo-card-sm" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 16px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Mail size={18} color="var(--mimo-primary)" />
            <span style={{ fontWeight: 600 }}>Email</span>
          </div>
          <span style={{ fontSize: 13.5, color: 'var(--mimo-muted)' }}>{state.profile.email}</span>
        </div>
        <div style={{ height: 1, background: '#f2eefa' }} />
        <button
          type="button"
          onClick={() => {
            setPwMsg(null);
            setNewPassword('');
            setShowPwModal(true);
          }}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Lock size={18} color="var(--mimo-primary)" /> Change password
          </span>
          <ChevronRight size={17} color="var(--mimo-muted)" />
        </button>
      </div>

      {/* MIMI */}
      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        MIMI
      </div>
      <div className="mimo-card-sm" style={{ padding: 0, overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => navigate('language_settings')}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Globe size={18} color="var(--mimo-primary)" /> Languages
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13.5, color: 'var(--mimo-muted)' }}>
            Mimi voice: {spokenLanguage.name} <ChevronRight size={17} />
          </span>
        </button>
        <div style={{ height: 1, background: '#f2eefa' }} />
        <button
          type="button"
          onClick={() => navigate('voice_settings')}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AudioLines size={18} color="var(--mimo-primary)" /> Voice & Personality
          </span>
          <ChevronRight size={17} color="var(--mimo-muted)" />
        </button>
      </div>

      {/* ALARM */}
      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        ALARM
      </div>
      <div className="mimo-card-sm" style={{ padding: 0, overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() =>
            updateUserPrefs({
              defaultSnoozeMinutes: state.userPrefs.defaultSnoozeMinutes === 5 ? 10 : 5,
            })
          }
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Clock size={18} color="var(--mimo-primary)" /> Default snooze
          </span>
          <span style={{ fontSize: 13.5, color: 'var(--mimo-muted)' }}>
            {state.userPrefs.defaultSnoozeMinutes} min ↻
          </span>
        </button>
        <div style={{ height: 1, background: '#f2eefa' }} />
        <button
          type="button"
          onClick={() => navigate('permissions_settings')}
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontSize: 15,
            fontWeight: 600,
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Shield size={18} color="var(--mimo-primary)" /> Permissions
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {missingPerm && <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef4444' }} />}
            <ChevronRight size={17} color="var(--mimo-muted)" />
          </span>
        </button>
      </div>

      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        APPEARANCE
      </div>
      <div className="mimo-card-sm">
        <div style={{ fontWeight: 600, marginBottom: 10 }}>Theme</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {([
            ['system', 'System Default', <Monitor size={15} />],
            ['light', 'Light', <Sun size={15} />],
            ['dark', 'Dark', <Moon size={15} />],
          ] as Array<[ThemePreference, string, React.ReactNode]>).map(([value, label, icon]) => (
            <button
              key={value}
              type="button"
              className={`mimo-chip ${theme === value ? 'active' : ''}`}
              aria-pressed={theme === value}
              onClick={() => setTheme(value)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
            >
              {icon}
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SOUND */}
      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        SOUND
      </div>
      <div className="mimo-card-sm" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 12, fontWeight: 600 }}>
            <Bell size={18} color="var(--mimo-primary)" /> Notifications & Sound
          </span>
          <button
            type="button"
            className={`mimo-toggle ${state.notifSettings.soundEnabled ? 'on' : ''}`}
            onClick={() => updateNotifSettings({ soundEnabled: !state.notifSettings.soundEnabled })}
            aria-label="Toggle sound"
          >
            <span className="mimo-toggle-knob" />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Volume2 size={18} color="var(--mimo-primary)" />
          <span style={{ fontWeight: 600, flex: 1 }}>Volume</span>
          <input
            type="range"
            min={0}
            max={100}
            value={state.notifSettings.volume}
            onChange={(e) => updateNotifSettings({ volume: Number(e.target.value) })}
            style={{ width: 120 }}
            aria-label="Mimi volume"
          />
          <span style={{ fontSize: 13, color: 'var(--mimo-muted)', width: 36, textAlign: 'right' }}>
            {state.notifSettings.volume}%
          </span>
        </div>
      </div>

      <button type="button" className="mimo-btn-secondary" onClick={() => void logout()}>
        <LogOut size={17} /> {t.logout}
      </button>

      {showPwModal && (
        <div className="mimo-modal-backdrop">
          <div className="mimo-modal-card">
            <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Change password</h2>
            <p className="mimo-subtitle">Enter a new password (at least 6 characters).</p>
            <div className="mimo-input-wrap" style={{ marginTop: 14 }}>
              <Lock size={16} color="var(--mimo-muted)" />
              <input
                type="password"
                placeholder="New password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            {pwMsg && <div style={{ marginTop: 10, fontSize: 13, color: 'var(--mimo-primary)', fontWeight: 600 }}>{pwMsg}</div>}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 18 }}>
              <button type="button" className="mimo-btn-secondary" onClick={() => setShowPwModal(false)}>
                Close
              </button>
              <button
                type="button"
                className="mimo-btn-primary"
                disabled={pwBusy}
                onClick={async () => {
                  setPwBusy(true);
                  const res = await updateAccountPassword(newPassword);
                  setPwBusy(false);
                  if (res.error) setPwMsg(res.error);
                  else {
                    setPwMsg('Password updated.');
                    setNewPassword('');
                  }
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const VoiceSettingsScreen: React.FC = () => {
  const { state, updateVoicePrefs, speakAsMimi, mimiExpression, navigate } = useMimo();
  const avail = useVoiceAvailability(state.userPrefs.spokenLanguage);

  const personalities: PersonalityType[] = ['friendly', 'motivational', 'strict', 'calm', 'caring'];
  const tones: VoiceTone[] = ['soft', 'natural', 'energetic', 'firm'];
  const energies: EnergyLevel[] = ['low', 'medium', 'high'];

  const handlePreview = () => {
    const sample = buildPersonalizedWakeMessage({
      langCode: state.userPrefs.spokenLanguage,
      name: state.profile.name,
      personality: state.voicePrefs.personality,
    });
    void speakAsMimi(sample, state.voicePrefs.personality === 'strict' ? 'strict' : 'happy');
  };

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('profile')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 22 }}>
          Voice & Personality
        </h1>
      </div>

      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <MimiCharacter expression={mimiExpression} size={116} />
      </div>

      <div className="mimo-card-sm">
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Personality</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {personalities.map((p) => (
            <button
              key={p}
              type="button"
              className={`mimo-chip ${state.voicePrefs.personality === p ? 'active' : ''}`}
              style={{ textTransform: 'capitalize' }}
              onClick={() => updateVoicePrefs({ personality: p })}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="mimo-card-sm">
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Voice Tone</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {tones.map((t) => (
            <button
              key={t}
              type="button"
              className={`mimo-chip ${state.voicePrefs.voiceTone === t ? 'active' : ''}`}
              style={{ textTransform: 'capitalize' }}
              onClick={() => updateVoicePrefs({ voiceTone: t })}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div className="mimo-card-sm">
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>Energy</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {energies.map((e) => (
            <button
              key={e}
              type="button"
              className={`mimo-chip ${state.voicePrefs.energy === e ? 'active' : ''}`}
              style={{ textTransform: 'capitalize' }}
              onClick={() => updateVoicePrefs({ energy: e })}
            >
              {e}
            </button>
          ))}
        </div>
      </div>

      <div className="mimo-card-sm">
        <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 8 }}>
          Available Device Voices ({state.userPrefs.spokenLanguage})
        </div>
        <div className="mimo-input-wrap">
          <select
            value={state.voicePrefs.voiceName}
            onChange={(e) => updateVoicePrefs({ voiceName: e.target.value })}
          >
            <option value="auto">Auto (Best natural voice)</option>
            {avail.voices.map((v) => (
              <option key={v.name} value={v.name}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>
        {avail.warningMessage && (
          <div style={{ marginTop: 8, fontSize: 12, color: '#b45309', lineHeight: 1.4 }}>{avail.warningMessage}</div>
        )}
      </div>

      <button type="button" className="mimo-btn-primary" onClick={handlePreview}>
        <Play size={17} /> Preview Mimi's Voice
      </button>
    </div>
  );
};

export const LanguageSettingsScreen: React.FC = () => {
  const { state, updateUserPrefs, navigate } = useMimo();
  const [query, setQuery] = useState('');
  const supported = useSupportedVoiceLanguages(state.userPrefs.spokenLanguage);
  const uniqueLanguages = useMemo(() => {
    const groups = new Map<string, typeof supported.languages>();
    supported.languages.forEach((language) => {
      const group = groups.get(language.code) ?? [];
      group.push(language);
      groups.set(language.code, group);
    });

    return [...groups.values()]
      .flatMap((locales) => {
        const selectedLocale = locales.find(
          (language) => language.bcp47.toLowerCase() === state.userPrefs.spokenLanguage.toLowerCase()
        );
        const defaultLocale = locales.find(
          (language) => language.bcp47.toLowerCase() === getLanguageForLocale(language.code).bcp47.toLowerCase()
        );
        const language = selectedLocale ?? defaultLocale ?? locales[0];
        return language ? [{ language, locales }] : [];
      })
      .sort((a, b) => a.language.name.localeCompare(b.language.name, 'en'));
  }, [supported.languages, state.userPrefs.spokenLanguage]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return uniqueLanguages;
    return uniqueLanguages.filter(
      ({ language, locales }) =>
        language.name.toLowerCase().includes(q) ||
        locales.some(
          (locale) =>
            locale.nativeName.toLowerCase().includes(q) || locale.bcp47.toLowerCase().includes(q)
        )
    );
  }, [query, uniqueLanguages]);
  const filteredUnavailable = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = supported.unavailableLanguages ?? [];
    if (!q) return list;
    return list.filter(
      (entry) =>
        entry.language.name.toLowerCase().includes(q) ||
        entry.language.nativeName.toLowerCase().includes(q) ||
        entry.language.bcp47.toLowerCase().includes(q)
    );
  }, [query, supported.unavailableLanguages]);
  const showAutoOption = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return 'auto detect spoken language'.includes(q);
  }, [query]);
  const isAutoSelected = state.userPrefs.spokenLanguage.toLowerCase() === 'auto';

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('profile')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 22 }}>
          Choose Your Language
        </h1>
      </div>

      <div className="mimo-card-sm" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontWeight: 700, fontSize: 14 }}>MIMO Voice Language</div>
        <div style={{ fontSize: 13, color: 'var(--mimo-muted)' }}>
          Choose the language you want MIMO to speak to you
        </div>
        <div className="mimo-input-wrap">
          <Search size={16} color="#686182" />
          <input
            type="text"
            placeholder="Search spoken language"
            aria-label="Search spoken language"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div style={{ maxHeight: 280, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {showAutoOption && (
            <button
              type="button"
              aria-pressed={isAutoSelected}
              onClick={() => updateUserPrefs({ spokenLanguage: 'auto' })}
              style={{
                border: isAutoSelected ? '1.5px solid var(--mimo-primary)' : '1.5px solid transparent',
                background: isAutoSelected ? '#f2eeff' : 'transparent',
                borderRadius: 12,
                padding: '10px 12px',
                textAlign: 'left',
                fontFamily: 'inherit',
                fontWeight: isAutoSelected ? 700 : 500,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <span style={{ flex: 1 }}>Auto-detect spoken language</span>
              {isAutoSelected && (
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    color: 'var(--mimo-primary)',
                    fontSize: 12,
                  }}
                >
                  <Check size={14} aria-hidden="true" /> Selected
                </span>
              )}
            </button>
          )}
          {filtered.map(({ language }) => {
            const active =
              language.code.toLowerCase() === state.userPrefs.spokenLanguage.split('-')[0].toLowerCase();
            return (
              <button
                key={language.code}
                type="button"
                aria-pressed={active}
                onClick={() => updateUserPrefs({ spokenLanguage: language.bcp47 })}
                style={{
                  border: active ? '1.5px solid var(--mimo-primary)' : '1.5px solid transparent',
                  background: active ? '#f2eeff' : 'transparent',
                  borderRadius: 12,
                  padding: '10px 12px',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  fontWeight: active ? 700 : 500,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                }}
              >
                <span style={{ flex: 1 }}>
                  {language.name}
                </span>
                {active && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      color: 'var(--mimo-primary)',
                      fontSize: 12,
                    }}
                  >
                    <Check size={14} aria-hidden="true" /> Selected
                  </span>
                )}
              </button>
            );
          })}
          {filteredUnavailable.length > 0 && (
            <div role="list" style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', padding: '4px 6px' }}>
                Unavailable on this device (TTS / speech pack needed)
              </div>
              {filteredUnavailable.map(({ language, reason }) => (
                <div
                  key={`unavail-${language.bcp47}`}
                  role="listitem"
                  style={{
                    borderRadius: 12,
                    padding: '9px 12px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                    opacity: 0.68,
                    fontSize: 13.5,
                  }}
                >
                  <span>
                    {language.name}
                  </span>
                  <span style={{ fontSize: 11, color: '#b45309', textAlign: 'right' }}>{reason}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {isNativeAndroid() && filteredUnavailable.some((u) => u.missingTtsData) && (
          <button
            type="button"
            className="mimo-btn-secondary"
            onClick={() => void openNativeTtsSettings()}
          >
            Install Android Voice Data
          </button>
        )}
        {supported.warningMessage && (
          <div role="status" style={{ fontSize: 12, color: '#b45309', background: '#fffbeb', padding: 10, borderRadius: 12 }}>
            {supported.warningMessage}
          </div>
        )}
      </div>
    </div>
  );
};

type PillTone = 'on' | 'warn' | 'bad' | 'idle';

function PermSwitch({
  on,
  label,
  describedBy,
  onToggle,
}: {
  on: boolean;
  label: string;
  describedBy: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      aria-describedby={describedBy}
      className={`mimo-toggle ${on ? 'on' : ''}`}
      onClick={onToggle}
    >
      <span className="mimo-toggle-knob" />
    </button>
  );
}

export const PermissionsSettingsScreen: React.FC = () => {
  const { state, updateNotifSettings, refreshWeather, navigate, weather } = useMimo();
  const [browserNotif, setBrowserNotif] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  );
  const [notice, setNotice] = useState<string | null>(null);
  const [micBlocked, setMicBlocked] = useState(false);

  const speechAvailable = useMemo(() => {
    const w = window as unknown as {
      SpeechRecognition?: unknown;
      webkitSpeechRecognition?: unknown;
    };
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  const settings = state.notifSettings;
  const allowedCount = [
    settings.notificationsEnabled,
    settings.alarmAccessEnabled,
    settings.locationEnabled,
    settings.microphoneEnabled,
  ].filter(Boolean).length;
  const wakeReady = settings.notificationsEnabled && settings.alarmAccessEnabled;

  const notifTone: PillTone =
    browserNotif === 'denied' ? 'bad' : settings.notificationsEnabled ? (browserNotif === 'granted' ? 'on' : 'warn') : 'idle';
  const notifLabel =
    browserNotif === 'denied' ? 'Blocked' : settings.notificationsEnabled ? (browserNotif === 'granted' ? 'Allowed' : 'Needs confirm') : 'Off';
  const notifDetail =
    browserNotif === 'denied'
      ? 'Allow MIMO in this browser’s site settings.'
      : settings.notificationsEnabled
        ? browserNotif === 'granted'
          ? 'Reminders and alarms can alert you.'
          : browserNotif === 'unsupported'
            ? 'This browser cannot show system alerts.'
            : 'Turn on browser alerts so reminders can reach you.'
        : 'Due reminders stay inside the app.';

  let locationTone: PillTone = 'idle';
  let locationLabel = 'Off';
  let locationDetail = 'Weather stays hidden on Home.';
  if (settings.locationEnabled) {
    if (weather.status === 'loading' || weather.status === 'idle') {
      locationTone = 'warn';
      locationLabel = 'Checking';
      locationDetail = 'Looking up the weather near you.';
    } else if (weather.status === 'ready') {
      locationTone = 'on';
      locationLabel = 'Allowed';
      locationDetail = `${weather.temperatureC}°C · ${weather.summary ?? 'Local weather'}`;
    } else if (weather.status === 'permission_denied') {
      locationTone = 'bad';
      locationLabel = 'Blocked';
      locationDetail = 'Location access was denied for this site.';
    } else {
      locationTone = 'warn';
      locationLabel = 'Unavailable';
      locationDetail = weather.errorMessage ?? 'Weather could not be refreshed.';
    }
  }

  const micTone: PillTone = micBlocked ? 'bad' : settings.microphoneEnabled ? (speechAvailable ? 'on' : 'warn') : 'idle';
  const micLabel = micBlocked ? 'Blocked' : settings.microphoneEnabled ? (speechAvailable ? 'Allowed' : 'Limited') : 'Off';
  const micDetail = micBlocked
    ? 'Allow the microphone in this browser’s site settings.'
    : settings.microphoneEnabled
      ? speechAvailable
        ? 'Voice input is ready in the AI Assistant.'
        : 'You can still type commands. This browser has no speech recognition.'
      : 'Voice input is disabled. Text commands remain available.';

  const requestBrowserNotifications = async () => {
    if (browserNotif === 'denied') {
      setNotice('Notifications are blocked in this browser. Allow them in the site settings, then return here.');
      return;
    }
    if (browserNotif === 'unsupported' || typeof Notification === 'undefined') {
      updateNotifSettings({ notificationsEnabled: true });
      setNotice('This browser cannot show system notifications. Alarms still play while MIMO is open.');
      return;
    }
    const res = await Notification.requestPermission();
    setBrowserNotif(res);
    updateNotifSettings({ notificationsEnabled: res === 'granted' });
    setNotice(
      res === 'granted' ? null : 'Notifications were not allowed. MIMO can still ring while this tab is open.'
    );
  };

  const toggleNotifications = async () => {
    if (settings.notificationsEnabled) {
      updateNotifSettings({ notificationsEnabled: false });
      setNotice(null);
      return;
    }
    await requestBrowserNotifications();
  };

  const toggleLocation = () => {
    const next = !settings.locationEnabled;
    updateNotifSettings({ locationEnabled: next });
    setNotice(null);
    void refreshWeather(next);
  };

  const toggleMicrophone = async () => {
    if (settings.microphoneEnabled) {
      updateNotifSettings({ microphoneEnabled: false });
      setMicBlocked(false);
      setNotice(null);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      updateNotifSettings({ microphoneEnabled: true });
      setNotice('This browser cannot open the microphone. Typed commands still work.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setMicBlocked(false);
      updateNotifSettings({ microphoneEnabled: true });
      setNotice(null);
    } catch {
      setMicBlocked(true);
      updateNotifSettings({ microphoneEnabled: false });
      setNotice('Microphone access was blocked. Allow it in the browser site settings to use the AI Assistant microphone.');
    }
  };

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('profile')} aria-label="Back to profile">
          <ArrowLeft size={18} />
        </button>
        <div style={{ minWidth: 0 }}>
          <h1 className="mimo-title-violet" style={{ fontSize: 22 }}>
            Permissions
          </h1>
          <p className="mimo-subtitle">What Mimi is allowed to use</p>
        </div>
      </div>

      <section className="mimo-card" style={{ display: 'flex', alignItems: 'center', gap: 14 }} aria-labelledby="perm-readiness">
        <MimiCharacter expression={wakeReady ? 'happy' : 'concerned'} size={78} interactiveLook={false} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div id="perm-readiness" style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.25 }}>
            {wakeReady ? 'Wake-ups are ready' : 'Wake-ups may be missed'}
          </div>
          <p className="mimo-subtitle" style={{ marginTop: 4 }}>
            {wakeReady
              ? 'Notifications and alarm access are on.'
              : 'Turn on notifications and alarm access so Mimi can reach you.'}
          </p>
          <div
            className="mimo-progress-bar"
            style={{ marginTop: 10 }}
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={allowedCount}
            aria-label="Permissions allowed"
          >
            <div className="mimo-progress-fill" style={{ width: `${(allowedCount / 4) * 100}%` }} />
          </div>
          <div style={{ marginTop: 6, fontSize: 12, fontWeight: 700, color: 'var(--mimo-muted)' }}>
            {allowedCount} of 4 allowed
          </div>
        </div>
      </section>

      {notice && (
        <p className="mimo-perm-note" role="status">
          {notice}
        </p>
      )}

      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        ACCESS
      </div>

      <section className="mimo-card-sm" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="mimo-icon-circle" style={{ background: '#eeeaff', boxShadow: 'none', width: 40, height: 40 }} aria-hidden>
          <Bell size={18} color="var(--mimo-primary)" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700 }}>Notifications</div>
              <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginTop: 2 }}>Due reminders and alarm alerts</div>
            </div>
            <PermSwitch
              on={settings.notificationsEnabled}
              label="Notifications"
              describedBy="perm-notif-status"
              onToggle={() => void toggleNotifications()}
            />
          </div>
          <div id="perm-notif-status" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <span className={`mimo-perm-pill ${notifTone}`}>{notifLabel}</span>
            <span style={{ fontSize: 12.5, color: 'var(--mimo-muted)', lineHeight: 1.4 }}>{notifDetail}</span>
          </div>
          {settings.notificationsEnabled && browserNotif === 'default' && (
            <button type="button" className="mimo-chip" style={{ marginTop: 10 }} onClick={() => void requestBrowserNotifications()}>
              Allow in browser
            </button>
          )}
        </div>
      </section>

      <section className="mimo-card-sm" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="mimo-icon-circle" style={{ background: '#eeeaff', boxShadow: 'none', width: 40, height: 40 }} aria-hidden>
          <AlarmClock size={18} color="var(--mimo-primary)" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700 }}>Alarm access</div>
              <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginTop: 2 }}>Schedule wake-ups that ring on time</div>
            </div>
            <PermSwitch
              on={settings.alarmAccessEnabled}
              label="Alarm access"
              describedBy="perm-alarm-status"
              onToggle={() => {
                updateNotifSettings({ alarmAccessEnabled: !settings.alarmAccessEnabled });
                setNotice(null);
              }}
            />
          </div>
          <div id="perm-alarm-status" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <span className={`mimo-perm-pill ${settings.alarmAccessEnabled ? 'on' : 'idle'}`}>
              {settings.alarmAccessEnabled ? 'Allowed' : 'Off'}
            </span>
            <span style={{ fontSize: 12.5, color: 'var(--mimo-muted)', lineHeight: 1.4 }}>
              {settings.alarmAccessEnabled ? 'Mimi can schedule your alarms.' : 'Alarms stay saved, but will not ring.'}
            </span>
          </div>
        </div>
      </section>

      <section className="mimo-card-sm" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="mimo-icon-circle" style={{ background: '#eeeaff', boxShadow: 'none', width: 40, height: 40 }} aria-hidden>
          <MapPin size={18} color="var(--mimo-primary)" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700 }}>Location</div>
              <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginTop: 2 }}>Only used for local weather</div>
            </div>
            <PermSwitch
              on={settings.locationEnabled}
              label="Location for weather"
              describedBy="perm-location-status"
              onToggle={toggleLocation}
            />
          </div>
          <div id="perm-location-status" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <span className={`mimo-perm-pill ${locationTone}`}>{locationLabel}</span>
            <span style={{ fontSize: 12.5, color: 'var(--mimo-muted)', lineHeight: 1.4 }}>{locationDetail}</span>
          </div>
          {settings.locationEnabled && (weather.status === 'error' || weather.status === 'unavailable') && (
            <button type="button" className="mimo-chip" style={{ marginTop: 10 }} onClick={() => void refreshWeather(true)}>
              Try again
            </button>
          )}
        </div>
      </section>

      <section className="mimo-card-sm" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="mimo-icon-circle" style={{ background: '#eeeaff', boxShadow: 'none', width: 40, height: 40 }} aria-hidden>
          <Mic size={18} color="var(--mimo-primary)" />
        </span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontWeight: 700 }}>Microphone</div>
              <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginTop: 2 }}>Speak with Mimi from the navigation microphone</div>
            </div>
            <PermSwitch
              on={settings.microphoneEnabled}
              label="Microphone"
              describedBy="perm-mic-status"
              onToggle={() => void toggleMicrophone()}
            />
          </div>
          <div id="perm-mic-status" style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <span className={`mimo-perm-pill ${micTone}`}>{micLabel}</span>
            <span style={{ fontSize: 12.5, color: 'var(--mimo-muted)', lineHeight: 1.4 }}>{micDetail}</span>
          </div>
        </div>
      </section>

      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--mimo-muted)', letterSpacing: '0.06em' }}>
        RELIABILITY
      </div>
      <section className="mimo-card-sm" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <span className="mimo-icon-circle" style={{ background: '#fff6dc', boxShadow: 'none', width: 40, height: 40 }} aria-hidden>
          <Shield size={18} color="#9a6700" />
        </span>
        <div>
          <div style={{ fontWeight: 700 }}>While the app is open</div>
          <p className="mimo-subtitle" style={{ marginTop: 4 }}>
            In a browser, alarms and Mimi’s voice play in this tab. On your phone, alarms can still ring after you leave MIMO, including after a restart.
          </p>
        </div>
      </section>
    </div>
  );
};
