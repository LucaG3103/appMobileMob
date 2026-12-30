/// <reference types="node" />
// Run with: npm test   (TZ is fixed to Europe/Rome in the script)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, buildNights, dateKey, insights, readiness, sleepScore, snapshot } from './analyze';
import { DEFAULT_SETTINGS, type HealthData, type SleepSession } from './types';

const TODAY = '2026-12-30';

function iso(day: string, hhmm: string): string {
  const [y, m, d] = day.split('-').map(Number);
  const [h, mi] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi).toISOString();
}

function night(wakeDay: string, bed = '23:30', wake = '07:00', deepMin = 80, remMin = 95, awakeMin = 20): SleepSession {
  const start = iso(Number(bed.split(':')[0]) < 12 ? wakeDay : addDays(wakeDay, -1), bed);
  const end = iso(wakeDay, wake);
  const t0 = new Date(start).getTime();
  const total = (new Date(end).getTime() - t0) / 60000;
  const spans: [number, SleepSession['stages'][number]['kind']][] = [
    [deepMin, 'deep'],
    [remMin, 'rem'],
    [awakeMin, 'awake'],
    [total - deepMin - remMin - awakeMin, 'light'],
  ];
  let t = t0;
  const stages = spans.map(([m, kind]) => {
    const s = { start: new Date(t).toISOString(), end: new Date(t + m * 60000).toISOString(), kind };
    t += m * 60000;
    return s;
  });
  return { start, end, stages };
}

function emptyData(): HealthData {
  return {
    fetchedAt: new Date().toISOString(),
    days: [],
    sleep: [],
    restingHr: [],
    hrv: [],
    spo2: [],
    weight: [],
    workouts: [],
    todayHr: [],
    sleepHr: {},
    sources: [],
  };
}

test('dateKey uses local time', () => {
  assert.equal(dateKey(new Date(2026, 0, 5, 23, 59)), '2026-01-05');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
});

test('a full night with good stages scores high', () => {
  const [n] = buildNights([night(TODAY)], 7.5);
  assert.equal(n.date, TODAY);
  assert.equal(Math.round(n.inBedMin), 450);
  assert.equal(Math.round(n.asleepMin), 430);
  assert.ok(n.score >= 85, `score ${n.score}`);
});

test('a short night scores low', () => {
  const [n] = buildNights([night(TODAY, '02:30', '07:00', 40, 40, 30)], 7.5);
  assert.ok(n.score < 50, `score ${n.score}`);
});

test('naps are ignored and duplicate copies are merged', () => {
  const nap = { start: iso(TODAY, '14:00'), end: iso(TODAY, '14:40'), stages: [] };
  const dup = { ...night(TODAY), stages: [] };
  const nights = buildNights([night(TODAY), nap, dup], 7.5);
  assert.equal(nights.length, 1);
  assert.equal(Math.round(nights[0].inBedMin), 450);
});

test('sleep without stages uses duration only', () => {
  const s = sleepScore(
    {
      date: TODAY,
      bedtime: '',
      wakeTime: '',
      inBedMin: 480,
      asleepMin: 480,
      awakeMin: 0,
      deepMin: 0,
      lightMin: 480,
      remMin: 0,
      hasStages: false,
      efficiency: 1,
    },
    7.5,
  );
  assert.equal(s, 100);
});

test('readiness drops when resting heart rate is above baseline', () => {
  const base = emptyData();
  for (let i = 1; i <= 20; i++) base.restingHr.push({ time: iso(addDays(TODAY, -i), '06:00'), value: 55 });
  base.sleep = [night(TODAY)];
  const nights = buildNights(base.sleep, 7.5);

  const calm = { ...base, restingHr: [...base.restingHr, { time: iso(TODAY, '06:00'), value: 54 }] };
  const tired = { ...base, restingHr: [...base.restingHr, { time: iso(TODAY, '06:00'), value: 61 }] };
  const a = readiness(calm, nights, TODAY);
  const b = readiness(tired, nights, TODAY);
  assert.ok(a.score! > b.score!, `${a.score} vs ${b.score}`);
  assert.ok(b.score! < 70);
});

test('readiness without data says so', () => {
  const r = readiness(emptyData(), [], TODAY);
  assert.equal(r.score, null);
});

test('insights flag sleep debt and step streak', () => {
  const data = emptyData();
  for (let i = 13; i >= 0; i--) {
    data.days.push({
      date: addDays(TODAY, -i),
      steps: i < 7 ? 12000 : 6000,
      distanceKm: null,
      activeKcal: null,
      hrAvg: null,
      hrMin: null,
      hrMax: null,
    });
  }
  for (let i = 0; i < 5; i++) data.sleep.push(night(addDays(TODAY, -i), '01:30', '07:00'));
  const nights = buildNights(data.sleep, 7.5);
  const list = insights(data, nights, DEFAULT_SETTINGS, TODAY);
  const titles = list.map((x) => x.title);
  assert.ok(titles.includes('Debito di sonno'), titles.join(' | '));
  assert.ok(titles.includes('Più attivo del solito'), titles.join(' | '));
  assert.ok(titles.some((t) => t.includes('giorni di fila')), titles.join(' | '));
});

test('snapshot is plain JSON', () => {
  const data = emptyData();
  data.days.push({ date: TODAY, steps: 100, distanceKm: 0.1, activeKcal: 5, hrAvg: 70, hrMin: 50, hrMax: 120 });
  data.sleep = [night(TODAY)];
  const s = snapshot(data, DEFAULT_SETTINGS, TODAY);
  const round = JSON.parse(JSON.stringify(s));
  assert.equal(round.days[0].sleep.asleepMin, 430);
  assert.equal(round.schema, 'salute-watch/v1');
});
