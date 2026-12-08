import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { buildPersonalizedWakeMessage, getLocalizedGreeting } from '../i18n/languages';
import * as voiceEngine from '../services/voiceEngine';

describe('Smart Caring Wake-Up Flow', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('uses time-of-day greetings accurately for morning, afternoon, evening and night', () => {
    expect(getLocalizedGreeting('en-US', 'Asha', 8)).toBe('Good morning, Asha');
    expect(getLocalizedGreeting('en-US', 'Asha', 14)).toBe('Good afternoon, Asha');
    expect(getLocalizedGreeting('en-US', 'Asha', 19)).toBe('Good evening, Asha');
    expect(getLocalizedGreeting('en-US', 'Asha', 23)).toBe('Good night, Asha');
    expect(getLocalizedGreeting('en-US', 'Asha', 2)).toBe('Good night, Asha');

    expect(
      buildPersonalizedWakeMessage({ langCode: 'en-US', name: 'Asha', personality: 'friendly', hour: 15 })
    ).toMatch(/^Good afternoon, Asha!.*How are you feeling/i);
    expect(
      buildPersonalizedWakeMessage({ langCode: 'en-US', name: 'Asha', personality: 'friendly', hour: 22 })
    ).toMatch(/^Good night, Asha!.*How are you feeling/i);
  });

  it('waits 5 seconds after speech before gently re-prompting, offers 5-min snooze when tired, and stops on "I\'m awake"', async () => {
    const speakSpy = vi.spyOn(voiceEngine, 'speakText').mockImplementation(async (opts) => {
      opts.onStart?.();
      opts.onEnd?.();
      return 'spoken';
    });

    localStorage.setItem(
      'mimo_app_state_v1',
      JSON.stringify({
        isAuthenticated: true,
        userPrefs: { onboardingCompleted: true, uiLanguage: 'en', spokenLanguage: 'en-US' },
      })
    );

    render(<App />);
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    // Trigger wake alarm
    fireEvent.click(screen.getByLabelText('Test wake alarm'));

    // Initial 650ms speech trigger
    await act(async () => {
      vi.advanceTimersByTime(700);
    });
    expect(speakSpy).toHaveBeenCalledTimes(1);

    // Wait 4 seconds -> not yet re-prompted
    await act(async () => {
      vi.advanceTimersByTime(4000);
    });
    expect(speakSpy).toHaveBeenCalledTimes(1);

    // Cross 5 seconds with no response -> gentle follow-up
    await act(async () => {
      vi.advanceTimersByTime(1200);
    });
    expect(speakSpy).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/are you still sleeping/i)).toBeInTheDocument();

    // User says they are tired -> Mimi asks if they want 5 more minutes
    const replyInput = screen.getByPlaceholderText(/Reply/i);
    fireEvent.change(replyInput, { target: { value: 'I feel tired today' } });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Send wake reply'));
    });
    expect(screen.getByText(/Would you like five more minutes of sleep\?/i)).toBeInTheDocument();

    // User agrees -> actual 5-minute snooze triggers
    fireEvent.change(screen.getByPlaceholderText(/Reply/i), { target: { value: 'Yes please' } });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Send wake reply'));
    });
    expect(screen.getByText(/Snooze 1 of 3/i)).toBeInTheDocument();

    // Re-ring and say "I'm awake" -> stops alarm cleanly
    fireEvent.click(screen.getByText(/Simulate snooze ring now/i));
    fireEvent.change(screen.getByPlaceholderText(/Reply/i), { target: { value: "I'm awake" } });
    await act(async () => {
      fireEvent.click(screen.getByLabelText('Send wake reply'));
    });
    expect(screen.getByText(/Did you rest well\?/i)).toBeInTheDocument();
  });
});
