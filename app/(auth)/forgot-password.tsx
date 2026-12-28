import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Colors, FontFamily, V101Images } from '../../src/components/theme';

export default function ForgotPasswordScreen() {
  return (
    <View style={styles.page}>
      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.logoCard}>
            <Image source={V101Images.gridAppIcon} style={styles.logo} resizeMode="cover" />
          </View>
          <Text style={styles.eyebrow}>CLEAR ENERGY · GRID V101</Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  content: { flex: 1, paddingHorizontal: 20, justifyContent: 'center', alignItems: 'center' },
  card: {
    width: '100%',
    backgroundColor: Colors.cream,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
  },
  logoCard: {
    width: 72,
    height: 72,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: Colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  logo: { width: '100%', height: '100%' },
  eyebrow: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 1.1,
    color: Colors.primary,
    marginBottom: 6,
  },
  heading: { fontFamily: FontFamily.extraBold, fontSize: 22, letterSpacing: -0.3, color: Colors.text, marginBottom: 8, textAlign: 'center' },
  sub: { fontFamily: FontFamily.regular, fontSize: 13.5, color: Colors.textMuted, textAlign: 'center', lineHeight: 20, marginBottom: 22 },
  button: {
    width: '100%',
    backgroundColor: Colors.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  buttonText: { fontFamily: FontFamily.bold, fontSize: 15, color: '#FFFFFF' },
});
