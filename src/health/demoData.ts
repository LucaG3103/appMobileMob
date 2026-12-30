import { addDays, dateKey } from '../analysis/analyze';
import type { DayTotals, HealthData, SleepSession, TimedValue, Workout } from '../analysis/types';

/** Deterministic pseudo-random numbers, so the demo looks the same on every load. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function at(day: string, minutes: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 0, minutes).toISOString();
}

/** Fake but realistic data, used in the web preview and for screenshots. */
export function demoHealthData(days: number): HealthData {
  const r = rng(42);
  const now = new Date();
  const today = dateKey(now);
  const out: DayTotals[] = [];
  const sleep: SleepSession[] = [];
  const restingHr: TimedValue[] = [];
  const spo2: TimedValue[] = [];
  const workouts: Workout[] = [];
  const sleepHr: Record<string, number> = {};

  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const isToday = i === 0;
    const steps = Math.round((6000 + r() * 7000) * (isToday ? (now.getHours() / 24) * 1.2 : 1));
    out.push({
      date: day,
      steps,
      distanceKm: steps * 0.00072,
      activeKcal: steps * 0.045,
      hrAvg: 68 + r() * 8,
      hrMin: 50 + r() * 5,
      hrMax: 120 + r() * 40,
    });

    // night ending on `day`
    const bed = -60 + Math.round(r() * 90); // minutes from midnight (negative = previous day)
    const length = 360 + Math.round(r() * 120);
    const start = at(day, bed);
    const stages: SleepSession['stages'] = [];
    let t = bed;
    const cycle: [SleepSession['stages'][number]['kind'], number][] = [
      ['light', 25],
      ['deep', 20],
      ['light', 15],
      ['rem', 22],
      ['awake', 3],
    ];
    while (t < bed + length) {
      for (const [kind, m] of cycle) {
        const dur = Math.max(2, Math.round(m * (0.7 + r() * 0.6)));
        const end = Math.min(t + dur, bed + length);
        if (end > t) stages.push({ start: at(day, t), end: at(day, end), kind });
        t = end;
      }
    }
    sleep.push({ start, end: at(day, bed + length), stages, source: 'com.huami.watch.hmwatchmanager' });
    const rest = 54 + r() * 4 + (i < 3 ? 2 : 0);
    restingHr.push({ time: at(day, bed + length), value: Math.round(rest) });
    sleepHr[day] = rest + 4;
    spo2.push({ time: at(day, 240), value: 94 + r() * 4 });
    if (r() < 0.35) {
      const ws = 18 * 60 + Math.round(r() * 60);
      workouts.push({ start: at(day, ws), end: at(day, ws + 30 + Math.round(r() * 40)), type: r() < 0.5 ? 56 : 79 });
    }
  }

  const todayHr: TimedValue[] = [];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  for (let m = 0; m < nowMin; m += 5) {
    const base = m < 420 ? 56 : 72;
    todayHr.push({ time: at(today, m), value: Math.round(base + r() * 14 + (m > 1080 && m < 1130 ? 50 : 0)) });
  }

  return {
    fetchedAt: now.toISOString(),
    days: out,
    sleep,
    restingHr,
    hrv: [],
    spo2,
    weight: [],
    workouts,
    todayHr,
    sleepHr,
    sources: ['com.huami.watch.hmwatchmanager'],
  };
}
