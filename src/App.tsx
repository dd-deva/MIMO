import React, { useCallback, useState } from 'react';
import { BottomNav } from './components/BottomNav';
import {
  ForgotPasswordScreen,
  ForgotPasswordSentScreen,
  LoginScreen,
  OnboardingAlarmScreen,
  OnboardingLanguageScreen,
  OnboardingPermissionsScreen,
  OnboardingProfileScreen,
  OnboardingVoiceScreen,
  ResetPasswordScreen,
  SignUpScreen,
  SplashScreen,
  WelcomeScreen,
} from './screens/AuthOnboardingScreens';
import {
  AlarmFormScreen,
  AlarmRingingScreen,
  AlarmsListScreen,
  HomeScreen,
  MorningCheckinScreen,
  SleepPlayingScreen,
  SleepSetupScreen,
  StreakDetailsScreen,
  SnoozeActiveScreen,
} from './screens/HomeAndAlarmScreens';
import {
  LanguageSettingsScreen,
  PermissionsSettingsScreen,
  ProfileScreen,
  VoiceSettingsScreen,
} from './screens/ProfileSettingsScreens';
import {
  ReminderFormScreen,
  RemindersListScreen,
  VoiceAssistantScreen,
} from './screens/ReminderAndVoiceScreens';
import { MimoProvider, useMimo } from './state/MimoContext';
import type { ScreenRoute } from './types/mimo';

const NAV_ROUTES: ScreenRoute[] = [
  'home',
  'alarms',
  'voice_assistant',
  'reminders',
  'profile',
  'voice_settings',
  'language_settings',
  'permissions_settings',
];

const MimoRouter: React.FC = () => {
  const {
    route,
    navigate,
    isOnline,
    authNotice,
    dismissAuthNotice,
    voiceNotice,
    dismissVoiceNotice,
    dueReminderBanner,
    toggleReminderComplete,
    postponeReminder,
    dismissDueReminderBanner,
  } = useMimo();
  const [voiceActivationRequest, setVoiceActivationRequest] = useState(0);
  const [voiceStatus, setVoiceStatus] = useState({ listening: false, speaking: false });

  const isSleepTheme = route === 'sleep_setup' || route === 'sleep_playing';
  const showBottomNav = NAV_ROUTES.includes(route);
  const activateVoiceAssistant = useCallback(() => {
    setVoiceActivationRequest((request) => request + 1);
    if (route !== 'voice_assistant') navigate('voice_assistant');
  }, [navigate, route]);
  const updateVoiceStatus = useCallback((listening: boolean, speaking: boolean) => {
    setVoiceStatus({ listening, speaking });
  }, []);

  const renderScreen = () => {
    switch (route) {
      case 'splash':
        return <SplashScreen />;
      case 'welcome':
        return <WelcomeScreen />;
      case 'login':
        return <LoginScreen />;
      case 'signup':
        return <SignUpScreen />;
      case 'forgot_password':
        return <ForgotPasswordScreen />;
      case 'forgot_password_sent':
        return <ForgotPasswordSentScreen />;
      case 'reset_password':
        return <ResetPasswordScreen />;
      case 'onboarding_language':
        return <OnboardingLanguageScreen />;
      case 'onboarding_profile':
        return <OnboardingProfileScreen />;
      case 'onboarding_voice':
        return <OnboardingVoiceScreen />;
      case 'onboarding_alarm':
        return <OnboardingAlarmScreen />;
      case 'onboarding_permissions':
        return <OnboardingPermissionsScreen />;
      case 'home':
        return <HomeScreen />;
      case 'alarms':
        return <AlarmsListScreen />;
      case 'alarm_form':
        return <AlarmFormScreen />;
      case 'alarm_ringing':
        return <AlarmRingingScreen />;
      case 'snooze_active':
        return <SnoozeActiveScreen />;
      case 'morning_checkin':
        return <MorningCheckinScreen />;
      case 'sleep_setup':
        return <SleepSetupScreen />;
      case 'sleep_playing':
        return <SleepPlayingScreen />;
      case 'voice_assistant':
        return (
          <VoiceAssistantScreen
            activationRequest={voiceActivationRequest}
            onVoiceStatusChange={updateVoiceStatus}
          />
        );
      case 'reminders':
        return <RemindersListScreen />;
      case 'reminder_form':
        return <ReminderFormScreen />;
      case 'profile':
        return <ProfileScreen />;
      case 'streak_details':
        return <StreakDetailsScreen />;
      case 'voice_settings':
        return <VoiceSettingsScreen />;
      case 'language_settings':
        return <LanguageSettingsScreen />;
      case 'permissions_settings':
        return <PermissionsSettingsScreen />;
      default:
        return <HomeScreen />;
    }
  };

  return (
    <div className="mimo-shell">
      <div className={`mimo-phone-frame ${isSleepTheme ? 'sleep-theme' : ''}`}>
        {!isOnline && (
          <div
            style={{
              background: '#fff7ed',
              color: '#9a3412',
              fontSize: 12,
              fontWeight: 600,
              textAlign: 'center',
              padding: '6px 12px',
            }}
          >
            Offline mode active — local alarms & reminders continue working normally.
          </div>
        )}

        {authNotice && (
          <div
            style={{
              background: '#fef2f2',
              color: '#991b1b',
              fontSize: 12,
              fontWeight: 600,
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span>{authNotice}</span>
            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
              <button
                type="button"
                className="mimo-chip active"
                style={{ padding: '4px 10px', fontSize: 11 }}
                onClick={() => {
                  dismissAuthNotice();
                  navigate('login');
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                className="mimo-chip"
                style={{ padding: '4px 8px', fontSize: 11 }}
                onClick={dismissAuthNotice}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {voiceNotice && (
          <div
            role="status"
            style={{
              background: '#fff7ed',
              color: '#9a3412',
              fontSize: 12,
              fontWeight: 600,
              padding: '8px 12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span>{voiceNotice}</span>
            <button
              type="button"
              className="mimo-chip"
              style={{ padding: '4px 8px', fontSize: 11, flexShrink: 0 }}
              onClick={dismissVoiceNotice}
            >
              Dismiss
            </button>
          </div>
        )}

        {dueReminderBanner && (
          <div
            style={{
              margin: '10px 16px 0',
              background: '#4f26e6',
              color: '#fff',
              borderRadius: 18,
              padding: '12px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              boxShadow: '0 10px 24px rgba(79,38,230,0.3)',
            }}
          >
            <div>
              <div style={{ fontSize: 12, opacity: 0.85 }}>Reminder Due</div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>{dueReminderBanner.title}</div>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="mimo-chip"
                style={{ padding: '6px 10px', fontSize: 12 }}
                onClick={() => postponeReminder(dueReminderBanner.id, 10)}
              >
                +10m
              </button>
              <button
                type="button"
                className="mimo-chip"
                style={{ padding: '6px 10px', fontSize: 12, background: '#ffd43b' }}
                onClick={() => {
                  toggleReminderComplete(dueReminderBanner.id);
                  dismissDueReminderBanner();
                }}
              >
                Done
              </button>
            </div>
          </div>
        )}

        {renderScreen()}

        {showBottomNav && (
          <BottomNav
            current={route}
            onNavigate={navigate}
            onVoicePress={activateVoiceAssistant}
            listening={voiceStatus.listening}
            speaking={voiceStatus.speaking}
          />
        )}
      </div>
    </div>
  );
};

export function App() {
  return (
    <MimoProvider>
      <MimoRouter />
    </MimoProvider>
  );
}

export default App;
