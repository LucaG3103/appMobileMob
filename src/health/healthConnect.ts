import {
  aggregateGroupByPeriod,
  aggregateRecord,
  getGrantedPermissions,
  getSdkStatus,
  initialize,
  openHealthConnectSettings,
  readRecords,
  requestPermission,
  SdkAvailabilityStatus,
  SleepStageType,
  type Permission,
  type ReadHealthDataHistoryPermission,
  type RecordType,
} from 'react-native-health-connect';
import { addDays, dateKey, dateKeyOf } from '../analysis/analyze';
import type { DayTotals, HealthData, SleepSession, SleepStageKind, TimedValue, Workout } from '../analysis/types';

/** Package name of the Zepp app, as it appears as data origin in Health Connect. */
export const ZEPP_PACKAGE = 'com.huami.watch.hmwatchmanager';

const READ_TYPES: RecordType[] = [
  'Steps',
  'Distance',
  'ActiveCaloriesBurned',
  'TotalCaloriesBurned',
  'HeartRate',
  'RestingHeartRate',
  'HeartRateVariabilityRmssd',
  'OxygenSaturation',
  'SleepSession',
  'ExerciseSession',
  'Weight',
];

export const PERMISSIONS: (Permission | ReadHealthDataHistoryPermission)[] = [
  ...READ_TYPES.map((recordType) => ({ accessType: 'read', recordType }) as Permission),
  { accessType: 'read', recordType: 'ReadHealthDataHistory' },
];

export type HcStatus = 'available' | 'needsUpdate' | 'unavailable';

export async function healthConnectStatus(): Promise<HcStatus> {
  const s = await getSdkStatus();
  if (s === SdkAvailabilityStatus.SDK_AVAILABLE) return 'available';
  if (s === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) return 'needsUpdate';
  return 'unavailable';
}

let initialized = false;
async function ensureInit() {
  if (!initialized) initialized = await initialize();
  if (!initialized) throw new Error('Health Connect non si è avviato.');
}

export async function hasPermissions(): Promise<boolean> {
  await ensureInit();
  const granted = await getGrantedPermissions();
  const has = (t: string) => granted.some((g) => g.accessType === 'read' && g.recordType === t);
  // Steps, heart rate and sleep are the minimum the app needs.
  return has('Steps') && has('HeartRate') && has('SleepSession');
}

export async function askPermissions(): Promise<boolean> {
  await ensureInit();
  await requestPermission(PERMISSIONS);
  return hasPermissions();
}

export { openHealthConnectSettings };

// ---------- reading ----------

type Range = { operator: 'between'; startTime: string; endTime: string };

function startOfDay(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

async function readAll<T extends RecordType>(type: T, range: Range, origins?: string[]) {
  const out: any[] = [];
  let pageToken: string | undefined;
  do {
    const res: any = await readRecords(type, {
      timeRangeFilter: range,
      dataOriginFilter: origins,
      pageSize: 5000,
      pageToken,
    });
    out.push(...res.records);
    pageToken = res.pageToken || undefined;
  } while (pageToken);
  return out;
}

/** Reads a record type, and returns [] if the user did not grant that one permission. */
async function readOptional<T extends RecordType>(type: T, range: Range, origins?: string[]) {
  try {
    return await readAll(type, range, origins);
  } catch (e) {
    console.warn(`Lettura ${type} non riuscita`, e);
    return [];
  }
}

const STAGE: Record<number, SleepStageKind> = {
  [SleepStageType.UNKNOWN]: 'unknown',
  [SleepStageType.AWAKE]: 'awake',
  [SleepStageType.SLEEPING]: 'sleeping',
  [SleepStageType.OUT_OF_BED]: 'outOfBed',
  [SleepStageType.LIGHT]: 'light',
  [SleepStageType.DEEP]: 'deep',
  [SleepStageType.REM]: 'rem',
};

function origin(r: any): string | undefined {
  return r?.metadata?.dataOrigin;
}

async function dailyTotals(days: number, now: Date, origins?: string[]): Promise<DayTotals[]> {
  const today = dateKey(now);
  const first = addDays(today, -(days - 1));
  const range: Range = {
    operator: 'between',
    startTime: startOfDay(first).toISOString(),
    endTime: startOfDay(addDays(today, 1)).toISOString(),
  };
  const slicer = { period: 'DAYS' as const, length: 1 };
  const safe = async <T,>(p: Promise<T>, fallback: T) => {
    try {
      return await p;
    } catch (e) {
      console.warn('Aggregazione non riuscita', e);
      return fallback;
    }
  };
  const [steps, dist, kcal, hr] = await Promise.all([
    safe(aggregateGroupByPeriod({ recordType: 'Steps', timeRangeFilter: range, timeRangeSlicer: slicer, dataOriginFilter: origins }), []),
    safe(aggregateGroupByPeriod({ recordType: 'Distance', timeRangeFilter: range, timeRangeSlicer: slicer, dataOriginFilter: origins }), []),
    safe(
      aggregateGroupByPeriod({ recordType: 'ActiveCaloriesBurned', timeRangeFilter: range, timeRangeSlicer: slicer, dataOriginFilter: origins }),
      [],
    ),
    safe(aggregateGroupByPeriod({ recordType: 'HeartRate', timeRangeFilter: range, timeRangeSlicer: slicer, dataOriginFilter: origins }), []),
  ]);
  const byKey = <T extends { startTime: string }>(xs: T[]) => new Map(xs.map((x) => [x.startTime.slice(0, 10), x]));
  const s = byKey(steps);
  const d = byKey(dist);
  const k = byKey(kcal);
  const h = byKey(hr);

  const out: DayTotals[] = [];
  for (let i = 0; i < days; i++) {
    const key = addDays(first, i);
    const hrRes: any = h.get(key)?.result;
    out.push({
      date: key,
      steps: s.get(key)?.result.COUNT_TOTAL ?? null,
      distanceKm: d.get(key) ? d.get(key)!.result.DISTANCE.inKilometers : null,
      activeKcal: k.get(key) ? k.get(key)!.result.ACTIVE_CALORIES_TOTAL.inKilocalories : null,
      hrAvg: hrRes?.BPM_AVG || null,
      hrMin: hrRes?.BPM_MIN || null,
      hrMax: hrRes?.BPM_MAX || null,
    });
  }
  return out;
}

/** Reads the last `days` days (today included) from Health Connect. */
export async function fetchHealthData(days: number, zeppOnly: boolean): Promise<HealthData> {
  await ensureInit();
  const now = new Date();
  const today = dateKey(now);
  const origins = zeppOnly ? [ZEPP_PACKAGE] : undefined;
  const range: Range = {
    operator: 'between',
    // one extra day so that the first night is complete
    startTime: startOfDay(addDays(today, -days)).toISOString(),
    endTime: now.toISOString(),
  };
  const todayRange: Range = { operator: 'between', startTime: startOfDay(today).toISOString(), endTime: now.toISOString() };

  const [daysTotals, sleepRaw, restingRaw, hrvRaw, spo2Raw, weightRaw, exRaw, todayHrRaw] = await Promise.all([
    dailyTotals(days, now, origins),
    readOptional('SleepSession', range, origins),
    readOptional('RestingHeartRate', range, origins),
    readOptional('HeartRateVariabilityRmssd', range, origins),
    readOptional('OxygenSaturation', range, origins),
    readOptional('Weight', range, origins),
    readOptional('ExerciseSession', range, origins),
    readOptional('HeartRate', todayRange, origins),
  ]);

  const sleep: SleepSession[] = sleepRaw.map((r: any) => ({
    start: r.startTime,
    end: r.endTime,
    source: origin(r),
    stages: (r.stages ?? []).map((st: any) => ({ start: st.startTime, end: st.endTime, kind: STAGE[st.stage] ?? 'unknown' })),
  }));

  const sources = new Set<string>();
  for (const r of [...sleepRaw, ...restingRaw, ...hrvRaw, ...spo2Raw, ...exRaw, ...todayHrRaw]) {
    const o = origin(r);
    if (o) sources.add(o);
  }

  const todayHr: TimedValue[] = todayHrRaw
    .flatMap((r: any) => r.samples ?? [])
    .map((s: any) => ({ time: s.time, value: s.beatsPerMinute }))
    .sort((a: TimedValue, b: TimedValue) => a.time.localeCompare(b.time));

  // Average heart rate while asleep, per night (used when the watch writes no resting HR).
  const sleepHr: Record<string, number> = {};
  const longSessions = sleep.filter((s) => new Date(s.end).getTime() - new Date(s.start).getTime() >= 3 * 3600_000);
  await Promise.all(
    longSessions.map(async (s) => {
      try {
        const res: any = await aggregateRecord({
          recordType: 'HeartRate',
          timeRangeFilter: { operator: 'between', startTime: s.start, endTime: s.end },
          dataOriginFilter: origins,
        });
        if (res?.BPM_AVG) sleepHr[dateKeyOf(s.end)] = res.BPM_AVG;
      } catch {
        // no heart rate for that night
      }
    }),
  );

  const workouts: Workout[] = exRaw.map((r: any) => ({
    start: r.startTime,
    end: r.endTime,
    type: r.exerciseType,
    title: r.title,
    source: origin(r),
  }));

  return {
    fetchedAt: now.toISOString(),
    days: daysTotals,
    sleep,
    restingHr: restingRaw.map((r: any) => ({ time: r.time, value: r.beatsPerMinute })),
    hrv: hrvRaw.map((r: any) => ({ time: r.time, value: r.heartRateVariabilityMillis })),
    spo2: spo2Raw.map((r: any) => ({ time: r.time, value: r.percentage })),
    weight: weightRaw.map((r: any) => ({ time: r.time, value: r.weight?.inKilograms })),
    workouts,
    todayHr,
    sleepHr,
    sources: [...sources].sort(),
  };
}
