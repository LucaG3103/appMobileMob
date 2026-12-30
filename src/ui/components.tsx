import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { colors } from './theme';

export function Card({ title, right, children, style }: { title?: string; right?: ReactNode; children: ReactNode; style?: ViewStyle }) {
  return (
    <View style={[styles.card, style]}>
      {title ? (
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>{title}</Text>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

export function Stat({ label, value, unit, color }: { label: string; value: string; unit?: string; color?: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={[styles.statValue, color ? { color } : null]}>
        {value}
        {unit ? <Text style={styles.statUnit}> {unit}</Text> : null}
      </Text>
    </View>
  );
}

export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

export function Button({ title, onPress, kind = 'primary' }: { title: string; onPress: () => void; kind?: 'primary' | 'ghost' }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.button, kind === 'ghost' && styles.buttonGhost, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.buttonText, kind === 'ghost' && { color: colors.accent }]}>{title}</Text>
    </Pressable>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.segmented}>
      {options.map((o) => (
        <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={[styles.segment, o.value === value && styles.segmentOn]}>
          <Text style={[styles.segmentText, o.value === value && { color: colors.bg }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Simple vertical bar chart. `null` values are drawn as an empty slot. */
export function BarChart({
  values,
  labels,
  color,
  height = 120,
  goal,
  formatMax,
  labelEvery,
  fromZero = true,
}: {
  values: (number | null)[];
  labels?: string[];
  color: string;
  height?: number;
  goal?: number;
  formatMax?: (v: number) => string;
  labelEvery?: number;
  /** false: the bars start near the lowest value, so small changes are visible. */
  fromZero?: boolean;
}) {
  const nums = values.filter((v): v is number => v !== null);
  const max = Math.max(goal ?? 0, ...nums, 1);
  const min = fromZero || nums.length === 0 ? 0 : Math.max(0, Math.floor(Math.min(...nums) - (Math.max(...nums) - Math.min(...nums)) * 0.5 - 2));
  const showEvery = labelEvery ?? (labels ? Math.ceil(labels.length / 7) : 1);
  return (
    <View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end' }}>
        {goal ? <View style={[styles.goalLine, { bottom: ((goal - min) / (max - min)) * height }]} /> : null}
        {values.map((v, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }}>
            {v !== null ? (
              <View
                style={{
                  width: '70%',
                  height: Math.max(2, ((v - min) / (max - min)) * height),
                  backgroundColor: color,
                  opacity: goal && v < goal ? 0.55 : 1,
                  borderTopLeftRadius: 3,
                  borderTopRightRadius: 3,
                }}
              />
            ) : null}
          </View>
        ))}
      </View>
      {labels ? (
        <View style={{ height: 14, marginTop: 4 }}>
          {labels.map((l, i) =>
            l && i % showEvery === 0 ? (
              <Text
                key={i}
                style={[styles.axis, { position: 'absolute', left: `${(i / labels.length) * 100}%`, width: 30, textAlign: 'left' }]}
                numberOfLines={1}
              >
                {l}
              </Text>
            ) : null,
          )}
        </View>
      ) : null}
      {formatMax && nums.length ? <Text style={styles.axisRight}>max {formatMax(Math.max(...nums))}</Text> : null}
    </View>
  );
}

/** Horizontal stacked bar, used for sleep stages. */
export function StackBar({ parts }: { parts: { value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <View style={styles.stack}>
      {parts.map((p, i) => (p.value > 0 ? <View key={i} style={{ flex: p.value / total, backgroundColor: p.color }} /> : null))}
    </View>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
      {items.map((it) => (
        <View key={it.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: it.color }} />
          <Text style={styles.axis}>{it.label}</Text>
        </View>
      ))}
    </View>
  );
}

export const text = StyleSheet.create({
  h1: { color: colors.text, fontSize: 26, fontWeight: '700' },
  body: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
});

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardTitle: { color: colors.muted, fontSize: 13, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 },
  stat: { width: '50%', paddingHorizontal: 6, paddingVertical: 6 },
  statLabel: { color: colors.muted, fontSize: 12 },
  statValue: { color: colors.text, fontSize: 22, fontWeight: '700', marginTop: 2 },
  statUnit: { color: colors.muted, fontSize: 13, fontWeight: '400' },
  button: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center', marginTop: 8 },
  buttonGhost: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.accent },
  buttonText: { color: colors.bg, fontWeight: '700', fontSize: 15 },
  segmented: { flexDirection: 'row', backgroundColor: colors.cardAlt, borderRadius: 10, padding: 3 },
  segment: { paddingVertical: 5, paddingHorizontal: 12, borderRadius: 8 },
  segmentOn: { backgroundColor: colors.accent },
  segmentText: { color: colors.muted, fontSize: 13, fontWeight: '600' },
  goalLine: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: colors.muted, opacity: 0.5 },
  axis: { color: colors.muted, fontSize: 10, textAlign: 'center' },
  axisRight: { color: colors.muted, fontSize: 10, textAlign: 'right', marginTop: 2 },
  stack: { flexDirection: 'row', height: 18, borderRadius: 9, overflow: 'hidden', backgroundColor: colors.cardAlt },
});
