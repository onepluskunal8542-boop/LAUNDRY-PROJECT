import React, { useEffect, useState } from 'react';
import { Platform, Share, StyleSheet, Text, View } from 'react-native';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { colors, spacing, typography } from '@/constants/theme';
import { clearErrors, formatErrorsForSharing, readErrors, subscribeErrors } from '@/utils/errorLog';

function runtimeLabel(): string {
  const value = Updates.runtimeVersion;
  return typeof value === 'string' && value.length > 0 ? value : 'n/a (web)';
}

function updateLabel(): string {
  if (typeof Updates.updateId === 'string' && Updates.updateId.length > 0) return Updates.updateId;
  return 'built-in bundle';
}

/** Read-only support panel: version, update channel, and the last errors this session. */
export function DiagnosticsCard() {
  const [errors, setErrors] = useState(readErrors());

  useEffect(() => subscribeErrors(() => setErrors(readErrors())), []);

  const share = async () => {
    const header = [
      'LaundryDesk diagnostics',
      `App version: ${Constants.expoConfig?.version ?? 'unknown'}`,
      `Runtime: ${runtimeLabel()}`,
      `Update: ${updateLabel()}`,
      `Channel: ${Updates.channel ?? 'n/a'}`,
      `Platform: ${Platform.OS}`,
    ].join('\n');
    try {
      await Share.share({ message: formatErrorsForSharing(header) });
    } catch {
      /* sharing is optional */
    }
  };

  return (
    <Card style={styles.card}>
      <Text style={styles.cardTitle}>Diagnostics</Text>
      <View style={styles.row}>
        <Text style={styles.label}>App version</Text>
        <Text style={styles.value}>{Constants.expoConfig?.version ?? 'unknown'}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Runtime</Text>
        <Text style={styles.value}>{runtimeLabel()}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Update</Text>
        <Text style={styles.value} numberOfLines={1}>
          {updateLabel()}
        </Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Errors this session</Text>
        <Text style={styles.value}>{errors.length}</Text>
      </View>

      {errors.length > 0 ? (
        <View style={styles.list}>
          {errors.slice(0, 5).map((entry, index) => (
            <Text key={`${entry.at}-${index}`} style={styles.errorLine} numberOfLines={2}>
              {entry.scope} · {entry.message}
            </Text>
          ))}
        </View>
      ) : (
        <Text style={styles.hint}>No errors recorded. Nothing to fix.</Text>
      )}

      <Button label="Share diagnostics" variant="secondary" onPress={() => void share()} />
      {errors.length > 0 ? (
        <Button label="Clear list" variant="ghost" onPress={() => clearErrors()} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.lg, gap: spacing.xs },
  cardTitle: { ...typography.subtitle, color: colors.text, marginBottom: spacing.sm },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingVertical: 3 },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.caption, color: colors.text, flexShrink: 1, textAlign: 'right' },
  list: { marginTop: spacing.sm, gap: 2 },
  errorLine: { ...typography.caption, color: colors.danger },
  hint: { ...typography.caption, color: colors.textMuted, marginVertical: spacing.sm },
});
