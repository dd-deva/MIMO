import React from 'react';
import { CalendarDays } from 'lucide-react';
import { formatLocalYmd } from '../services/alarmEngine';

interface AlarmTimeDatePickerProps {
  hour12: number;
  minute: number;
  period: 'AM' | 'PM';
  alarmDate: string;
  onHourChange: (hour: number) => void;
  onMinuteChange: (minute: number) => void;
  onPeriodChange: (period: 'AM' | 'PM') => void;
  onAlarmDateChange: (date: string) => void;
}

export const AlarmTimeDatePicker: React.FC<AlarmTimeDatePickerProps> = ({
  hour12,
  minute,
  period,
  alarmDate,
  onHourChange,
  onMinuteChange,
  onPeriodChange,
  onAlarmDateChange,
}) => {
  const formattedDate = alarmDate
    ? new Date(`${alarmDate}T00:00:00`).toLocaleDateString(undefined, {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Choose a date';

  return (
    <div className="mimo-card" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input
            type="number"
            min={1}
            max={12}
            aria-label="Alarm hour"
            value={hour12}
            onChange={(e) => onHourChange(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
            style={{
              width: 74,
              height: 62,
              borderRadius: 16,
              border: '1px solid var(--mimo-border)',
              background: 'var(--mimo-field)',
              color: 'var(--mimo-text)',
              textAlign: 'center',
              fontSize: 30,
              fontWeight: 800,
              fontFamily: 'inherit',
            }}
          />
          <span style={{ fontSize: 28, fontWeight: 800, color: 'var(--mimo-text)' }}>:</span>
          <input
            type="number"
            min={0}
            max={59}
            aria-label="Alarm minute"
            value={String(minute).padStart(2, '0')}
            onChange={(e) => onMinuteChange(Math.max(0, Math.min(59, Number(e.target.value) || 0)))}
            style={{
              width: 74,
              height: 62,
              borderRadius: 16,
              border: '1px solid var(--mimo-border)',
              background: 'var(--mimo-field)',
              color: 'var(--mimo-text)',
              textAlign: 'center',
              fontSize: 30,
              fontWeight: 800,
              fontFamily: 'inherit',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
            background: 'var(--mimo-field)',
            padding: 4,
            borderRadius: 12,
          }}
        >
          {(['AM', 'PM'] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onPeriodChange(value)}
              style={{
                border: 'none',
                borderRadius: 8,
                padding: '6px 14px',
                fontWeight: 700,
                cursor: 'pointer',
                background: period === value ? 'var(--mimo-primary)' : 'transparent',
                color: period === value ? 'var(--mimo-on-primary)' : 'var(--mimo-muted)',
              }}
            >
              {value}
            </button>
          ))}
        </div>
      </div>

      <div style={{ borderTop: '1px solid var(--mimo-border)', paddingTop: 12 }}>
        <label
          htmlFor="alarm-date"
          style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--mimo-text)', fontWeight: 700 }}
        >
          <CalendarDays size={18} color="var(--mimo-primary)" />
          <span>Alarm date</span>
        </label>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
          <span style={{ color: 'var(--mimo-muted)', fontSize: 13 }}>{formattedDate}</span>
          <input
            id="alarm-date"
            type="date"
            aria-label="Alarm date"
            min={formatLocalYmd(new Date())}
            value={alarmDate}
            onChange={(e) => onAlarmDateChange(e.target.value)}
            style={{
              minHeight: 40,
              borderRadius: 10,
              border: '1px solid var(--mimo-border)',
              background: 'var(--mimo-field)',
              color: 'var(--mimo-text)',
              padding: '6px 10px',
              fontFamily: 'inherit',
              fontSize: 14,
            }}
          />
        </div>
      </div>
    </div>
  );
};
