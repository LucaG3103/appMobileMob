import { Share, Switch, Text, View } from 'react-native';
import { dateKeyOf, formatClock, formatDuration, snapshot } from '../analysis/analyze';
import type { HealthData, Settings } from '../analysis/types';
import { openHealthConnectSettings, ZEPP_PACKAGE } from '../health/healthConnect';
import { Button, Card, Segmented, text } from '../ui/components';
import { colors } from '../ui/theme';

type Props = {
  data: HealthData;
  settings: Settings;
  today: string;
  onSettings: (s: Settings) => void;
};

const WORKOUT_NAMES: Record<number, string> = {
  8: 'Bici',
  56: 'Corsa',
  57: 'Tapis roulant',
  70: 'Pesi',
  79: 'Camminata',
  37: 'Escursione',
  74: 'Nuoto (piscina)',
  73: 'Nuoto (acque libere)',
  83: 'Yoga',
  25: 'Ellittica',
  9: 'Cyclette',
  36: 'HIIT',
};

function workoutName(type: number, title?: string) {
  return title || WORKOUT_NAMES[type] || 'Allenamento';
}

const sourceName = (pkg: string) => (pkg === ZEPP_PACKAGE ? 'Zepp' : pkg);

export function MoreScreen({ data, settings, today, onSettings }: Props) {
  const workouts = [...data.workouts].sort((a, b) => b.start.localeCompare(a.start)).slice(0, 15);

  const exportJson = async () => {
    const json = JSON.stringify(snapshot(data, settings, today), null, 2);
    await Share.share({ title: 'Dati salute', message: json });
  };

  return (
    <View>
      <Card title="Allenamenti recenti">
        {workouts.length === 0 ? (
          <Text style={text.muted}>Nessun allenamento negli ultimi giorni.</Text>
        ) : (
          workouts.map((w, i) => {
            const min = (new Date(w.end).getTime() - new Date(w.start).getTime()) / 60000;
            return (
              <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6 }}>
                <Text style={text.body}>{workoutName(w.type, w.title)}</Text>
                <Text style={text.muted}>
                  {dateKeyOf(w.start).slice(5).split('-').reverse().join('/')} {formatClock(w.start)} · {formatDuration(min)}
                </Text>
              </View>
            );
          })
        )}
      </Card>

      <Card title="Obiettivi">
        <Text style={text.body}>Passi al giorno</Text>
        <Segmented
          options={[6000, 8000, 10000, 12000].map((v) => ({ label: v.toLocaleString('it-IT'), value: v }))}
          value={settings.stepGoal}
          onChange={(v) => onSettings({ ...settings, stepGoal: v })}
        />
        <Text style={[text.body, { marginTop: 12 }]}>Ore di sonno</Text>
        <Segmented
          options={[7, 7.5, 8, 8.5].map((v) => ({ label: `${v} h`, value: v }))}
          value={settings.sleepGoalHours}
          onChange={(v) => onSettings({ ...settings, sleepGoalHours: v })}
        />
      </Card>

      <Card title="Fonti dei dati">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={[text.body, { flex: 1 }]}>Usa solo i dati di Zepp</Text>
          <Switch
            value={settings.zeppOnly}
            onValueChange={(v) => onSettings({ ...settings, zeppOnly: v })}
            trackColor={{ true: colors.accent }}
          />
        </View>
        <Text style={text.muted}>Utile se anche il telefono o un’altra app scrivono passi e sonno in Health Connect.</Text>
        <Text style={[text.muted, { marginTop: 8 }]}>
          Fonti trovate: {data.sources.length ? data.sources.map(sourceName).join(', ') : 'nessuna'}
        </Text>
        <Button title="Apri Health Connect" kind="ghost" onPress={() => openHealthConnectSettings()} />
      </Card>

      <Card title="Esporta">
        <Text style={text.muted}>
          Esporta un riepilogo in JSON (ultimi giorni, sonno, battito, analisi). Potrai usarlo con un assistente IA o in un
          foglio di calcolo.
        </Text>
        <Button title="Condividi JSON" onPress={exportJson} />
      </Card>

      <Card title="Come collegare Zepp">
        <Text style={text.muted}>
          1. Apri Zepp → Profilo → Aggiungi account (Collegamento account di terze parti) → Health Connect.{'\n'}
          2. Attiva tutte le categorie: passi, battito, sonno, SpO₂, allenamenti, calorie.{'\n'}
          3. Apri Zepp ogni tanto: sincronizza l’orologio e invia i dati a Health Connect.{'\n'}
          4. Torna qui e scorri verso il basso per aggiornare.
        </Text>
      </Card>

      <Text style={[text.muted, { textAlign: 'center', marginVertical: 12 }]}>
        Le analisi sono indicative e non sostituiscono il parere di un medico.
      </Text>
    </View>
  );
}
