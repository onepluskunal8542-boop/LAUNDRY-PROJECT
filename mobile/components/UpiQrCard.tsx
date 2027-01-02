import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Platform, StyleSheet, Text, View } from 'react-native';
import type * as ImagePickerModule from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Banner } from '@/components/StateViews';
import { colors, fonts, radius, spacing, typography } from '@/constants/theme';
import { deleteUpiQrImage, getShopUpiQrDataUri, uploadUpiQrImage } from '@/services/api';
import type { ShopSettings } from '@/types';

type Tone = 'success' | 'error' | 'info';

/**
 * Lets the owner use the QR image their bank / UPI app already gave them, instead of
 * (or in addition to) the UPI ID that LaundryDesk turns into a per-order QR.
 */
export function UpiQrCard({ settings }: { settings: ShopSettings }) {
  const queryClient = useQueryClient();
  const [banner, setBanner] = useState<{ tone: Tone; message: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [picking, setPicking] = useState(false);

  const uploaded = Boolean(settings.has_upi_qr_image);
  const preview = useQuery({
    queryKey: ['shop-upi-qr', settings.updated_at],
    queryFn: getShopUpiQrDataUri,
    enabled: uploaded,
    retry: false,
    staleTime: 30_000,
  });

  const refresh = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['me'] });
    void queryClient.invalidateQueries({ queryKey: ['shop-upi-qr'] });
    void queryClient.invalidateQueries({ queryKey: ['upi-qr'] });
    void queryClient.invalidateQueries({ queryKey: ['upi-link'] });
  }, [queryClient]);

  const upload = useMutation({
    mutationFn: async ({ base64, mime }: { base64: string; mime: string }) => uploadUpiQrImage(base64, mime),
    onSuccess: () => {
      setBanner({ tone: 'success', message: 'Your QR image is saved. It now shows on every open order.' });
      refresh();
    },
    onError: (error: Error) => setBanner({ tone: 'error', message: error.message }),
  });

  const remove = useMutation({
    mutationFn: deleteUpiQrImage,
    onSuccess: () => {
      setConfirmRemove(false);
      setBanner({
        tone: 'info',
        message: 'Uploaded QR removed. LaundryDesk will generate a QR from your UPI ID again.',
      });
      refresh();
    },
    onError: (error: Error) => {
      setConfirmRemove(false);
      setBanner({ tone: 'error', message: error.message });
    },
  });

  const pickImage = useCallback(async () => {
    setBanner(null);
    setPicking(true);
    try {
      // Loaded lazily on purpose: the photo picker is native. An app installed before this
      // screen existed keeps working (the button explains that an app update is needed).
      let ImagePicker: typeof ImagePickerModule;
      try {
        ImagePicker = await import('expo-image-picker');
      } catch {
        setBanner({
          tone: 'error',
          message: 'QR upload needs the latest LaundryDesk app version. Install the new build and try again.',
        });
        return;
      }
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          setBanner({
            tone: 'error',
            message: 'Photo access is needed to pick your QR image. Allow it in Android settings and try again.',
          });
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
        base64: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        setBanner({ tone: 'error', message: 'That image could not be read. Please try another one.' });
        return;
      }
      const mime = asset.mimeType ?? 'image/jpeg';
      upload.mutate({ base64: asset.base64, mime });
    } catch (error) {
      setBanner({
        tone: 'error',
        message: error instanceof Error ? error.message : 'Could not open the photo library.',
      });
    } finally {
      setPicking(false);
    }
  }, [upload]);

  const busy = picking || upload.isPending;

  return (
    <Card style={styles.card}>
      <Text style={styles.cardTitle}>Your own UPI QR</Text>
      <Text style={styles.helper}>
        Upload the QR image from your bank or UPI app (GPay, PhonePe, Paytm). Customers then scan your code;
        you still record the payment yourself.
      </Text>

      {banner ? <Banner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} /> : null}

      <View style={styles.previewRow}>
        <View style={styles.thumbBox}>
          {uploaded ? (
            preview.data ? (
              <Image source={{ uri: preview.data }} style={styles.thumb} accessibilityLabel="Your uploaded UPI QR" />
            ) : preview.isError ? (
              <Text style={styles.thumbError}>Preview unavailable</Text>
            ) : (
              <ActivityIndicator color={colors.primary} />
            )
          ) : (
            <Text style={styles.thumbEmpty}>No upload</Text>
          )}
        </View>
        <View style={styles.previewSide}>
          <Text style={styles.stateLabel}>{uploaded ? 'USING YOUR QR IMAGE' : 'USING YOUR UPI ID'}</Text>
          <Text style={styles.stateHint}>
            {uploaded
              ? 'Orders show your uploaded image. The amount is displayed next to it.'
              : settings.upi_id
                ? `Orders show a QR generated for each balance · ${settings.upi_id}`
                : 'Add a UPI ID below, or upload your QR image here.'}
          </Text>
        </View>
      </View>

      <Button
        label={uploaded ? 'Replace QR image' : 'Upload QR image'}
        variant="secondary"
        onPress={() => void pickImage()}
        loading={busy}
        disabled={busy || remove.isPending}
      />
      {uploaded ? (
        <Button
          label="Remove uploaded QR"
          variant="ghost"
          onPress={() => setConfirmRemove(true)}
          disabled={busy}
          style={styles.removeButton}
        />
      ) : null}
      <Text style={styles.footnote}>PNG or JPEG · up to 700 KB · stored for this shop only.</Text>

      <ConfirmDialog
        visible={confirmRemove}
        title="Remove your QR image?"
        message="Orders will go back to a QR generated from your UPI ID. Nothing else changes."
        confirmLabel="Remove"
        tone="danger"
        busy={remove.isPending}
        onCancel={() => setConfirmRemove(false)}
        onConfirm={() => remove.mutate()}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginBottom: spacing.lg, gap: spacing.sm },
  cardTitle: { ...typography.subtitle, color: colors.text },
  helper: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  previewRow: { flexDirection: 'row', gap: spacing.md, alignItems: 'center', marginBottom: spacing.sm },
  thumbBox: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumb: { width: '100%', height: '100%' },
  thumbEmpty: { ...typography.caption, color: colors.textMuted, textAlign: 'center', paddingHorizontal: 4 },
  thumbError: { ...typography.caption, color: colors.danger, textAlign: 'center', paddingHorizontal: 4 },
  previewSide: { flex: 1, gap: 2 },
  stateLabel: { fontFamily: fonts.bold, fontSize: 11, letterSpacing: 1.1, color: colors.textMuted },
  stateHint: { ...typography.caption, color: colors.textMuted },
  removeButton: { marginTop: spacing.xs },
  footnote: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },
});
