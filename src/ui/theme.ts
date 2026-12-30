export const colors = {
  bg: '#0E1116',
  card: '#171B22',
  cardAlt: '#1F2530',
  border: '#2A313D',
  text: '#E8ECF2',
  muted: '#8B95A5',
  accent: '#4FC3F7',
  steps: '#66BB6A',
  heart: '#EF5350',
  sleep: '#7E57C2',
  deep: '#4527A0',
  light: '#9575CD',
  rem: '#4FC3F7',
  awake: '#FFB74D',
  good: '#66BB6A',
  warn: '#FFB74D',
  info: '#4FC3F7',
};

export function scoreColor(score: number | null): string {
  if (score === null) return colors.muted;
  if (score >= 80) return colors.good;
  if (score >= 65) return '#C0CA33';
  if (score >= 50) return colors.warn;
  return colors.heart;
}
