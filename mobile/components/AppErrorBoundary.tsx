import React from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Updates from 'expo-updates';
import { Button } from '@/components/Button';
import { colors, fonts, layout, radius, spacing, typography } from '@/constants/theme';
import { recordError } from '@/utils/errorLog';

interface FallbackProps {
  error?: Error;
  retry?: () => void;
}

/**
 * Shown instead of a white screen when a screen throws while rendering.
 * Offers "Try again" (re-render) and "Restart app", and keeps the technical detail
 * collapsible so the owner can read it out to whoever supports them.
 */
export function AppErrorFallback({ error, retry }: FallbackProps) {
  const [showDetail, setShowDetail] = React.useState(false);

  React.useEffect(() => {
    if (error) recordError('render', error);
  }, [error]);

  const restart = React.useCallback(async () => {
    try {
      if (Platform.OS !== 'web' && Updates.isEnabled) {
        await Updates.reloadAsync();
        return;
      }
    } catch {
      /* fall through */
    }
    retry?.();
  }, [retry]);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.mark}>LD</Text>
        <Text style={styles.title}>Something went wrong</Text>
        <Text style={styles.body}>
          Your saved orders are safe — nothing was lost. Tap “Try again”. If the screen stays stuck, restart the app.
        </Text>

        <Button label="Try again" onPress={() => retry?.()} size="large" style={styles.button} />
        <Button label="Restart app" variant="secondary" onPress={() => void restart()} style={styles.button} />

        <Pressable onPress={() => setShowDetail((value) => !value)} accessibilityRole="button" style={styles.detailToggle}>
          <Text style={styles.detailToggleText}>{showDetail ? 'Hide technical details' : 'Show technical details'}</Text>
        </Pressable>
        {showDetail ? (
          <View style={styles.detailBox}>
            <Text style={styles.detailText}>{error ? `${error.name}: ${error.message}` : 'No error detail available.'}</Text>
            <Text style={styles.detailHint}>Settings → Diagnostics can share this with support.</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** Router-level boundary used by expo-router (`export function ErrorBoundary`). */
export function RouteErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  return <AppErrorFallback error={error} retry={retry} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: layout.screenPadding,
  },
  mark: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.gold,
    backgroundColor: colors.primary,
    alignSelf: 'center',
    width: 56,
    height: 56,
    borderRadius: radius.md,
    textAlign: 'center',
    lineHeight: 56,
    overflow: 'hidden',
  },
  title: { ...typography.title, color: colors.text, textAlign: 'center', marginTop: spacing.lg },
  body: { ...typography.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm, marginBottom: spacing.xl },
  button: { marginBottom: spacing.md },
  detailToggle: { alignSelf: 'center', paddingVertical: spacing.md, minHeight: 44, justifyContent: 'center' },
  detailToggleText: { ...typography.caption, color: colors.textMuted, textDecorationLine: 'underline' },
  detailBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  detailText: { ...typography.caption, color: colors.text, fontFamily: fonts.mono },
  detailHint: { ...typography.caption, color: colors.textMuted },
});
