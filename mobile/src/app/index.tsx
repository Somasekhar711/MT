import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { API_URL } from '@/config/env';

type HealthState =
  | { status: 'checking' }
  | { status: 'ok'; db: string; latencyMs: number }
  | { status: 'error'; message: string };

async function fetchHealth(externalSignal?: AbortSignal): Promise<HealthState> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort);
  const start = Date.now();

  try {
    const res = await fetch(`${API_URL}/api/v1/health/ready`, {
      signal: controller.signal,
    });
    const body = (await res.json()) as { status?: string; db?: string };
    const latencyMs = Date.now() - start;

    if (!res.ok) {
      return { status: 'error', message: `HTTP ${res.status} (db: ${body.db ?? 'unknown'})` };
    }

    return { status: 'ok', db: body.db ?? 'up', latencyMs };
  } catch (err) {
    const message =
      err instanceof Error && err.name === 'AbortError'
        ? 'Timed out — check Wi-Fi or Windows Firewall (port 5000)'
        : err instanceof Error
          ? err.message
          : 'Unable to reach server';
    return { status: 'error', message };
  } finally {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

export default function HomeScreen() {
  const [health, setHealth] = useState<HealthState>({ status: 'checking' });

  const handleRetry = useCallback(async () => {
    setHealth({ status: 'checking' });
    setHealth(await fetchHealth());
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    void fetchHealth(controller.signal).then((result) => {
      if (!cancelled) {
        setHealth(result);
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <Text style={styles.title}>MediTrack</Text>
      <Text style={styles.subtitle}>{API_URL}</Text>

      <View style={styles.card}>
        {health.status === 'checking' && (
          <>
            <ActivityIndicator size="small" color="#0f766e" />
            <Text style={styles.statusText}>Checking server...</Text>
          </>
        )}

        {health.status === 'ok' && (
          <>
            <Text style={styles.ok}>Server OK · DB {health.db}</Text>
            <Text style={styles.meta}>{health.latencyMs} ms</Text>
          </>
        )}

        {health.status === 'error' && (
          <>
            <Text style={styles.err}>Server Unreachable</Text>
            <Text style={styles.meta}>{health.message}</Text>
          </>
        )}
      </View>

      <Pressable style={styles.button} onPress={() => void handleRetry()}>
        <Text style={styles.buttonText}>Retry Check</Text>
      </Pressable>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 16,
    backgroundColor: '#f8fafc',
  },
  title: { fontSize: 28, fontWeight: '700', color: '#0f172a' },
  subtitle: { fontSize: 13, color: '#64748b' },
  card: {
    width: '100%',
    padding: 20,
    borderRadius: 12,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    gap: 8,
  },
  statusText: { fontSize: 15, color: '#334155' },
  ok: { fontSize: 16, fontWeight: '700', color: '#0f766e' },
  err: { fontSize: 16, fontWeight: '700', color: '#dc2626' },
  meta: { fontSize: 13, color: '#64748b', textAlign: 'center' },
  button: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: '#0f766e',
  },
  buttonText: { color: '#ffffff', fontWeight: '600', fontSize: 15 },
});
