import { StyleSheet, Text, View } from 'react-native';
import { dailyValues, formatDuration, insights, overnightHrByDay, readiness } from '../analysis/analyze';
import type { HealthData, Insight, Settings, SleepNight } from '../analysis/types';
import { BarChart, Card, Row, Stat, text } from '../ui/components';
import { colors, scoreColor } from '../ui/theme';

type Props = { data: HealthData; settings: Settings; nights: SleepNight[]; today: string };

const fmt = (v: number | null | undefined, digits = 0) => (v === null || v === undefined ? '–' : v.toFixed(digits));

function hrBuckets(data: HealthData): (number | null)[] {
  const buckets: number[][] = Array.from({ length: 48 }, () => []);
  for (const s of data.todayHr) {
    const d = new Date(s.time);
    buckets[d.getHours() * 2 + (d.getMinutes() >= 30 ? 1 : 0)].push(s.value);
  }
  const now = new Date();
  const lastIdx = now.getHours() * 2 + (now.getMinutes() >= 30 ? 1 : 0);
  return buckets.slice(0, lastIdx + 1).map((b) => (b.length ? b.reduce((a, x) => a + x, 0) / b.length : null));
}

export function InsightList({ items }: { items: Insight[] }) {
  return (
    <View style={{ gap: 12 }}>
      {items.map((it, i) => (
        <View key={i} style={[styles.insight, { borderLeftColor: colors[it.level] }]}>
          <Text style={[text.body, { fontWeight: '700' }]}>{it.title}</Text>
          <Text style={text.muted}>{it.text}</Text>
        </View>
      ))}
    </View>
  );
}

export function TodayScreen({ data, settings, nights, today }: Props) {
  const day = data.days[data.days.length - 1];
  const r = readiness(data, nights, today);
  const list = insights(data, nights, settings, today);
  const night = nights.find((n) => n.date === today);
  const restHr = overnightHrByDay(data).get(today);
  const spo2 = dailyValues(data.spo2, 'avg').get(today);
  const hrv = dailyValues(data.hrv, 'avg').get(today);
  const hr = hrBuckets(data);
  const stepsPct = day?.steps ? Math.min(1, day.steps / settings.stepGoal) : 0;

  return (
    <View>
      <Card title="Recupero">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={[styles.ring, { borderColor: scoreColor(r.score) }]}>
            <Text style={[styles.ringText, { color: scoreColor(r.score) }]}>{r.score ?? '–'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[text.body, { fontWeight: '700', fontSize: 18 }]}>{r.label}</Text>
            {r.reasons.map((x, i) => (
              <Text key={i} style={text.muted}>
                • {x}
              </Text>
            ))}
          </View>
        </View>
      </Card>

      <Card title="Oggi">
        <Text style={text.muted}>Passi</Text>
        <Text style={[text.h1, { color: colors.steps }]}>
          {day?.steps?.toLocaleString('it-IT') ?? '–'}
          <Text style={text.muted}> / {settings.stepGoal.toLocaleString('it-IT')}</Text>
        </Text>
        <View style={styles.progress}>
          <View style={[styles.progressFill, { width: `${stepsPct * 100}%` }]} />
        </View>
        <Row>
          <Stat label="Distanza" value={fmt(day?.distanceKm, 1)} unit="km" />
          <Stat label="Calorie attive" value={fmt(day?.activeKcal)} unit="kcal" />
          <Stat label="Sonno stanotte" value={night ? formatDuration(night.asleepMin) : '–'} color={colors.light} />
          <Stat label="Battito a riposo" value={fmt(restHr)} unit="bpm" color={colors.heart} />
          <Stat label="Battito medio / max" value={`${fmt(day?.hrAvg)} / ${fmt(day?.hrMax)}`} unit="bpm" />
          <Stat label="SpO₂" value={fmt(spo2)} unit="%" />
          {hrv !== undefined ? <Stat label="HRV" value={fmt(hrv)} unit="ms" /> : null}
        </Row>
      </Card>

      <Card title="Battito di oggi">
        {data.todayHr.length ? (
          <>
            <BarChart values={hr} color={colors.heart} height={100} labels={hr.map((_, i) => `${i / 2}:00`)} labelEvery={12} />
            <Text style={text.muted}>Media ogni 30 minuti · {data.todayHr.length} misurazioni</Text>
          </>
        ) : (
          <Text style={text.muted}>Nessuna misurazione oggi. Apri Zepp per sincronizzare l’orologio.</Text>
        )}
      </Card>

      <Card title="Analisi">
        <InsightList items={list} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { width: 84, height: 84, borderRadius: 42, borderWidth: 6, alignItems: 'center', justifyContent: 'center' },
  ringText: { fontSize: 28, fontWeight: '800' },
  progress: { height: 8, borderRadius: 4, backgroundColor: colors.cardAlt, marginVertical: 10, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: colors.steps },
  insight: { borderLeftWidth: 3, paddingLeft: 10 },
});
