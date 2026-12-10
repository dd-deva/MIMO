import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CloudRain,
  Copy,
  Droplets,
  Flame,
  Mic,
  Moon,
  MoreVertical,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Send,
  SkipForward,
  Sparkles,
  Sun,
  Trash2,
  Waves,
  AlarmClock,
} from 'lucide-react';
import { MimiCharacter } from '../components/MimiCharacter';
import { buildWakeFollowupMessage, detectSpokenLanguage, getLocalizedGreeting, getUIStrings } from '../i18n/languages';
import {
  isAndroidVoiceBridgeAvailable,
  startNativeVoiceRecognition,
  stopNativeVoiceRecognition,
  subscribeNativeVoiceEvents,
} from '../services/voiceBridge';
import {
  canSnooze,
  formatLocalYmd,
  formatNextAlarmDateTime,
  formatRepeatDays,
  formatTime12h,
  getNextAlarmOccurrence,
  getSortedUpcomingAlarms,
} from '../services/alarmEngine';
import { useMimo } from '../state/MimoContext';
import type { SleepSoundscape, VoiceStyle } from '../types/mimo';

export const HomeScreen: React.FC = () => {
  const {
    state,
    navigate,
    weather,
    refreshWeather,
    toggleAlarm,
    setEditingAlarmId,
    triggerAlarmRing,
    updateProfile,
    mimiExpression,
    speakAsMimi,
  } = useMimo();

  const [now, setNow] = useState(() => new Date());
  const [editingFocus, setEditingFocus] = useState(false);
  const [focusDraft, setFocusDraft] = useState(state.profile.todayFocus);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(id);
  }, []);

  const t = getUIStrings(state.userPrefs.uiLanguage);
  const greeting = getLocalizedGreeting(state.userPrefs.uiLanguage, state.profile.name, now.getHours());
  const dateStr = now.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const clockParts = formatTime12h(now.getHours(), now.getMinutes());
  const nextAlarmItem = getSortedUpcomingAlarms(state.alarms, now)[0];
  const displayAlarm = nextAlarmItem?.alarm ?? state.alarms[0];
  const nextOccurrence = nextAlarmItem?.nextAt ?? (displayAlarm ? getNextAlarmOccurrence(displayAlarm, now) : null);
  const alarmTimeParts = displayAlarm ? formatTime12h(displayAlarm.hour, displayAlarm.minute) : null;

  const todayReminders = state.reminders.filter((reminder) => reminder.dueDate === formatLocalYmd(now));
  const focusTotal = todayReminders.length;
  const focusCompleted = todayReminders.filter((reminder) => reminder.completed).length;
  const focusRemaining = focusTotal - focusCompleted;
  const focusPct = focusTotal === 0 ? 0 : Math.round((focusCompleted / focusTotal) * 100);
  const todayKey = formatLocalYmd(now);
  const yesterdayKey = formatLocalYmd(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const activeStreakDays =
    state.profile.lastCheckinDate === todayKey || state.profile.lastCheckinDate === yesterdayKey
      ? state.profile.streakDays
      : 0;

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{greeting}</div>
          <div style={{ fontSize: 13, color: 'var(--mimo-muted)', marginTop: 2 }}>{dateStr}</div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="mimo-icon-circle"
            aria-label="Test wake alarm"
            title="Test wake-up alarm experience"
            onClick={() => displayAlarm && triggerAlarmRing(displayAlarm.id)}
          >
            <Bell size={18} color="var(--mimo-primary)" />
          </button>
          <button
            type="button"
            className="mimo-icon-circle"
            aria-label="Sleep mode"
            onClick={() => navigate('sleep_setup')}
            style={{ padding: 0, overflow: 'hidden' }}
          >
            <MimiCharacter expression="idle" size={38} interactiveLook={false} showHalo={false} />
          </button>
        </div>
      </div>

      {/* Speech Bubble + Clock + Mimi */}
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <div
          className="mimo-speech-bubble"
          style={{ padding: '10px 16px', fontSize: 13.5, cursor: 'pointer' }}
          onClick={() => void speakAsMimi('Ready to make today amazing?', 'happy')}
        >
          {t.readyPrompt}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1 }}>
            {clockParts.time}{' '}
            <span style={{ fontSize: 16, color: 'var(--mimo-primary)', fontWeight: 700 }}>{clockParts.period}</span>
          </div>
          <div style={{ fontSize: 13, color: 'var(--mimo-muted)', marginTop: 4 }}>{dateStr}</div>
        </div>
        <MimiCharacter expression={mimiExpression} size={104} />
      </div>

      {/* Next Alarm Card */}
      {displayAlarm && alarmTimeParts ? (
        <div className="mimo-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 700, color: 'var(--mimo-primary)' }}>
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: '50%',
                background: '#fff1b8',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AlarmClock size={14} color="#9a6700" />
            </span>
            {t.nextAlarm} · {displayAlarm.label}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 10 }}>
            <div style={{ fontSize: 30, fontWeight: 800 }}>
              {alarmTimeParts.time} <span style={{ fontSize: 14, fontWeight: 600 }}>{alarmTimeParts.period}</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                type="button"
                className="mimo-icon-circle"
                style={{ width: 34, height: 34, background: '#f2eeff', boxShadow: 'none' }}
                onClick={() => {
                  setEditingAlarmId(displayAlarm.id);
                  navigate('alarm_form');
                }}
                aria-label="Edit next alarm"
              >
                <Pencil size={15} color="var(--mimo-primary)" />
              </button>
              <button
                type="button"
                className={`mimo-toggle ${displayAlarm.enabled ? 'on' : ''}`}
                onClick={() => toggleAlarm(displayAlarm.id)}
                aria-label="Toggle next alarm"
              >
                <span className="mimo-toggle-knob" />
              </button>
            </div>
          </div>

          <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginTop: 8 }}>
            {formatRepeatDays(displayAlarm.repeatDays)} · Mimi's Voice: {displayAlarm.voiceStyle.replace('_', ' ')}
          </div>
          {nextOccurrence && (
            <div style={{ fontSize: 12, color: 'var(--mimo-primary)', fontWeight: 600, marginTop: 4 }}>
              Next: {formatNextAlarmDateTime(nextOccurrence, state.userPrefs.uiLanguage)}
            </div>
          )}
        </div>
      ) : (
        <div className="mimo-card" style={{ textAlign: 'center' }}>
          <div style={{ fontWeight: 700 }}>No alarms set yet</div>
          <button
            type="button"
            className="mimo-btn-primary"
            style={{ marginTop: 10, padding: '11px 18px', fontSize: 14 }}
            onClick={() => {
              setEditingAlarmId(null);
              navigate('alarm_form');
            }}
          >
            + {t.addAlarm}
          </button>
        </div>
      )}

      {/* Weather + Streak */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        <div
          className="mimo-card-sm"
          style={{ background: 'var(--mimo-warm-card)', cursor: 'pointer' }}
          onClick={() => {
            if (weather.status === 'permission_denied') {
              navigate('permissions_settings');
            } else {
              void refreshWeather();
            }
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t.weather}</span>
            <span
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: '#ffd43b',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <CloudRain size={16} color="var(--mimo-text)" />
            </span>
          </div>
          {weather.status === 'ready' ? (
            <>
              <div style={{ fontSize: 12, color: 'var(--mimo-muted)', marginTop: 8 }}>
                {weather.locationLabel ?? 'Location unavailable'}
              </div>
              <div style={{ fontSize: 28, fontWeight: 800, marginTop: 2 }}>{weather.temperatureC}°C</div>
              <div style={{ fontSize: 12, color: 'var(--mimo-muted)', marginTop: 2 }}>{weather.summary}</div>
            </>
          ) : weather.status === 'loading' ? (
            <div style={{ fontSize: 13, color: 'var(--mimo-muted)', marginTop: 14 }}>Loading live weather...</div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--mimo-muted)', marginTop: 10 }}>
              {weather.errorMessage ?? 'Tap to enable weather'}
            </div>
          )}
        </div>

        <button
          type="button"
          className="mimo-card-sm"
          aria-label={`View streak details: ${activeStreakDays} ${activeStreakDays === 1 ? 'day' : 'days'}`}
          onClick={() => navigate('streak_details')}
          style={{
            width: '100%',
            textAlign: 'left',
            border: 'none',
            fontFamily: 'inherit',
            color: 'var(--mimo-text)',
            background: 'var(--mimo-warm-card)',
            cursor: 'pointer',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>{t.streak}</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <Sparkles size={15} color="var(--mimo-primary)" />
              <span
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  background: '#ffd43b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Flame size={15} color="var(--mimo-text)" />
              </span>
            </span>
          </div>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>
            {activeStreakDays} {t.days}
          </div>
          <div className="mimo-progress-bar" style={{ marginTop: 8 }}>
            <div className="mimo-progress-fill" style={{ width: `${Math.min(100, (activeStreakDays / 7) * 100)}%` }} />
          </div>
          <div style={{ fontSize: 12, color: 'var(--mimo-muted)', marginTop: 6 }}>Keep it going!</div>
        </button>
      </div>

      {/* Today's Focus */}
      <div className="mimo-card-sm">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 700, fontSize: 16 }}>{t.todaysFocus}</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--mimo-primary)' }}>
              {focusPct}%
            </span>
            <button
              type="button"
              className="mimo-icon-circle"
              style={{ width: 30, height: 30, background: '#f2eeff', boxShadow: 'none' }}
              onClick={() => {
                if (editingFocus) {
                  updateProfile({ todayFocus: focusDraft.trim() || 'Complete my important tasks' });
                }
                setEditingFocus(!editingFocus);
              }}
              aria-label="Edit today's focus"
            >
              <Pencil size={13} color="var(--mimo-primary)" />
            </button>
          </div>
        </div>

        {editingFocus ? (
          <input
            type="text"
            value={focusDraft}
            onChange={(e) => setFocusDraft(e.target.value)}
            onBlur={() => {
              updateProfile({ todayFocus: focusDraft.trim() || 'Complete my important tasks' });
              setEditingFocus(false);
            }}
            style={{
              marginTop: 8,
              width: '100%',
              padding: '8px 12px',
              borderRadius: 12,
              border: '1px solid #d4c6ff',
              fontFamily: 'inherit',
            }}
          />
        ) : (
          <div style={{ fontSize: 13.5, color: 'var(--mimo-muted)', marginTop: 6 }}>{state.profile.todayFocus}</div>
        )}

        <div className="mimo-progress-bar" style={{ marginTop: 10 }}>
          <div className="mimo-progress-fill" style={{ width: `${focusPct}%` }} />
        </div>
        {focusTotal === 0 ? (
          <div className="mimo-subtitle" style={{ marginTop: 8 }}>
            No reminders scheduled for today.
          </div>
        ) : (
          <div className="mimo-subtitle" style={{ marginTop: 8 }}>
            {focusCompleted} completed · {focusRemaining} remaining ({focusTotal} total)
          </div>
        )}
      </div>

      {/* Talk to Mimi CTA */}
      <div
        className="mimo-card-sm"
        onClick={() => navigate('voice_assistant')}
        style={{ display: 'flex', alignItems: 'center', gap: 14, cursor: 'pointer' }}
      >
        <div
          style={{
            width: 48,
            height: 48,
            borderRadius: '50%',
            background: '#eeeaff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <MimiCharacter expression="idle" size={40} interactiveLook={false} showHalo={false} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 16 }}>{t.talkToMimi}</div>
          <div style={{ fontSize: 13, color: 'var(--mimo-muted)' }}>{t.talkSub}</div>
        </div>
        <ArrowRight size={20} color="var(--mimo-primary)" />
      </div>
    </div>
  );
};

export const StreakDetailsScreen: React.FC = () => {
  const { state, navigate } = useMimo();
  const today = formatLocalYmd(new Date());
  const yesterday = formatLocalYmd(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const lastCheckin = state.profile.lastCheckinDate;
  const activeStreak =
    lastCheckin === today || lastCheckin === yesterday ? state.profile.streakDays : 0;
  const lastCheckinLabel = lastCheckin
    ? new Date(`${lastCheckin}T00:00:00`).toLocaleDateString(undefined, {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : 'No check-ins recorded yet';

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('home')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 24 }}>Your streak</h1>
      </div>
      <div className="mimo-card" style={{ textAlign: 'center', padding: 28 }}>
        <span
          style={{
            width: 64,
            height: 64,
            margin: '0 auto',
            borderRadius: '50%',
            background: '#ffd43b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Flame size={32} color="var(--mimo-text)" />
        </span>
        <div style={{ fontSize: 44, fontWeight: 800, marginTop: 12 }}>{activeStreak}</div>
        <div style={{ fontWeight: 700 }}>consecutive {activeStreak === 1 ? 'day' : 'days'}</div>
        <p className="mimo-subtitle" style={{ marginTop: 8 }}>
          Your streak is based on your saved morning check-ins.
        </p>
      </div>
      <div className="mimo-card-sm">
        <div style={{ fontWeight: 700 }}>Last check-in</div>
        <div className="mimo-subtitle" style={{ marginTop: 6 }}>{lastCheckinLabel}</div>
      </div>
      {lastCheckin !== today && (
        <button type="button" className="mimo-btn-primary" onClick={() => navigate('morning_checkin')}>
          Check in today
        </button>
      )}
    </div>
  );
};

export const AlarmsListScreen: React.FC = () => {
  const {
    state,
    navigate,
    toggleAlarm,
    setEditingAlarmId,
    duplicateAlarm,
    skipAlarmTomorrow,
    deleteAlarm,
    triggerAlarmRing,
  } = useMimo();

  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewEmpty, setPreviewEmpty] = useState(false);

  const t = getUIStrings(state.userPrefs.uiLanguage);
  const deleteTarget = state.alarms.find((a) => a.id === confirmDeleteId);
  const shownAlarms = previewEmpty ? [] : state.alarms;

  return (
    <div className="mimo-scroll" style={{ gap: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h1 className="mimo-title-violet" style={{ fontSize: 28 }}>
            {t.myAlarms}
          </h1>
          <p className="mimo-subtitle">{t.myAlarmsSub}</p>
        </div>
        <MimiCharacter expression="happy" size={48} interactiveLook={false} />
      </div>

      <div style={{ display: 'flex', gap: 10 }}>
        <button
          type="button"
          className="mimo-btn-primary"
          style={{ flex: 1, padding: '13px 16px' }}
          onClick={() => {
            setEditingAlarmId(null);
            navigate('alarm_form');
          }}
        >
          <Plus size={18} /> {t.addAlarm}
        </button>
        <button
          type="button"
          className="mimo-btn-secondary"
          style={{ width: 'auto', padding: '13px 16px', fontSize: 13 }}
          onClick={() => setPreviewEmpty(!previewEmpty)}
        >
          {previewEmpty ? 'Show alarms' : 'Empty view'}
        </button>
      </div>

      {shownAlarms.length === 0 ? (
        <div className="mimo-card" style={{ textAlign: 'center', padding: 28 }}>
          <MimiCharacter expression="sleepy" size={110} />
          <div style={{ fontWeight: 700, marginTop: 10 }}>No alarms scheduled</div>
          <p className="mimo-subtitle" style={{ marginTop: 6 }}>
            Tap Add Alarm to let Mimi wake you up gently.
          </p>
        </div>
      ) : (
        shownAlarms.map((alarm) => {
          const tp = formatTime12h(alarm.hour, alarm.minute);
          const nextOcc = getNextAlarmOccurrence(alarm);
          return (
            <div key={alarm.id} className="mimo-card" style={{ position: 'relative', padding: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div style={{ fontSize: 30, fontWeight: 800 }}>
                    {tp.time} <span style={{ fontSize: 14, fontWeight: 600 }}>{tp.period}</span>
                  </div>
                  <div style={{ fontWeight: 600, fontSize: 15, marginTop: 2 }}>{alarm.label}</div>
                </div>
                <button
                  type="button"
                  className={`mimo-toggle ${alarm.enabled ? 'on' : ''}`}
                  onClick={() => toggleAlarm(alarm.id)}
                  aria-label={`Toggle ${alarm.label}`}
                >
                  <span className="mimo-toggle-knob" />
                </button>
              </div>

              <div style={{ height: 1, background: '#f0ecfb', margin: '12px 0' }} />

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>
                  <div>{formatRepeatDays(alarm.repeatDays)}</div>
                  <div>Mimi's Voice: {alarm.voiceStyle.replace('_', ' ')}</div>
                  {nextOcc && (
                    <div style={{ color: 'var(--mimo-primary)', fontWeight: 600, marginTop: 2 }}>
                      Next: {formatNextAlarmDateTime(nextOcc, state.userPrefs.uiLanguage)}
                    </div>
                  )}
                  {alarm.skipNextDate && (
                    <div style={{ color: 'var(--mimo-primary)', fontWeight: 600 }}>Skipping {alarm.skipNextDate}</div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="mimo-icon-circle"
                    style={{ width: 34, height: 34, background: '#f2eeff', boxShadow: 'none' }}
                    onClick={() => triggerAlarmRing(alarm.id)}
                    title="Ring now (demo)"
                    aria-label="Ring alarm now"
                  >
                    <Play size={14} color="var(--mimo-primary)" />
                  </button>
                  <button
                    type="button"
                    className="mimo-icon-circle"
                    style={{ width: 34, height: 34, background: '#f2eeff', boxShadow: 'none' }}
                    onClick={() => {
                      setEditingAlarmId(alarm.id);
                      navigate('alarm_form');
                    }}
                    aria-label="Edit alarm"
                  >
                    <Pencil size={14} color="var(--mimo-primary)" />
                  </button>
                  <button
                    type="button"
                    className="mimo-icon-circle"
                    style={{
                      width: 34,
                      height: 34,
                      background: menuId === alarm.id ? 'var(--mimo-primary)' : '#f2eeff',
                      color: menuId === alarm.id ? 'var(--mimo-on-primary)' : 'var(--mimo-primary)',
                      boxShadow: 'none',
                    }}
                    onClick={() => setMenuId(menuId === alarm.id ? null : alarm.id)}
                    aria-label="More alarm options"
                  >
                    <MoreVertical size={15} />
                  </button>
                </div>
              </div>

              {menuId === alarm.id && (
                <div
                  className="mimo-card-sm"
                  style={{
                    position: 'absolute',
                    right: 16,
                    bottom: -115,
                    zIndex: 25,
                    width: 190,
                    padding: 6,
                    boxShadow: '0 16px 36px rgba(34,18,92,0.18)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      skipAlarmTomorrow(alarm.id);
                      setMenuId(null);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: 'none',
                      background: 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <SkipForward size={16} color="var(--mimo-primary)" /> Skip tomorrow
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      duplicateAlarm(alarm.id);
                      setMenuId(null);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: 'none',
                      background: 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Copy size={16} color="var(--mimo-primary)" /> Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmDeleteId(alarm.id);
                      setMenuId(null);
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: 'none',
                      background: 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      fontWeight: 600,
                      color: 'var(--mimo-danger)',
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={16} color="var(--mimo-danger)" /> Delete
                  </button>
                </div>
              )}
            </div>
          );
        })
      )}

      {/* Bedtime Reminder Card */}
      <div className="mimo-card-sm" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Moon size={20} color="var(--mimo-primary)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Bedtime Reminder</div>
            <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)' }}>
              {state.userPrefs.bedtimeReminderTime} · Daily
            </div>
          </div>
        </div>
        <button
          type="button"
          className="mimo-btn-secondary"
          style={{ width: 'auto', padding: '9px 14px', fontSize: 13 }}
          onClick={() => navigate('sleep_setup')}
        >
          Open Sleep
        </button>
      </div>

      {/* Delete Confirmation Modal (21.png) */}
      {deleteTarget && (
        <div className="mimo-modal-backdrop">
          <div className="mimo-modal-card">
            <MimiCharacter expression="concerned" size={96} />
            <h2 style={{ margin: '12px 0 6px', fontSize: 22 }}>Delete this alarm?</h2>
            <p className="mimo-subtitle">
              {formatTime12h(deleteTarget.hour, deleteTarget.minute).time}{' '}
              {formatTime12h(deleteTarget.hour, deleteTarget.minute).period} · {deleteTarget.label} will be permanently removed.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 20 }}>
              <button type="button" className="mimo-btn-secondary" onClick={() => setConfirmDeleteId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="mimo-btn-primary"
                style={{ background: '#c91d1d', boxShadow: '0 8px 18px rgba(201,29,29,0.28)' }}
                onClick={() => {
                  deleteAlarm(deleteTarget.id);
                  setConfirmDeleteId(null);
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const AlarmFormScreen: React.FC = () => {
  const { state, editingAlarmId, saveAlarm, navigate } = useMimo();
  const existing = editingAlarmId ? state.alarms.find((a) => a.id === editingAlarmId) : null;

  const initH = existing ? existing.hour : 6;
  const [hour12, setHour12] = useState(initH % 12 === 0 ? 12 : initH % 12);
  const [minute, setMinute] = useState(existing ? existing.minute : 30);
  const [period, setPeriod] = useState<'AM' | 'PM'>(initH >= 12 ? 'PM' : 'AM');
  const [repeatDays, setRepeatDays] = useState<number[]>(existing?.repeatDays ?? [1, 2, 3, 4, 5]);
  const [label, setLabel] = useState(existing?.label ?? 'Morning Routine');
  const [voiceStyle, setVoiceStyle] = useState<VoiceStyle>(existing?.voiceStyle ?? state.voicePrefs.voiceStyle);

  const dayLabels = [
    { d: 1, t: 'M' },
    { d: 2, t: 'T' },
    { d: 3, t: 'W' },
    { d: 4, t: 'T' },
    { d: 5, t: 'F' },
    { d: 6, t: 'S' },
    { d: 7, t: 'S' },
  ];

  const h24Preview = period === 'AM' ? (hour12 === 12 ? 0 : hour12) : hour12 === 12 ? 12 : hour12 + 12;
  const previewNext = getNextAlarmOccurrence({
    id: existing?.id ?? 'preview',
    hour: h24Preview,
    minute,
    label,
    repeatDays,
    enabled: true,
    voiceStyle,
    skipNextDate: existing?.skipNextDate ?? null,
    snoozeCount: 0,
    createdAt: '',
    updatedAt: '',
  });

  const handleSave = () => {
    const h24 = h24Preview;
    saveAlarm(
      {
        hour: h24,
        minute,
        label: label.trim() || 'Morning Routine',
        repeatDays,
        enabled: existing ? existing.enabled : true,
        voiceStyle,
      },
      existing?.id ?? null
    );
    navigate('alarms');
  };

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button type="button" className="mimo-back-btn" onClick={() => navigate('alarms')} aria-label="Back">
          <ArrowLeft size={18} />
        </button>
        <h1 className="mimo-title-violet" style={{ fontSize: 23 }}>
          {existing ? 'Edit Alarm' : 'Set your wake-up time'}
        </h1>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <MimiCharacter expression="idle" size={56} />
        <div className="mimo-speech-bubble" style={{ flex: 1, padding: '10px 14px', fontSize: 14 }}>
          "What time should I wake you?"
        </div>
      </div>

      <div className="mimo-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <input
            type="number"
            min={1}
            max={12}
            value={hour12}
            onChange={(e) => setHour12(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
            style={{
              width: 74,
              height: 62,
              borderRadius: 16,
              border: 'none',
              background: '#f3f0ff',
              textAlign: 'center',
              fontSize: 30,
              fontWeight: 800,
              fontFamily: 'inherit',
            }}
          />
          <span style={{ fontSize: 28, fontWeight: 800 }}>:</span>
          <input
            type="number"
            min={0}
            max={59}
            value={String(minute).padStart(2, '0')}
            onChange={(e) => setMinute(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
            style={{
              width: 74,
              height: 62,
              borderRadius: 16,
              border: 'none',
              background: '#f3f0ff',
              textAlign: 'center',
              fontSize: 30,
              fontWeight: 800,
              fontFamily: 'inherit',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, background: '#f3f0ff', padding: 4, borderRadius: 12 }}>
          {(['AM', 'PM'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              style={{
                border: 'none',
                borderRadius: 8,
                padding: '6px 14px',
                fontWeight: 700,
                cursor: 'pointer',
                background: period === p ? 'var(--mimo-primary)' : 'transparent',
                color: period === p ? '#fff' : 'var(--mimo-muted)',
              }}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="mimo-card-sm">
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Repeat days</div>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 6 }}>
          {dayLabels.map((item) => {
            const on = repeatDays.includes(item.d);
            return (
              <button
                key={item.d}
                type="button"
                onClick={() =>
                  setRepeatDays((prev) =>
                    prev.includes(item.d) ? prev.filter((x) => x !== item.d) : [...prev, item.d].sort()
                  )
                }
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: '50%',
                  border: 'none',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: on ? 'var(--mimo-primary)' : '#eeeaff',
                  color: on ? '#fff' : 'var(--mimo-text)',
                }}
              >
                {item.t}
              </button>
            );
          })}
        </div>
      </div>

      <label style={{ fontSize: 14, fontWeight: 600 }}>
        Alarm label (optional)
        <div className="mimo-card-sm" style={{ marginTop: 6 }}>
          <input
            type="text"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            style={{ border: 'none', outline: 'none', width: '100%', fontFamily: 'inherit', fontSize: 15 }}
          />
        </div>
      </label>

      <div className="mimo-card-sm">
        <div style={{ fontSize: 12.5, color: 'var(--mimo-muted)', marginBottom: 6 }}>Mimi's voice</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {(['gentle', 'cheerful', 'motivational', 'soft_calm'] as const).map((vs) => (
            <button
              key={vs}
              type="button"
              className={`mimo-chip ${voiceStyle === vs ? 'active' : ''}`}
              onClick={() => setVoiceStyle(vs)}
            >
              {vs.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {previewNext && (
        <div style={{ fontSize: 12.5, color: 'var(--mimo-primary)', fontWeight: 600, textAlign: 'center' }}>
          Next ring: {formatNextAlarmDateTime(previewNext, state.userPrefs.uiLanguage)}
        </div>
      )}

      <button type="button" className="mimo-btn-primary" style={{ marginTop: 'auto' }} onClick={handleSave}>
        Save Alarm
      </button>
    </div>
  );
};

const WAKE_NO_RESPONSE_DELAY_MS = 5 * 60 * 1000;
const MAX_WAKE_FOLLOWUPS = 3;

export const AlarmRingingScreen: React.FC = () => {
  const {
    state,
    activeAlarm,
    mimiExpression,
    isSpeaking,
    speechCompletedCount,
    speakAsMimi,
    stopMimiSpeechAndSound,
    setMimiExpression,
    dismissActiveAlarm,
    snoozeActiveAlarm,
  } = useMimo();

  const [snoozeError, setSnoozeError] = useState<string | null>(null);
  const [wakeBubble, setWakeBubble] = useState<string | null>(null);
  const [listeningWake, setListeningWake] = useState(false);
  const [awaitingFiveMinConfirm, setAwaitingFiveMinConfirm] = useState(false);
  const [followUpCount, setFollowUpCount] = useState(0);
  const [wakeText, setWakeText] = useState('');
  const [detectedWakeLang, setDetectedWakeLang] = useState<string | null>(null);

  const awaitingConfirmRef = useRef(false);
  const followUpTimerRef = useRef<number | null>(null);
  const webRecRef = useRef<{ stop: () => void } | null>(null);
  const mountSpeechCountRef = useRef(speechCompletedCount);
  const replyFnRef = useRef<(raw: string) => Promise<void>>(async () => {});

  const alarm = state.alarms.find((a) => a.id === activeAlarm?.alarmId) ?? state.alarms[0];
  const tp = alarm ? formatTime12h(alarm.hour, alarm.minute) : { time: '6:30', period: 'AM' };
  const t = getUIStrings(state.userPrefs.uiLanguage);
  const snoozeAllowed = activeAlarm ? canSnooze(activeAlarm.snoozeCount) && !activeAlarm.isLimitReached : true;

  const stopWakeListening = useCallback(() => {
    webRecRef.current?.stop();
    webRecRef.current = null;
    if (isAndroidVoiceBridgeAvailable()) {
      void stopNativeVoiceRecognition();
    }
    setListeningWake(false);
  }, []);

  const clearFollowUpTimer = useCallback(() => {
    if (followUpTimerRef.current !== null) {
      window.clearTimeout(followUpTimerRef.current);
      followUpTimerRef.current = null;
    }
  }, []);

  const startWakeListening = useCallback(async () => {
    const lang =
      state.userPrefs.spokenLanguage.toLowerCase() === 'auto'
        ? detectedWakeLang ?? 'en-IN'
        : state.userPrefs.spokenLanguage;

    if (isAndroidVoiceBridgeAvailable()) {
      const res = await startNativeVoiceRecognition(lang);
      if (res.started) {
        setListeningWake(true);
      }
      return;
    }

    const SpeechRec =
      (window as unknown as {
        SpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
        };
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
        };
      }).SpeechRecognition ||
      (window as unknown as {
        webkitSpeechRecognition?: new () => {
          lang: string;
          interimResults: boolean;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: () => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
        };
      }).webkitSpeechRecognition;

    if (!SpeechRec) return;

    try {
      const rec = new SpeechRec();
      rec.lang = lang;
      rec.interimResults = false;
      rec.onresult = (e) => {
        const transcript = e.results?.[0]?.[0]?.transcript ?? '';
        setListeningWake(false);
        if (transcript.trim()) {
          void replyFnRef.current(transcript);
        }
      };
      rec.onerror = () => setListeningWake(false);
      rec.onend = () => setListeningWake(false);
      webRecRef.current = rec;
      setListeningWake(true);
      rec.start();
    } catch {
      setListeningWake(false);
    }
  }, [state.userPrefs.spokenLanguage, detectedWakeLang]);

  const handleUserWakeResponse = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text) return;

      clearFollowUpTimer();
      stopWakeListening();

      const isAuto = state.userPrefs.spokenLanguage.toLowerCase() === 'auto';
      const detected = isAuto ? detectSpokenLanguage(text) : null;
      const activeLang =
        detected ??
        detectedWakeLang ??
        (isAuto ? 'en-US' : state.userPrefs.spokenLanguage);
      if (isAuto && detected) {
        setDetectedWakeLang(detected);
      }
      const baseLang = activeLang.split('-')[0].toLowerCase();

      // 1. User says I'm awake -> stop alarm and stop wake-up conversation
      if (
        /\b(i['’]?m awake|i am awake|awake|stop alarm|got up|woke up|stop)\b|எழுந்திட்டேன்|நிறுத்து|जाग गया|उठ गया|बंद करो/i.test(
          text
        )
      ) {
        stopMimiSpeechAndSound();
        dismissActiveAlarm(true);
        return;
      }

      // 2. Confirm 5-minute snooze when Mimi asked about 5 more minutes
      if (
        awaitingConfirmRef.current &&
        /\b(yes|yeah|yep|sure|ok|okay|please|five|5|snooze)\b|ஆமா|சரி|हाँ|हां/i.test(text)
      ) {
        awaitingConfirmRef.current = false;
        setAwaitingFiveMinConfirm(false);
        const res = snoozeActiveAlarm(5);
        if (!res.allowed) {
          setSnoozeError(res.message ?? t.noMoreSnoozes);
        }
        return;
      }

      // 3. User says they are tired -> caring question offering 5-minute snooze
      if (
        /\b(tired|sleepy|exhausted|fatigue|need sleep|more sleep|bad sleep|drowsy)\b|தூக்கம்|சோர்வு|சோர்வா|थकान|नींद|थका/i.test(
          text
        )
      ) {
        awaitingConfirmRef.current = true;
        setAwaitingFiveMinConfirm(true);
        const offer = buildWakeFollowupMessage({
          langCode: activeLang,
          name: state.profile.name,
          kind: 'tired_offer',
        });
        setWakeBubble(offer);
        setMimiExpression('caring', false);
        await speakAsMimi(offer, 'caring', activeLang);
        return;
      }

      // 4. General gentle response while waking up
      awaitingConfirmRef.current = false;
      setAwaitingFiveMinConfirm(false);
      const reply =
        baseLang === 'ta'
          ? `நல்லது ${state.profile.name}! மெதுவா எழுந்திருங்க. தயாரானதும் I'm awake அப்படின்னு சொல்லுங்க.`
          : baseLang === 'hi'
            ? `बहुत अच्छा ${state.profile.name}! आराम से उठें, और तैयार हों तो I'm awake बोलें।`
            : `I hear you, ${state.profile.name}! Take a calm moment, and let me know if you're tired or say I'm awake when you're ready.`;
      setWakeBubble(reply);
      setMimiExpression('happy', false);
      await speakAsMimi(reply, 'happy', activeLang);
    },
    [
      clearFollowUpTimer,
      stopWakeListening,
      state.userPrefs.spokenLanguage,
      state.profile.name,
      detectedWakeLang,
      stopMimiSpeechAndSound,
      dismissActiveAlarm,
      snoozeActiveAlarm,
      t.noMoreSnoozes,
      setMimiExpression,
      speakAsMimi,
    ]
  );
  replyFnRef.current = handleUserWakeResponse;

  // Subscribe to Android native speech results while AlarmRingingScreen is active
  useEffect(() => {
    if (!isAndroidVoiceBridgeAvailable()) return;
    let cleanup: (() => void) | undefined;
    void subscribeNativeVoiceEvents({
      onResult: (transcript) => {
        setListeningWake(false);
        if (transcript.trim()) {
          void replyFnRef.current(transcript);
        }
      },
      onError: () => {
        setListeningWake(false);
      },
    }).then((unsub) => {
      cleanup = unsub;
    });
    return () => {
      cleanup?.();
    };
  }, []);

  // Give the user up to three spaced wake-up prompts if they do not respond.
  useEffect(() => {
    if (isSpeaking) {
      clearFollowUpTimer();
      return;
    }
    if (speechCompletedCount <= mountSpeechCountRef.current) return;
    if (!snoozeAllowed || followUpCount >= MAX_WAKE_FOLLOWUPS) return;

    if (state.notifSettings.microphoneEnabled) {
      void startWakeListening();
    }

    const followUpDelayMs = (nextCount: number) => nextCount * 5 * 60 * 1000;
    followUpTimerRef.current = window.setTimeout(() => {
      const nextAttempt = followUpCount + 1;
      setFollowUpCount(nextAttempt);
      stopWakeListening();

      const activeLang =
        state.userPrefs.spokenLanguage.toLowerCase() === 'auto'
          ? detectedWakeLang ?? 'en-US'
          : state.userPrefs.spokenLanguage;
      const followMsg = buildWakeFollowupMessage({
        langCode: activeLang,
        name: state.profile.name,
        kind: nextAttempt === 1 ? 'no_response_1' : 'no_response_2',
      });
      setWakeBubble(followMsg);
      void speakAsMimi(followMsg, 'caring', activeLang);
    }, followUpDelayMs(followUpCount + 1));

    return () => {
      clearFollowUpTimer();
    };
  }, [
    isSpeaking,
    speechCompletedCount,
    snoozeAllowed,
    followUpCount,
    state.notifSettings.microphoneEnabled,
    state.userPrefs.spokenLanguage,
    state.profile.name,
    detectedWakeLang,
    clearFollowUpTimer,
    startWakeListening,
    stopWakeListening,
    speakAsMimi,
  ]);

  useEffect(() => {
    return () => {
      clearFollowUpTimer();
      stopWakeListening();
    };
  }, [clearFollowUpTimer, stopWakeListening]);

  const handleSnooze = (mins: 5 | 10) => {
    clearFollowUpTimer();
    stopWakeListening();
    const res = snoozeActiveAlarm(mins);
    if (!res.allowed) {
      setSnoozeError(res.message ?? t.noMoreSnoozes);
    }
  };

  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', justifyContent: 'space-between', paddingTop: 32 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 42, fontWeight: 800, letterSpacing: '-0.02em' }}>
          {tp.time} {tp.period}
        </div>
        <div style={{ color: 'var(--mimo-primary)', fontWeight: 600, fontSize: 16 }}>
          {getLocalizedGreeting(state.userPrefs.uiLanguage, state.profile.name)}!
        </div>
        {activeAlarm && activeAlarm.snoozeCount > 0 && (
          <div
            style={{
              marginTop: 6,
              fontSize: 13,
              fontWeight: 700,
              color: snoozeAllowed ? 'var(--mimo-primary)' : '#d96b27',
            }}
          >
            Snooze {activeAlarm.snoozeCount} of 3 {!snoozeAllowed ? '· Snooze limit reached' : ''}
          </div>
        )}
      </div>

      <MimiCharacter expression={snoozeAllowed ? mimiExpression : 'strict'} size={172} />

      <div className="mimo-card" style={{ width: '100%', textAlign: 'center' }}>
        <div style={{ fontSize: 15, lineHeight: 1.5, fontWeight: 500 }}>
          "{wakeBubble ?? activeAlarm?.spokenMessage ?? `${getLocalizedGreeting(state.userPrefs.uiLanguage, state.profile.name)}!`}"
        </div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 10 }}>
          {isSpeaking && (
            <div className="mimo-eq-bars">
              <span />
              <span />
              <span />
              <span />
            </div>
          )}
          <span style={{ fontSize: 13, color: 'var(--mimo-muted)' }}>
            {isSpeaking
              ? 'Mimi is speaking...'
              : listeningWake
                ? 'Listening for your reply...'
                : !snoozeAllowed
                  ? t.noMoreSnoozes
                  : awaitingFiveMinConfirm
                    ? 'Say "Yes" for 5 more minutes or "I\'m awake"'
                    : 'Reply or tap below'}
          </span>
        </div>
        {snoozeAllowed && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!wakeText.trim()) return;
              const v = wakeText;
              setWakeText('');
              void handleUserWakeResponse(v);
            }}
            className="mimo-input-wrap"
            style={{ marginTop: 10, padding: '6px 10px' }}
          >
            <input
              type="text"
              placeholder='Reply (e.g. "I feel tired" or "I&apos;m awake")'
              value={wakeText}
              onChange={(e) => setWakeText(e.target.value)}
            />
            <button
              type="submit"
              aria-label="Send wake reply"
              style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', cursor: 'pointer', padding: 0 }}
            >
              <Send size={16} />
            </button>
          </form>
        )}
      </div>

      {snoozeError && (
        <div style={{ color: 'var(--mimo-danger)', fontWeight: 700, fontSize: 13, textAlign: 'center' }}>{snoozeError}</div>
      )}

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
        <button
          type="button"
          className="mimo-mic-fab"
          style={{ margin: 0 }}
          onClick={() => {
            clearFollowUpTimer();
            if (listeningWake) {
              stopWakeListening();
            } else {
              void startWakeListening();
            }
          }}
          aria-label="Respond with voice"
        >
          <Mic size={24} />
        </button>

        <button
          type="button"
          className="mimo-btn-primary"
          onClick={() => {
            clearFollowUpTimer();
            stopWakeListening();
            dismissActiveAlarm(true);
          }}
        >
          {t.imAwake}
        </button>

        {snoozeAllowed ? (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
            <button type="button" className="mimo-btn-secondary" onClick={() => handleSnooze(5)}>
              {t.snooze5}
            </button>
            <button type="button" className="mimo-btn-secondary" onClick={() => handleSnooze(10)}>
              {t.snooze10}
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="mimo-btn-secondary"
            disabled
            style={{ opacity: 0.55, color: '#d96b27', borderColor: '#d96b27' }}
          >
            {t.noMoreSnoozes}
          </button>
        )}
      </div>
    </div>
  );
};

export const SnoozeActiveScreen: React.FC = () => {
  const { activeAlarm, dismissActiveAlarm, triggerAlarmRing } = useMimo();
  const [remSec, setRemSec] = useState(0);

  useEffect(() => {
    const update = () => {
      if (!activeAlarm?.snoozeEndAt) {
        setRemSec(0);
        return;
      }
      setRemSec(Math.max(0, Math.ceil((activeAlarm.snoozeEndAt - Date.now()) / 1000)));
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [activeAlarm?.snoozeEndAt]);

  const mins = Math.floor(remSec / 60);
  const secs = remSec % 60;
  const count = activeAlarm?.snoozeCount ?? 1;
  const isThird = count >= 3;

  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', justifyContent: 'space-between', paddingTop: 36 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 48, fontWeight: 800, letterSpacing: '-0.02em' }}>
          {mins}:{String(secs).padStart(2, '0')}
        </div>
        <div style={{ fontSize: 15, fontWeight: 700, color: isThird ? '#d96b27' : 'var(--mimo-primary)' }}>
          Snooze {count} of 3 {isThird ? '· Last snooze' : ''}
        </div>
      </div>

      <MimiCharacter expression={isThird ? 'strict' : 'sleepy'} size={180} />

      <div className="mimo-speech-bubble" style={{ width: '100%' }}>
        "{isThird ? 'No more snoozes, time to get up!' : activeAlarm?.spokenMessage}"
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <button type="button" className="mimo-btn-primary" onClick={() => dismissActiveAlarm(true)}>
          I'm awake now
        </button>
        <button type="button" className="mimo-btn-secondary" onClick={() => dismissActiveAlarm(false)}>
          Cancel alarm
        </button>
        {activeAlarm && (
          <button
            type="button"
            onClick={() => triggerAlarmRing(activeAlarm.alarmId, isThird)}
            style={{ border: 'none', background: 'transparent', color: 'var(--mimo-primary)', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            Simulate snooze ring now →
          </button>
        )}
      </div>
    </div>
  );
};

export const MorningCheckinScreen: React.FC = () => {
  const { submitMorningCheckin } = useMimo();
  const [mood, setMood] = useState<'great' | 'okay' | 'not_really'>('great');

  const options: Array<{ id: 'great' | 'okay' | 'not_really'; label: string; expr: 'happy' | 'idle' | 'concerned'; quote: string }> = [
    { id: 'great', label: 'Great', expr: 'happy', quote: '"That\'s wonderful! Let\'s make today count."' },
    { id: 'okay', label: 'Okay', expr: 'idle', quote: '"Steady and calm—let\'s take today gently."' },
    { id: 'not_really', label: 'Not really', expr: 'concerned', quote: '"I\'m right here with you. Take it slow today."' },
  ];

  const active = options.find((o) => o.id === mood)!;

  return (
    <div className="mimo-scroll no-nav" style={{ alignItems: 'center', gap: 16 }}>
      <MimiCharacter expression={active.expr} size={136} />
      <div style={{ textAlign: 'center' }}>
        <h1 className="mimo-title-violet" style={{ fontSize: 27 }}>
          Did you rest well?
        </h1>
        <p className="mimo-subtitle" style={{ marginTop: 4 }}>
          How are you feeling this morning?
        </p>
      </div>

      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
        {options.map((opt) => {
          const sel = mood === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={sel}
              onClick={() => setMood(opt.id)}
              className="mimo-card-sm"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                border: sel ? '2px solid var(--mimo-primary)' : '2px solid transparent',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
                <MimiCharacter expression={opt.expr} size={48} interactiveLook={false} />
                <span style={{ fontWeight: 700, fontSize: 17 }}>{opt.label}</span>
              </div>
              <div
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: '50%',
                  background: sel ? 'var(--mimo-primary)' : 'transparent',
                  border: sel ? 'none' : '2px solid #d5cef0',
                }}
              />
            </button>
          );
        })}
      </div>

      <div className="mimo-speech-bubble" style={{ width: '100%', fontSize: 14 }}>
        {active.quote}
      </div>

      <button type="button" className="mimo-btn-primary" style={{ marginTop: 'auto' }} onClick={() => submitMorningCheckin(mood)}>
        Start my day
      </button>
    </div>
  );
};

export const SleepSetupScreen: React.FC = () => {
  const { state, updateUserPrefs, startSleepSession, navigate } = useMimo();
  const nextAlarm = getSortedUpcomingAlarms(state.alarms)[0]?.alarm ?? state.alarms[0];
  const tp = nextAlarm ? formatTime12h(nextAlarm.hour, nextAlarm.minute) : { time: '6:30', period: 'AM' };

  const soundscapes: Array<{ id: SleepSoundscape; label: string; icon: React.ReactNode }> = [
    { id: 'rain', label: 'Rain', icon: <Droplets size={15} /> },
    { id: 'soft_music', label: 'Soft music', icon: <Music size={15} /> },
    { id: 'ocean', label: 'Ocean', icon: <Waves size={15} /> },
  ];

  return (
    <div className="mimo-scroll no-nav" style={{ gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button
          type="button"
          className="mimo-back-btn"
          style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', boxShadow: 'none' }}
          onClick={() => navigate('home')}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#FFD43B' }}>
          <Sparkles size={16} />
          <Moon size={22} fill="#FFD43B" />
          <Sparkles size={16} />
        </div>
        <div style={{ width: 42 }} />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 10 }}>
        <MimiCharacter expression="sleeping" size={146} darkBackdrop />
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700, color: '#fff' }}>Rest well tonight</h1>
        <p style={{ margin: 0, fontSize: 14, color: 'rgba(255,255,255,0.72)' }}>
          Tomorrow is another beautiful beginning.
        </p>
      </div>

      <div
        style={{
          background: 'rgba(255,255,255,0.08)',
          borderRadius: 22,
          padding: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: '#FFD43B', fontWeight: 600 }}>Tomorrow's alarm</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#fff', marginTop: 2 }}>
            {tp.time} {tp.period}
          </div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.65)' }}>
            {nextAlarm ? formatRepeatDays(nextAlarm.repeatDays) : 'Mon – Fri'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => navigate('alarms')}
          style={{
            border: 'none',
            borderRadius: 999,
            padding: '8px 18px',
            background: 'rgba(255,255,255,0.16)',
            color: '#fff',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Edit
        </button>
      </div>

      <div
        style={{
          background: 'rgba(255,255,255,0.08)',
          borderRadius: 22,
          padding: 18,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          border: '1px solid rgba(255,255,255,0.12)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Moon size={20} color="#FFD43B" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Bedtime reminder</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.68)' }}>{state.userPrefs.bedtimeReminderTime}</div>
          </div>
        </div>
        <button
          type="button"
          className={`mimo-toggle gold ${state.userPrefs.bedtimeReminderEnabled ? 'on' : ''}`}
          onClick={() => updateUserPrefs({ bedtimeReminderEnabled: !state.userPrefs.bedtimeReminderEnabled })}
          aria-label="Toggle bedtime reminder"
        >
          <span className="mimo-toggle-knob" />
        </button>
      </div>

      <div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.75)', marginBottom: 10 }}>Sleep soundscape</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {soundscapes.map((s) => {
            const active = state.userPrefs.sleepSoundscape === s.id;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => updateUserPrefs({ sleepSoundscape: s.id })}
                style={{
                  borderRadius: 999,
                  padding: '12px 10px',
                  border: active ? '1.5px solid #FFD43B' : '1px solid rgba(255,255,255,0.14)',
                  background: active ? 'rgba(255, 212, 59, 0.16)' : 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  fontFamily: 'inherit',
                  fontSize: 13,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                  cursor: 'pointer',
                }}
              >
                {s.icon} {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <button type="button" className="mimo-btn-gold" style={{ marginTop: 'auto' }} onClick={() => startSleepSession()}>
        Good night
      </button>
    </div>
  );
};

export const SleepPlayingScreen: React.FC = () => {
  const { state, sleepTimerRunning, sleepRemainingSec, toggleSleepPlayback, stopSleepSession } = useMimo();
  const nextAlarm = getSortedUpcomingAlarms(state.alarms)[0]?.alarm ?? state.alarms[0];
  const tp = nextAlarm ? formatTime12h(nextAlarm.hour, nextAlarm.minute) : { time: '6:30', period: 'AM' };
  const mins = Math.ceil(sleepRemainingSec / 60);

  return (
    <div className="mimo-scroll no-nav" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <button
          type="button"
          className="mimo-back-btn"
          style={{ background: 'rgba(255,255,255,0.1)', color: '#fff', boxShadow: 'none' }}
          onClick={stopSleepSession}
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#FFD43B' }}>
          <Sparkles size={16} />
          <Moon size={22} fill="#FFD43B" />
          <Sparkles size={16} />
        </div>
        <div style={{ width: 42 }} />
      </div>

      <MimiCharacter expression="sleeping" size={168} darkBackdrop />

      <div
        style={{
          width: '100%',
          background: 'rgba(255,255,255,0.09)',
          borderRadius: 26,
          padding: 22,
          border: '1px solid rgba(255,255,255,0.12)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 18,
        }}
      >
        <div style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: '50%',
                background: 'rgba(255, 212, 59, 0.16)',
                border: '1px solid rgba(255, 212, 59, 0.45)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sun size={18} color="#FFD43B" />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 18, textTransform: 'capitalize' }}>
                {state.userPrefs.sleepSoundscape.replace('_', ' ')}
              </div>
              <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.68)' }}>
                {sleepTimerRunning ? 'Playing gently' : 'Paused'}
              </div>
            </div>
          </div>

          <span
            style={{
              background: 'rgba(105, 69, 245, 0.45)',
              color: '#FFD43B',
              padding: '6px 12px',
              borderRadius: 999,
              fontSize: 12.5,
              fontWeight: 700,
            }}
          >
            {mins} min
          </span>
        </div>

        <div className="mimo-eq-bars gold" style={{ opacity: sleepTimerRunning ? 1 : 0.3 }}>
          <span />
          <span />
          <span />
          <span />
        </div>

        <button
          type="button"
          onClick={toggleSleepPlayback}
          aria-label={sleepTimerRunning ? 'Pause soundscape' : 'Play soundscape'}
          style={{
            width: 60,
            height: 60,
            borderRadius: '50%',
            border: 'none',
            background: '#FFD43B',
            color: '#1c1538',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            boxShadow: '0 10px 26px rgba(255, 212, 59, 0.32)',
          }}
        >
          {sleepTimerRunning ? <Pause size={24} /> : <Play size={24} />}
        </button>
      </div>

      <button
        type="button"
        onClick={stopSleepSession}
        style={{
          width: '100%',
          borderRadius: 999,
          padding: '14px 20px',
          background: 'rgba(255,255,255,0.06)',
          border: '1px solid rgba(255,255,255,0.16)',
          color: '#fff',
          fontFamily: 'inherit',
          fontSize: 15,
          fontWeight: 600,
          cursor: 'pointer',
        }}
      >
        ⏰ Wake me at {tp.time} {tp.period}
      </button>
    </div>
  );
};
