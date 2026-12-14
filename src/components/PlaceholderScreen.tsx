import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize, Spacing } from './theme';

type Props = {
  title: string;
  description?: string;
};

export function PlaceholderScreen({ title, description }: Props) {
  return (
    <View style={styles.container}>
      <View style={styles.iconWrap}>
        <View style={styles.iconBox} />
      </View>
      <Text style={styles.title}>{title}</Text>
      <Text style={styles.description}>
        {description ?? 'This module is coming in a future release.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.xl,
  },
  iconWrap: { marginBottom: Spacing.lg },
  iconBox: {
    width: 56,
    height: 56,
    borderRadius: 14,
    backgroundColor: Colors.primarySoft,
    borderWidth: 1.5,
    borderColor: Colors.borderSoft,
  },
  title: {
    color: Colors.primaryDark,
    fontSize: FontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  description: {
    color: Colors.textMuted,
    fontSize: FontSize.base,
    textAlign: 'center',
    lineHeight: 22,
  },
});
