import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { Colors, FontFamily, Radius, V101Images } from '../../src/components/theme';

export default function SignedOutScreen() {
  return (
    <View style={styles.page}>
      <Image source={V101Images.ceLogo} style={styles.logo} resizeMode="contain" />
      <Text style={styles.brand}>Clear Energy · Grid</Text>
      <Text style={styles.title}>You are signed out</Text>
      <Text style={styles.sub}>
        Your session was closed safely. Local offline drafts stay encrypted on this device until you sign back in.
      </Text>
      <Pressable style={styles.btn} onPress={() => router.replace('/(auth)/login')}>
        <Feather name="log-in" size={16} color="#FFFFFF" />
        <Text style={styles.btnText}>Sign in again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: Colors.creamWarm,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  logo: {
    width: 140,
    height: 48,
    marginBottom: 8,
  },
  brand: {
    fontFamily: FontFamily.serifBold,
    fontSize: 22,
    color: Colors.primary,
    marginBottom: 18,
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: 18,
    color: Colors.text,
    marginBottom: 8,
  },
  sub: {
    fontFamily: FontFamily.regular,
    fontSize: 13.5,
    color: Colors.textMuted,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    borderRadius: Radius.pill,
    paddingHorizontal: 22,
    paddingVertical: 13,
  },
  btnText: {
    fontFamily: FontFamily.semibold,
    fontSize: 14.5,
    color: '#FFFFFF',
  },
});
