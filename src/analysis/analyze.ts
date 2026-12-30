import type {
  DayTotals,
  HealthData,
  Insight,
  Readiness,
  Settings,
  SleepNight,
  SleepSession,
  TimedValue,
} from './types';

// ---------- small helpers ----------

const MIN = 60_000;

export function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dateKeyOf(iso: string): string {
  return dateKey(new Date(iso));
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d + n));
}

export function mean(xs: number[]): number | null {
  if (xs.length === 0) return null;
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

export function stdDev(xs: number[]): number | null {
  const m = mean(xs);
  if (m === null || xs.length < 2) return null;
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const minutesBetween = (a: string, b: string) => (new Date(b).getTime() - new Date(a).getTime()) / MIN;

export function formatDuration(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

export function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** One value per calendar day: the lowest for resting heart rate, the latest for the rest. */
export function dailyValues(values: TimedValue[], pick: 'min' | 'last' | 'avg' = 'last'): Map<string, number> {
  const groups = new Map<string, TimedValue[]>();
  for (const v of values) {
    const k = dateKeyOf(v.time);
    const g = groups.get(k);
    if (g) g.push(v);
    else groups.set(k, [v]);
  }
  const out = new Map<string, number>();
  for (const [k, g] of groups) {
    if (pick === 'min') out.set(k, Math.min(...g.map((v) => v.value)));
    else if (pick === 'avg') out.set(k, mean(g.map((v) => v.value))!);
    else out.set(k, g.reduce((a, b) => (a.time > b.time ? a : b)).value);
  }
  return out;
}

// ---------- sleep ----------

export function sleepScore(n: Omit<SleepNight, 'score'>, goalHours: number): number {
  const h = n.asleepMin / 60;
  let duration: number;
  if (h >= goalHours) duration = 50 - clamp((h - goalHours - 2) * 10, 0, 10);
  else duration = 50 * clamp((h - 4) / (goalHours - 4), 0, 1);

  if (!n.hasStages || n.asleepMin <= 0) {
    return Math.round(clamp(duration * 2, 0, 100));
  }
  const deep = 15 * clamp(n.deepMin / n.asleepMin / 0.15, 0, 1);
  const rem = 15 * clamp(n.remMin / n.asleepMin / 0.2, 0, 1);
  const eff = 20 * clamp((n.efficiency - 0.7) / 0.2, 0, 1);
  return Math.round(clamp(duration + deep + rem + eff, 0, 100));
}

function nightFromSessions(sessions: SleepSession[], goalHours: number): SleepNight {
  const sorted = [...sessions].sort((a, b) => a.start.localeCompare(b.start));
  let inBed = 0;
  let awake = 0;
  let deep = 0;
  let light = 0;
  let rem = 0;
  let other = 0;
  let hasStages = false;
  for (const s of sorted) {
    inBed += minutesBetween(s.start, s.end);
    if (s.stages.length === 0) {
      other += minutesBetween(s.start, s.end);
      continue;
    }
    hasStages = true;
    for (const st of s.stages) {
      const m = minutesBetween(st.start, st.end);
      if (st.kind === 'awake' || st.kind === 'outOfBed') awake += m;
      else if (st.kind === 'deep') deep += m;
      else if (st.kind === 'light') light += m;
      else if (st.kind === 'rem') rem += m;
      else other += m;
    }
  }
  const asleep = deep + light + rem + other;
  const base = {
    date: dateKeyOf(sorted[sorted.length - 1].end),
    bedtime: sorted[0].start,
    wakeTime: sorted[sorted.length - 1].end,
    inBedMin: inBed,
    asleepMin: asleep,
    awakeMin: awake,
    deepMin: deep,
    lightMin: light + other,
    remMin: rem,
    hasStages,
    efficiency: inBed > 0 ? clamp(asleep / inBed, 0, 1) : 0,
  };
  return { ...base, score: sleepScore(base, goalHours) };
}

/**
 * Groups sleep sessions into nights by wake-up date. Short daytime sessions
 * (naps under 3 hours that start between 10:00 and 20:00) are left out.
 */
export function buildNights(sessions: SleepSession[], goalHours: number): SleepNight[] {
  const byDate = new Map<string, SleepSession[]>();
  for (const s of sessions) {
    const dur = minutesBetween(s.start, s.end);
    if (dur <= 0) continue;
    const startHour = new Date(s.start).getHours();
    const isNap = dur < 180 && startHour >= 10 && startHour < 20;
    if (isNap) continue;
    const k = dateKeyOf(s.end);
    const g = byDate.get(k);
    if (g) g.push(s);
    else byDate.set(k, [s]);
  }
  return [...byDate.values()]
    .map((g) => nightFromSessions(dedupeOverlapping(g), goalHours))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** If two apps wrote the same night, keep the longer copy of each overlapping pair. */
function dedupeOverlapping(sessions: SleepSession[]): SleepSession[] {
  const sorted = [...sessions].sort((a, b) => minutesBetween(b.start, b.end) - minutesBetween(a.start, a.end));
  const kept: SleepSession[] = [];
  for (const s of sorted) {
    const overlaps = kept.some((k) => s.start < k.end && k.start < s.end);
    if (!overlaps) kept.push(s);
  }
  return kept;
}

// ---------- readiness ----------

function lastBefore(map: Map<string, number>, today: string, days: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= days; i++) {
    const v = map.get(addDays(today, -i));
    if (v !== undefined) out.push(v);
  }
  return out;
}

/** Overnight heart rate: resting HR from the watch if present, else the average heart rate while asleep. */
export function overnightHrByDay(data: HealthData): Map<string, number> {
  const resting = dailyValues(data.restingHr, 'min');
  const out = new Map<string, number>(Object.entries(data.sleepHr));
  for (const [k, v] of resting) out.set(k, v);
  return out;
}

export function readiness(data: HealthData, nights: SleepNight[], today: string): Readiness {
  const reasons: string[] = [];
  const parts: { score: number; weight: number }[] = [];

  const night = nights.find((n) => n.date === today);
  if (night) {
    parts.push({ score: night.score, weight: 0.4 });
    reasons.push(`Sonno: punteggio ${night.score}/100 (${formatDuration(night.asleepMin)} dormite).`);
  }

  const hr = overnightHrByDay(data);
  const hrToday = hr.get(today);
  const hrBase = mean(lastBefore(hr, today, 30));
  if (hrToday !== undefined && hrBase !== null && lastBefore(hr, today, 30).length >= 5) {
    const diff = hrToday - hrBase;
    const score = clamp(100 - Math.max(0, diff) * 12 + Math.max(0, -diff) * 3, 0, 100);
    parts.push({ score, weight: 0.3 });
    const sign = diff >= 0 ? '+' : '';
    reasons.push(
      `Battito a riposo ${Math.round(hrToday)} bpm (${sign}${diff.toFixed(1)} rispetto alla tua media di ${Math.round(hrBase)}).`,
    );
  }

  const hrv = dailyValues(data.hrv, 'avg');
  const hrvToday = hrv.get(today);
  const hrvPast = lastBefore(hrv, today, 30);
  const hrvBase = mean(hrvPast);
  if (hrvToday !== undefined && hrvBase !== null && hrvPast.length >= 5) {
    const ratio = hrvToday / hrvBase;
    parts.push({ score: clamp(((ratio - 0.7) / 0.3) * 100, 0, 100), weight: 0.3 });
    reasons.push(`HRV ${Math.round(hrvToday)} ms (${Math.round((ratio - 1) * 100)}% rispetto alla tua media).`);
  }

  if (parts.length === 0) {
    return {
      score: null,
      label: 'Dati insufficienti',
      reasons: ['Indossa l’orologio di notte e sincronizza Zepp per vedere il punteggio di recupero.'],
    };
  }
  const w = parts.reduce((a, p) => a + p.weight, 0);
  const score = Math.round(parts.reduce((a, p) => a + p.score * p.weight, 0) / w);
  const label = score >= 80 ? 'Ottimo' : score >= 65 ? 'Buono' : score >= 50 ? 'Discreto' : 'Basso: vai piano oggi';
  if (parts.length < 3) {
    reasons.push('Il punteggio diventa più preciso dopo qualche settimana di dati.');
  }
  return { score, label, reasons };
}

// ---------- insights ----------

function stepsBetween(days: DayTotals[], from: string, to: string): number[] {
  return days.filter((d) => d.date >= from && d.date <= to && d.steps !== null && d.steps > 0).map((d) => d.steps!);
}

/** Bedtime as minutes after 18:00, so that 23:30 and 00:30 are close together. */
function bedtimeMinutes(iso: string): number {
  const d = new Date(iso);
  const m = d.getHours() * 60 + d.getMinutes();
  return (m - 18 * 60 + 24 * 60) % (24 * 60);
}

export function insights(data: HealthData, nights: SleepNight[], settings: Settings, today: string): Insight[] {
  const out: Insight[] = [];
  const yesterday = addDays(today, -1);

  // Steps: this week vs the week before (complete days only).
  const thisWeek = mean(stepsBetween(data.days, addDays(today, -7), yesterday));
  const prevWeek = mean(stepsBetween(data.days, addDays(today, -14), addDays(today, -8)));
  if (thisWeek !== null && prevWeek !== null && prevWeek > 0) {
    const pct = Math.round(((thisWeek - prevWeek) / prevWeek) * 100);
    if (Math.abs(pct) >= 10) {
      out.push({
        level: pct > 0 ? 'good' : 'warn',
        title: pct > 0 ? 'Più attivo del solito' : 'Meno attivo del solito',
        text: `Negli ultimi 7 giorni hai fatto in media ${Math.round(thisWeek)} passi al giorno, ${pct > 0 ? '+' : ''}${pct}% rispetto alla settimana prima.`,
      });
    }
  }

  // Step goal streak.
  const byDate = new Map(data.days.map((d) => [d.date, d.steps ?? 0]));
  let streak = 0;
  let cursor = (byDate.get(today) ?? 0) >= settings.stepGoal ? today : yesterday;
  while ((byDate.get(cursor) ?? 0) >= settings.stepGoal) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  if (streak >= 3) {
    out.push({
      level: 'good',
      title: `${streak} giorni di fila sopra l’obiettivo`,
      text: `Hai superato ${settings.stepGoal} passi per ${streak} giorni consecutivi.`,
    });
  }

  // Sleep debt over the last 7 nights.
  const last7 = nights.filter((n) => n.date > addDays(today, -7));
  if (last7.length >= 3) {
    const debt = last7.reduce((a, n) => a + (settings.sleepGoalHours * 60 - n.asleepMin), 0);
    const avg = mean(last7.map((n) => n.asleepMin))!;
    if (debt > 180) {
      out.push({
        level: 'warn',
        title: 'Debito di sonno',
        text: `Nelle ultime ${last7.length} notti hai dormito in media ${formatDuration(avg)}, ${formatDuration(debt)} in meno del tuo obiettivo in totale.`,
      });
    } else {
      out.push({
        level: 'good',
        title: 'Sonno in linea con l’obiettivo',
        text: `Media delle ultime ${last7.length} notti: ${formatDuration(avg)}.`,
      });
    }

    // Regularity of bedtime.
    const sd = stdDev(last7.map((n) => bedtimeMinutes(n.bedtime)));
    if (sd !== null && last7.length >= 4) {
      if (sd > 60) {
        out.push({
          level: 'warn',
          title: 'Orari di sonno irregolari',
          text: `L’ora in cui vai a letto varia di circa ${Math.round(sd)} minuti da una sera all’altra. Orari regolari migliorano la qualità del sonno.`,
        });
      } else if (sd < 30) {
        out.push({
          level: 'good',
          title: 'Orari di sonno regolari',
          text: `Vai a letto più o meno alla stessa ora (variazione di circa ${Math.round(sd)} minuti).`,
        });
      }
    }

    const staged = last7.filter((n) => n.hasStages && n.asleepMin > 0);
    if (staged.length >= 3) {
      const deepPct = mean(staged.map((n) => n.deepMin / n.asleepMin))!;
      if (deepPct < 0.1) {
        out.push({
          level: 'info',
          title: 'Poco sonno profondo',
          text: `Il sonno profondo è in media il ${Math.round(deepPct * 100)}% della notte (di solito 13–23%). Alcol, cena tardi e schermi la sera possono ridurlo.`,
        });
      }
    }
  }

  // Overnight heart rate trend.
  const hr = overnightHrByDay(data);
  const recent = mean(lastBefore(hr, addDays(today, 1), 7));
  const baselineVals: number[] = [];
  for (let i = 8; i <= 37; i++) {
    const v = hr.get(addDays(today, -i));
    if (v !== undefined) baselineVals.push(v);
  }
  const baseline = mean(baselineVals);
  if (recent !== null && baseline !== null && baselineVals.length >= 7) {
    const diff = recent - baseline;
    if (diff >= 3) {
      out.push({
        level: 'warn',
        title: 'Battito a riposo in aumento',
        text: `Nell’ultima settimana il battito a riposo è di ${diff.toFixed(1)} bpm sopra la tua media. Può dipendere da stress, poco sonno, allenamenti intensi o un malanno in arrivo.`,
      });
    } else if (diff <= -2) {
      out.push({
        level: 'good',
        title: 'Battito a riposo in calo',
        text: `Nell’ultima settimana il battito a riposo è di ${Math.abs(diff).toFixed(1)} bpm sotto la tua media: di solito è un buon segno di forma.`,
      });
    }
  }

  // Blood oxygen.
  const spo2Recent = data.spo2.filter((v) => dateKeyOf(v.time) > addDays(today, -7));
  if (spo2Recent.length > 0) {
    const low = spo2Recent.filter((v) => v.value < 90).length;
    const avg = mean(spo2Recent.map((v) => v.value))!;
    if (low > 0) {
      out.push({
        level: 'warn',
        title: 'Ossigeno nel sangue basso',
        text: `${low} misurazioni sotto il 90% negli ultimi 7 giorni (media ${avg.toFixed(1)}%). Se succede spesso, parlane con un medico.`,
      });
    }
  }

  // Workouts.
  const wThis = data.workouts.filter((w) => dateKeyOf(w.start) > addDays(today, -7));
  const wPrev = data.workouts.filter((w) => {
    const k = dateKeyOf(w.start);
    return k > addDays(today, -14) && k <= addDays(today, -7);
  });
  if (wThis.length > 0 || wPrev.length > 0) {
    const minThis = wThis.reduce((a, w) => a + minutesBetween(w.start, w.end), 0);
    out.push({
      level: minThis >= 150 ? 'good' : 'info',
      title: `${wThis.length} allenamenti in 7 giorni`,
      text: `Totale ${formatDuration(minThis)} (settimana prima: ${wPrev.length}). L’OMS consiglia almeno 150 minuti di attività moderata a settimana.`,
    });
  }

  if (out.length === 0) {
    out.push({
      level: 'info',
      title: 'Servono più dati',
      text: 'Le analisi compaiono dopo alcuni giorni di dati sincronizzati da Zepp.',
    });
  }
  return out;
}

// ---------- export for other tools (e.g. a future AI agent) ----------

export function snapshot(data: HealthData, settings: Settings, today: string) {
  const nights = buildNights(data.sleep, settings.sleepGoalHours);
  const hr = overnightHrByDay(data);
  const hrv = dailyValues(data.hrv, 'avg');
  const spo2 = dailyValues(data.spo2, 'avg');
  return {
    schema: 'salute-watch/v1',
    generatedAt: new Date().toISOString(),
    today,
    settings,
    readiness: readiness(data, nights, today),
    insights: insights(data, nights, settings, today),
    days: data.days.map((d) => {
      const n = nights.find((x) => x.date === d.date);
      return {
        ...d,
        restingHr: hr.get(d.date) ?? null,
        hrvMs: hrv.get(d.date) ?? null,
        spo2Pct: spo2.get(d.date) ?? null,
        sleep: n
          ? {
              score: n.score,
              asleepMin: Math.round(n.asleepMin),
              deepMin: Math.round(n.deepMin),
              remMin: Math.round(n.remMin),
              lightMin: Math.round(n.lightMin),
              awakeMin: Math.round(n.awakeMin),
              bedtime: n.bedtime,
              wakeTime: n.wakeTime,
            }
          : null,
      };
    }),
    workouts: data.workouts,
  };
}
