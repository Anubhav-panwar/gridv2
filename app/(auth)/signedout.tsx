import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';

export default function SignedOutScreen() {
  return (
    <View style={styles.page}>
      <View style={styles.card}>
        <View style={styles.logoWrap}>
          <Image source={V101Images.gridAppIcon} style={styles.logo} resizeMode="cover" />
        </View>
        <Text style={styles.brand}>CLEAR ENERGY · GRID V101</Text>
        <Text style={styles.title}>You are signed out</Text>
        <Text style={styles.sub}>
          Your session was closed safely. Local offline drafts stay encrypted on this device until you sign back in.
        </Text>
        <Pressable style={styles.btn} onPress={() => router.replace('/(auth)/login')}>
          <Feather name="log-in" size={16} color="#FFFFFF" />
          <Text style={styles.btnText}>Sign in again</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    backgroundColor: Colors.cream,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  logoWrap: {
    width: 72,
    height: 72,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 14,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  brand: {
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    letterSpacing: 1.1,
    color: Colors.primary,
    marginBottom: 8,
  },
  title: {
    fontFamily: FontFamily.extraBold,
    fontSize: 22,
    letterSpacing: -0.3,
    color: Colors.text,
    marginBottom: 8,
  },
  sub: {
    fontFamily: FontFamily.regular,
    fontSize: 13.5,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 22,
  },
  btn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  btnText: {
    fontFamily: FontFamily.bold,
    fontSize: 15,
    color: '#FFFFFF',
  },
});
