// Plain data shapes used by the analysis. They do not depend on Health Connect,
// so the analysis can be tested in Node and reused later (for example by an AI agent).

export type SleepStageKind = 'awake' | 'light' | 'deep' | 'rem' | 'sleeping' | 'outOfBed' | 'unknown';

export interface SleepStageSpan {
  start: string; // ISO instant
  end: string;
  kind: SleepStageKind;
}

export interface SleepSession {
  start: string;
  end: string;
  stages: SleepStageSpan[];
  source?: string;
}

export interface TimedValue {
  time: string; // ISO instant
  value: number;
}

export interface Workout {
  start: string;
  end: string;
  type: number; // Health Connect ExerciseType
  title?: string;
  source?: string;
}

/** One calendar day (device time zone), already aggregated by Health Connect. */
export interface DayTotals {
  date: string; // YYYY-MM-DD
  steps: number | null;
  distanceKm: number | null;
  activeKcal: number | null;
  hrAvg: number | null;
  hrMin: number | null;
  hrMax: number | null;
}

/** Everything the app reads, for a window of days that ends today. */
export interface HealthData {
  fetchedAt: string;
  days: DayTotals[]; // oldest first, last item is today
  sleep: SleepSession[];
  restingHr: TimedValue[];
  hrv: TimedValue[];
  spo2: TimedValue[];
  weight: TimedValue[];
  workouts: Workout[];
  /** Heart-rate samples of today only, for the intraday chart. */
  todayHr: TimedValue[];
  /** Average heart rate while asleep, keyed by the wake-up date. */
  sleepHr: Record<string, number>;
  sources: string[];
}

export interface Settings {
  stepGoal: number;
  sleepGoalHours: number;
  zeppOnly: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  stepGoal: 8000,
  sleepGoalHours: 7.5,
  zeppOnly: false,
};

export interface SleepNight {
  date: string; // wake-up date, YYYY-MM-DD
  bedtime: string;
  wakeTime: string;
  inBedMin: number;
  asleepMin: number;
  awakeMin: number;
  deepMin: number;
  lightMin: number;
  remMin: number;
  hasStages: boolean;
  efficiency: number; // 0..1
  score: number; // 0..100
}

export interface Readiness {
  score: number | null; // 0..100
  label: string;
  reasons: string[];
}

export type InsightLevel = 'good' | 'info' | 'warn';

export interface Insight {
  level: InsightLevel;
  title: string;
  text: string;
}
