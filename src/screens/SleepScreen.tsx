import { Text, View } from 'react-native';
import { addDays, formatClock, formatDuration } from '../analysis/analyze';
import type { Settings, SleepNight } from '../analysis/types';
import { BarChart, Card, Legend, Row, Stat, StackBar, text } from '../ui/components';
import { colors, scoreColor } from '../ui/theme';

type Props = { nights: SleepNight[]; settings: Settings; today: string };

export function SleepScreen({ nights, settings, today }: Props) {
  const last = nights[nights.length - 1];
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i - 13));
  const byDate = new Map(nights.map((n) => [n.date, n]));
  const hours = days.map((d) => (byDate.has(d) ? byDate.get(d)!.asleepMin / 60 : null));

  if (!last) {
    return (
      <Card title="Sonno">
        <Text style={text.muted}>
          Nessun dato del sonno. Indossa l’orologio di notte e controlla che Zepp condivida il sonno con Health Connect.
        </Text>
      </Card>
    );
  }

  return (
    <View>
      <Card title={last.date === today ? 'Stanotte' : `Notte del ${last.date}`}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10 }}>
          <Text style={[text.h1, { color: colors.light }]}>{formatDuration(last.asleepMin)}</Text>
          <Text style={[text.body, { color: scoreColor(last.score), fontWeight: '700' }]}>punteggio {last.score}</Text>
        </View>
        <Text style={text.muted}>
          {formatClock(last.bedtime)} → {formatClock(last.wakeTime)} · efficienza {Math.round(last.efficiency * 100)}%
        </Text>
        {last.hasStages ? (
          <View style={{ marginTop: 12 }}>
            <StackBar
              parts={[
                { value: last.deepMin, color: colors.deep },
                { value: last.lightMin, color: colors.light },
                { value: last.remMin, color: colors.rem },
                { value: last.awakeMin, color: colors.awake },
              ]}
            />
            <Legend
              items={[
                { label: `Profondo ${formatDuration(last.deepMin)}`, color: colors.deep },
                { label: `Leggero ${formatDuration(last.lightMin)}`, color: colors.light },
                { label: `REM ${formatDuration(last.remMin)}`, color: colors.rem },
                { label: `Sveglio ${formatDuration(last.awakeMin)}`, color: colors.awake },
              ]}
            />
          </View>
        ) : (
          <Text style={[text.muted, { marginTop: 8 }]}>Fasi del sonno non disponibili per questa notte.</Text>
        )}
      </Card>

      <Card title="Ultime 2 settimane">
        <BarChart
          values={hours}
          color={colors.sleep}
          goal={settings.sleepGoalHours}
          labels={days.map((d) => d.slice(8))}
          formatMax={(v) => formatDuration(v * 60)}
        />
        <Text style={text.muted}>La linea è il tuo obiettivo di {settings.sleepGoalHours} ore.</Text>
      </Card>

      <Card title="Notti">
        {[...nights]
          .reverse()
          .slice(0, 14)
          .map((n) => (
            <View key={n.date} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Row>
                <Stat label={n.date} value={formatDuration(n.asleepMin)} />
                <Stat label={`${formatClock(n.bedtime)} → ${formatClock(n.wakeTime)}`} value={String(n.score)} color={scoreColor(n.score)} />
              </Row>
            </View>
          ))}
      </Card>
    </View>
  );
}
