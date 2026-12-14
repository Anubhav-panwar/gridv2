import { View, Text, StyleSheet } from 'react-native';
import { Colors, FontSize, Radius, Spacing } from './theme';

type Props = {
  label: string;
  value: number;
  accent?: string;
  note?: string;
};

export function SummaryCard({ label, value, accent = Colors.primary, note }: Props) {
  return (
    <View style={[styles.card, { borderTopColor: accent }]}>
      <Text style={[styles.value, { color: accent }]}>{value}</Text>
      <Text style={styles.label}>{label}</Text>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    backgroundColor: Colors.surface,
    borderRadius: Radius.md,
    borderTopWidth: 3,
    padding: Spacing.md,
    gap: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: Colors.border,
  },
  value: {
    fontSize: FontSize.xxl,
    fontWeight: '700',
    lineHeight: 32,
  },
  label: {
    fontSize: FontSize.xs,
    color: Colors.textMuted,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  note: {
    fontSize: FontSize.xs,
    color: Colors.textLight,
    marginTop: 2,
  },
});
