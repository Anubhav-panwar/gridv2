import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';

export default function ForgotPasswordScreen() {
  return (
    <View style={styles.page}>
      <View style={styles.accentBar} />
      <View style={styles.content}>
        <View style={styles.logoCard}>
          <Image source={V101Images.ceLogo} style={styles.logo} resizeMode="contain" />
        </View>
        <Text style={styles.heading}>Sign in with Zoho</Text>
        <Text style={styles.sub}>
          Password sign-in and password reset are disabled. Use your @clearenergy.ai Zoho account to access Grid V2.
        </Text>
        <Pressable
          style={styles.button}
          onPress={() => router.replace('/(auth)/login')}
          accessibilityRole="button"
          accessibilityLabel="Back to Sign in"
        >
          <Text style={styles.buttonText}>Back to Sign in</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: Colors.background },
  accentBar: { height: 4, backgroundColor: Colors.primary },
  content: { flex: 1, paddingHorizontal: 28, justifyContent: 'center', alignItems: 'center' },
  logoCard: {
    width: 120,
    height: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5DDD0',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 6,
    marginBottom: 20,
  },
  logo: { width: 100, height: 30 },
  heading: { fontFamily: FontFamily.serifBold, fontSize: 28, color: Colors.text, marginBottom: 8, textAlign: 'center' },
  sub: { fontFamily: FontFamily.regular, fontSize: 14, color: Colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  button: {
    width: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { fontFamily: FontFamily.bold, fontSize: 15, color: '#FFFFFF' },
});
