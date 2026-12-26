import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useAuthStore } from '../../src/auth/store';
import { mapZohoErrorMessage, parseZohoCallbackUrl } from '../../src/services/auth';

function firstParam(val?: string | string[]): string | undefined {
  if (Array.isArray(val)) return val[0]?.trim() || undefined;
  return typeof val === 'string' && val.trim() ? val.trim() : undefined;
}

/**
 * Deep-link callback route: gridv2://auth/callback?ticket=...
 *
 * Exchanges the one-time ticket for a Bearer + CSRF session and redirects
 * into the main app. Idempotent across deep-link hydration and ASWebAuthenticationSession.
 */
export default function AuthCallback() {
  const router = useRouter();
  const params = useLocalSearchParams<{ ticket?: string | string[]; error?: string | string[]; domain?: string | string[] }>();
  const { user, isLoading, signInWithZohoTicket } = useAuthStore();
  const [errorMsg, setErrorMsg] = useState('');
  const [initialUrlChecked, setInitialUrlChecked] = useState(false);
  const [urlTicket, setUrlTicket] = useState<string | undefined>();
  const [urlError, setUrlError] = useState<string | undefined>();
  const [urlDomain, setUrlDomain] = useState<string | undefined>();
  const handledTicketRef = useRef<string | null>(null);

  const ticket = firstParam(params.ticket) || urlTicket;
  const error = firstParam(params.error) || urlError;
  const domain = firstParam(params.domain) || urlDomain;

  useEffect(() => {
    let active = true;
    Linking.getInitialURL()
      .then(initialUrl => {
        if (!active || !initialUrl) return;
        const parsed = parseZohoCallbackUrl(initialUrl);
        if (parsed.isCallback) {
          if (parsed.ticket) setUrlTicket(parsed.ticket);
          if (parsed.error) setUrlError(parsed.error);
          if (parsed.domain) setUrlDomain(parsed.domain);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setInitialUrlChecked(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    let redirectTimer: ReturnType<typeof setTimeout> | undefined;

    if (user && !isLoading) {
      router.replace('/(app)');
      return;
    }

    if (error) {
      setErrorMsg(mapZohoErrorMessage(error, domain || 'clearenergy.ai'));
      redirectTimer = setTimeout(() => {
        if (mounted) router.replace('/(auth)/login');
      }, 2500);
      return () => {
        mounted = false;
        if (redirectTimer) clearTimeout(redirectTimer);
      };
    }

    if (!ticket) {
      if (!initialUrlChecked) {
        return () => {
          mounted = false;
        };
      }
      // Give Expo Router a short window for search params to hydrate on cold/warm deep links.
      redirectTimer = setTimeout(() => {
        if (!mounted) return;
        setErrorMsg('No ticket received. Please try again.');
        redirectTimer = setTimeout(() => {
          if (mounted) router.replace('/(auth)/login');
        }, 2000);
      }, 350);
      return () => {
        mounted = false;
        if (redirectTimer) clearTimeout(redirectTimer);
      };
    }

    if (handledTicketRef.current === ticket) {
      return () => {
        mounted = false;
      };
    }
    handledTicketRef.current = ticket;

    signInWithZohoTicket(ticket)
      .then(() => {
        if (mounted) router.replace('/(app)');
      })
      .catch(() => {
        if (!mounted) return;
        setErrorMsg('Sign-in failed. Please try again.');
        redirectTimer = setTimeout(() => {
          if (mounted) router.replace('/(auth)/login');
        }, 2500);
      });

    return () => {
      mounted = false;
      if (redirectTimer) clearTimeout(redirectTimer);
    };
  }, [ticket, error, domain, initialUrlChecked, user, isLoading, signInWithZohoTicket, router]);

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
