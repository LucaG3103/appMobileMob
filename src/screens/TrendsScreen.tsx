import { useState } from 'react';
import { Text, View } from 'react-native';
import { dailyValues, formatDuration, mean, overnightHrByDay } from '../analysis/analyze';
import type { HealthData, Settings, SleepNight } from '../analysis/types';
import { BarChart, Card, Segmented, text } from '../ui/components';
import { colors } from '../ui/theme';

type Props = { data: HealthData; settings: Settings; nights: SleepNight[] };

function avgText(values: (number | null)[], fmt: (v: number) => string): string {
  const m = mean(values.filter((v): v is number => v !== null && v > 0));
  return m === null ? 'nessun dato' : `media ${fmt(m)}`;
}

export function TrendsScreen({ data, settings, nights }: Props) {
  const [span, setSpan] = useState<7 | 30>(7);
  const days = data.days.slice(-span);
  const keys = days.map((d) => d.date);
  const labels = keys.map((k) => k.slice(8));
  const nightBy = new Map(nights.map((n) => [n.date, n]));
  const hr = overnightHrByDay(data);
  const hrv = dailyValues(data.hrv, 'avg');
  const weight = dailyValues(data.weight, 'last');

  const steps = days.map((d) => d.steps);
  const sleepH = keys.map((k) => (nightBy.has(k) ? nightBy.get(k)!.asleepMin / 60 : null));
  const sleepScore = keys.map((k) => nightBy.get(k)?.score ?? null);
  const restHr = keys.map((k) => hr.get(k) ?? null);
  const hrvVals = keys.map((k) => hrv.get(k) ?? null);
  const kcal = days.map((d) => d.activeKcal);
  const weightVals = keys.map((k) => weight.get(k) ?? null);

  return (
    <View>
      <View style={{ alignItems: 'flex-end', marginBottom: 12 }}>
        <Segmented
          options={[
            { label: '7 giorni', value: 7 as const },
            { label: '30 giorni', value: 30 as const },
          ]}
          value={span}
          onChange={setSpan}
        />
      </View>

      <Card title="Passi" right={<Text style={text.muted}>{avgText(steps, (v) => Math.round(v).toLocaleString('it-IT'))}</Text>}>
        <BarChart values={steps} labels={labels} color={colors.steps} goal={settings.stepGoal} />
      </Card>

      <Card title="Ore di sonno" right={<Text style={text.muted}>{avgText(sleepH, (v) => formatDuration(v * 60))}</Text>}>
        <BarChart values={sleepH} labels={labels} color={colors.sleep} goal={settings.sleepGoalHours} />
      </Card>

      <Card title="Punteggio sonno" right={<Text style={text.muted}>{avgText(sleepScore, (v) => String(Math.round(v)))}</Text>}>
        <BarChart values={sleepScore} labels={labels} color={colors.light} />
      </Card>

      <Card title="Battito a riposo" right={<Text style={text.muted}>{avgText(restHr, (v) => `${Math.round(v)} bpm`)}</Text>}>
        <BarChart values={restHr} labels={labels} color={colors.heart} fromZero={false} />
        <Text style={text.muted}>Se Zepp non scrive il battito a riposo, si usa la media del battito durante il sonno.</Text>
      </Card>

      {hrvVals.some((v) => v !== null) ? (
        <Card title="HRV" right={<Text style={text.muted}>{avgText(hrvVals, (v) => `${Math.round(v)} ms`)}</Text>}>
          <BarChart values={hrvVals} labels={labels} color={colors.accent} fromZero={false} />
        </Card>
      ) : null}

      <Card title="Calorie attive" right={<Text style={text.muted}>{avgText(kcal, (v) => `${Math.round(v)} kcal`)}</Text>}>
        <BarChart values={kcal} labels={labels} color={colors.awake} />
      </Card>

      {weightVals.some((v) => v !== null) ? (
        <Card title="Peso" right={<Text style={text.muted}>{avgText(weightVals, (v) => `${v.toFixed(1)} kg`)}</Text>}>
          <BarChart values={weightVals} labels={labels} color={colors.muted} fromZero={false} />
        </Card>
      ) : null}
    </View>
  );
}
