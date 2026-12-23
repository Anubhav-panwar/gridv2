import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';

/**
 * Deep-link callback route: gridv2://auth/callback?ticket=...
 *
 * Android opens this route directly when the Custom Tab navigates to the
 * gridv2:// scheme. We exchange the one-time ticket for a session and
 * redirect to the main app.
 */
export default function AuthCallback() {
  const router = useRouter();
  const { ticket, error } = useLocalSearchParams<{ ticket?: string; error?: string }>();
  const { signInWithZohoTicket } = useAuthStore();
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (error) {
      const msg =
        error === 'cancelled' ? 'Sign-in was cancelled.' :
        error === 'wrong_domain' ? 'Your account domain is not allowed.' :
        error === 'not_added' ? 'Your account has not been added to this workspace.' :
        error === 'turned_off' ? 'Your Grid access is turned off. Contact your administrator.' :
        error === 'unverified' ? 'Your Zoho email is not verified or organization membership could not be verified.' :
        error === 'expired' ? 'Sign-in session expired. Please try again.' :
        'Zoho sign-in failed. Please try again.';
      setErrorMsg(msg);
      setTimeout(() => router.replace('/(auth)/login'), 2500);
      return;
    }

    if (!ticket) {
      setErrorMsg('No ticket received. Please try again.');
      setTimeout(() => router.replace('/(auth)/login'), 2500);
      return;
    }

    signInWithZohoTicket(ticket)
      .then(() => router.replace('/(app)'))
      .catch(() => {
        setErrorMsg('Sign-in failed. Please try again.');
        setTimeout(() => router.replace('/(auth)/login'), 2500);
      });
  }, [ticket, error]);

  return (
    <View style={styles.container}>
      {errorMsg ? (
        <>
          <Text style={styles.errorIcon}>✕</Text>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <Text style={styles.sub}>Returning to login…</Text>
        </>
      ) : (
        <>
          <ActivityIndicator size="large" color="#1B5E3F" />
          <Text style={styles.label}>Signing you in…</Text>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F3EA',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
    padding: 32,
  },
  label: {
    color: '#1B5E3F',
    fontSize: 16,
    fontWeight: '600',
  },
  errorIcon: {
    fontSize: 40,
    color: '#C8183A',
  },
  errorText: {
    color: '#C8183A',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  sub: {
    color: '#6B746F',
    fontSize: 13,
    textAlign: 'center',
  },
});
