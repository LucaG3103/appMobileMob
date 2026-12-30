import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { buildNights, dateKey } from './src/analysis/analyze';
import { DEFAULT_SETTINGS, type HealthData, type Settings } from './src/analysis/types';
import { askPermissions, fetchHealthData, hasPermissions, healthConnectStatus, type HcStatus } from './src/health/healthConnect';
import { MoreScreen } from './src/screens/MoreScreen';
import { SleepScreen } from './src/screens/SleepScreen';
import { TodayScreen } from './src/screens/TodayScreen';
import { TrendsScreen } from './src/screens/TrendsScreen';
import { loadSettings, saveSettings } from './src/state/settings';
import { Button, Card, text } from './src/ui/components';
import { colors } from './src/ui/theme';

/** 45 days: 30 days of baseline plus two weeks to compare. */
const DAYS = 45;

type Tab = 'today' | 'sleep' | 'trends' | 'more';
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Oggi', icon: '◎' },
  { key: 'sleep', label: 'Sonno', icon: '☾' },
  { key: 'trends', label: 'Tendenze', icon: '▤' },
  { key: 'more', label: 'Altro', icon: '⋯' },
];

type Phase =
  | { kind: 'checking' }
  | { kind: 'unsupported'; status: HcStatus | 'notAndroid' }
  | { kind: 'needsPermission' }
  | { kind: 'ready' };

function Main() {
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<Phase>({ kind: 'checking' });
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [data, setData] = useState<HealthData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('today');

  const check = useCallback(async () => {
    if (Platform.OS === 'ios') {
      setPhase({ kind: 'unsupported', status: 'notAndroid' });
      return;
    }
    try {
      const status = await healthConnectStatus();
      if (status !== 'available') {
        setPhase({ kind: 'unsupported', status });
        return;
      }
      setPhase((await hasPermissions()) ? { kind: 'ready' } : { kind: 'needsPermission' });
    } catch (e) {
      setError(String(e));
      setPhase({ kind: 'needsPermission' });
    }
  }, []);

  const load = useCallback(async (s: Settings) => {
    setRefreshing(true);
    setError(null);
    try {
      setData(await fetchHealthData(DAYS, s.zeppOnly));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadSettings().then(setSettings);
    check();
  }, [check]);

  useEffect(() => {
    if (phase.kind === 'ready') load(settings);
    // reload when the data-source filter changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase.kind, settings.zeppOnly, load]);

  // Refresh when the app comes back to the foreground (e.g. after syncing in Zepp).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      if (phase.kind === 'ready') load(settings);
      else check();
    });
    return () => sub.remove();
  }, [phase.kind, settings, load, check]);

  const updateSettings = (s: Settings) => {
    setSettings(s);
    saveSettings(s);
  };

  const today = dateKey(new Date());
  const nights = useMemo(() => (data ? buildNights(data.sleep, settings.sleepGoalHours) : []), [data, settings.sleepGoalHours]);

  let body: React.ReactNode;
  if (phase.kind === 'checking') {
    body = <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />;
  } else if (phase.kind === 'unsupported') {
    body = (
      <Card title="Health Connect">
        {phase.status === 'notAndroid' ? (
          <Text style={text.body}>Questa app funziona solo su Android, perché legge i dati da Health Connect.</Text>
        ) : (
          <>
            <Text style={text.body}>
              {phase.status === 'needsUpdate'
                ? 'Health Connect va aggiornato.'
                : 'Health Connect non è disponibile su questo telefono. Su Android 9–13 va installato dal Play Store.'}
            </Text>
            <Button
              title="Apri il Play Store"
              onPress={() => Linking.openURL('market://details?id=com.google.android.apps.healthdata')}
            />
          </>
        )}
      </Card>
    );
  } else if (phase.kind === 'needsPermission') {
    body = (
      <Card title="Benvenuto">
        <Text style={text.body}>
          L’app legge i dati che Zepp copia in Health Connect dal tuo Amazfit: passi, battito, sonno, SpO₂, allenamenti.
          I dati restano sul telefono.
        </Text>
        <Text style={[text.muted, { marginTop: 8 }]}>
          Prima, in Zepp: Profilo → Aggiungi account → Health Connect, e attiva tutte le categorie.
        </Text>
        <Button
          title="Consenti l’accesso ai dati"
          onPress={async () => {
            try {
              setPhase((await askPermissions()) ? { kind: 'ready' } : { kind: 'needsPermission' });
            } catch (e) {
              setError(String(e));
            }
          }}
        />
      </Card>
    );
  } else if (!data) {
    body = <ActivityIndicator color={colors.accent} style={{ marginTop: 80 }} />;
  } else if (tab === 'today') {
    body = <TodayScreen data={data} settings={settings} nights={nights} today={today} />;
  } else if (tab === 'sleep') {
    body = <SleepScreen nights={nights} settings={settings} today={today} />;
  } else if (tab === 'trends') {
    body = <TrendsScreen data={data} settings={settings} nights={nights} />;
  } else {
    body = <MoreScreen data={data} settings={settings} today={today} onSettings={updateSettings} />;
  }

  const title = phase.kind === 'ready' ? TABS.find((t) => t.key === tab)!.label : 'Salute Watch';

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          phase.kind === 'ready' ? (
            <RefreshControl refreshing={refreshing} onRefresh={() => load(settings)} tintColor={colors.accent} colors={[colors.accent]} />
          ) : undefined
        }
      >
        <Text style={[text.h1, { marginBottom: 4 }]}>{title}</Text>
        {data && phase.kind === 'ready' ? (
          <Text style={[text.muted, { marginBottom: 12 }]}>
            Aggiornato alle {new Date(data.fetchedAt).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })} · scorri giù
            per aggiornare
          </Text>
        ) : (
          <View style={{ height: 12 }} />
        )}
        {error ? (
          <Card>
            <Text style={[text.body, { color: colors.heart }]}>Errore: {error}</Text>
          </Card>
        ) : null}
        {body}
      </ScrollView>
      {phase.kind === 'ready' ? (
        <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
          {TABS.map((t) => (
            <Pressable key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
              <Text style={[styles.tabIcon, tab === t.key && { color: colors.accent }]}>{t.icon}</Text>
              <Text style={[styles.tabLabel, tab === t.key && { color: colors.accent }]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 16, paddingBottom: 32 },
  tabBar: { flexDirection: 'row', backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center' },
  tabIcon: { color: colors.muted, fontSize: 20 },
  tabLabel: { color: colors.muted, fontSize: 11, marginTop: 2 },
});
