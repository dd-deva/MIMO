import { useEffect } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OnboardingAlarmScreen } from '../screens/AuthOnboardingScreens';
import { AlarmFormScreen } from '../screens/HomeAndAlarmScreens';
import { MimoProvider, useMimo } from '../state/MimoContext';

const SavedAlarms = () => {
  const { state } = useMimo();
  return <output data-testid="saved-alarms">{JSON.stringify(state.alarms)}</output>;
};

const EditExistingAlarm = ({ alarmId }: { alarmId: string }) => {
  const { setEditingAlarmId } = useMimo();
  useEffect(() => setEditingAlarmId(alarmId), [alarmId, setEditingAlarmId]);
  return <AlarmFormScreen />;
};

describe('alarm date selection', () => {
  it('saves the chosen date and time through the existing alarm state', async () => {
    localStorage.clear();
    render(
      <MimoProvider>
        <OnboardingAlarmScreen />
        <SavedAlarms />
      </MimoProvider>
    );
    expect(screen.queryByText('Alarm label (optional)')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Enter alarm label')).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Alarm hour'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Alarm minute'), { target: { value: '45' } });
    fireEvent.click(screen.getByRole('button', { name: 'PM' }));
    fireEvent.change(screen.getByLabelText('Alarm date'), { target: { value: '2027-01-05' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save Alarm' }));

    await waitFor(() => {
      const savedAlarms = JSON.parse(screen.getByTestId('saved-alarms').textContent ?? '[]');
      expect(savedAlarms).toContainEqual(
        expect.objectContaining({
          hour: 19,
          minute: 45,
          alarmDate: '2027-01-05',
          label: 'Morning Routine',
        })
      );
    });
  });

  it('hides the label section while preserving an edited alarm label', async () => {
    const alarmId = '4fa85f64-5717-4562-b3fc-2c963f66afa7';
    const savedLabel = 'Saved custom alarm';
    localStorage.setItem(
      'mimo_app_state_v1',
      JSON.stringify({
        alarms: [
          {
            id: alarmId,
            hour: 7,
            minute: 15,
            label: savedLabel,
            repeatDays: [1, 2, 3, 4, 5],
            enabled: true,
            voiceStyle: 'gentle',
            skipNextDate: null,
            snoozeCount: 0,
            createdAt: '',
            updatedAt: '',
          },
        ],
      })
    );

    render(
      <MimoProvider>
        <EditExistingAlarm alarmId={alarmId} />
        <SavedAlarms />
      </MimoProvider>
    );

    expect(await screen.findByText('Edit Alarm')).toBeInTheDocument();
    expect(screen.queryByText('Alarm label (optional)')).not.toBeInTheDocument();
    expect(screen.queryByPlaceholderText('Enter alarm label')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save Alarm' }));

    await waitFor(() => {
      const savedAlarms = JSON.parse(screen.getByTestId('saved-alarms').textContent ?? '[]');
      expect(savedAlarms).toContainEqual(expect.objectContaining({ id: alarmId, label: savedLabel }));
    });
  });
});
