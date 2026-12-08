import React from 'react';
import { AlarmClock, CheckCircle2, Home, Mic, User } from 'lucide-react';
import type { ScreenRoute } from '../types/mimo';

interface BottomNavProps {
  current: ScreenRoute;
  onNavigate: (route: ScreenRoute) => void;
  onVoicePress: () => void;
  listening?: boolean;
  speaking?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  current,
  onNavigate,
  onVoicePress,
  listening = false,
  speaking = false,
}) => {
  const isAlarms = current === 'alarms' || current === 'alarm_form';
  const isHome = current === 'home';
  const isVoice = current === 'voice_assistant';
  const isReminders = current === 'reminders' || current === 'reminder_form';
  const isProfile =
    current === 'profile' ||
    current === 'voice_settings' ||
    current === 'language_settings' ||
    current === 'permissions_settings';

  return (
    <div className="mimo-bottom-nav-wrap">
      <nav className="mimo-bottom-nav" aria-label="Primary navigation">
        <button
          type="button"
          className={`mimo-nav-btn ${isHome ? 'active' : ''}`}
          onClick={() => onNavigate('home')}
          aria-label="Home"
        >
          <Home size={22} strokeWidth={isHome ? 2.4 : 2} />
          {isHome && <span className="mimo-nav-dot" />}
        </button>

        <button
          type="button"
          className={`mimo-nav-btn ${isAlarms ? 'active' : ''}`}
          onClick={() => onNavigate('alarms')}
          aria-label="Alarm"
        >
          <AlarmClock size={22} strokeWidth={isAlarms ? 2.4 : 2} />
          {isAlarms && <span className="mimo-nav-dot" />}
        </button>

        <button
          type="button"
          className={`mimo-mic-fab ${isVoice ? 'active' : ''} ${listening ? 'listening' : ''} ${speaking ? 'speaking' : ''}`}
          onClick={onVoicePress}
          aria-label={listening ? 'Stop listening' : 'Mimi Voice Assistant'}
          aria-pressed={listening}
          aria-current={isVoice ? 'page' : undefined}
        >
          <Mic size={24} strokeWidth={2.3} />
        </button>

        <button
          type="button"
          className={`mimo-nav-btn ${isReminders ? 'active' : ''}`}
          onClick={() => onNavigate('reminders')}
          aria-label="Reminders"
        >
          <CheckCircle2 size={22} strokeWidth={isReminders ? 2.4 : 2} />
          {isReminders && <span className="mimo-nav-dot" />}
        </button>

        <button
          type="button"
          className={`mimo-nav-btn ${isProfile ? 'active' : ''}`}
          onClick={() => onNavigate('profile')}
          aria-label="Profile"
        >
          <User size={22} strokeWidth={isProfile ? 2.4 : 2} />
          {isProfile && <span className="mimo-nav-dot" />}
        </button>
      </nav>
    </div>
  );
};
