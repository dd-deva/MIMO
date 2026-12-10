alter table public.alarms
  add column if not exists alarm_date date;
