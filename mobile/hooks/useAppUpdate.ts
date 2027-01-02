import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Updates from 'expo-updates';

/**
 * Background over-the-air update check (Android/iOS only).
 *
 * The app is installed once; JavaScript and asset changes are then delivered
 * through an EAS Update channel and applied on restart — no reinstall and no
 * Play Store round-trip. Native changes (new modules, permissions, SDK bumps)
 * still require a new binary, which is why runtimeVersion is tied to appVersion.
 */
export function useAppUpdate() {
  const [updateReady, setUpdateReady] = useState(false);
  const [isApplying, setIsApplying] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' || !Updates.isEnabled) return;
    let active = true;
    const run = async () => {
      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable || !active) return;
        await Updates.fetchUpdateAsync();
        if (active) setUpdateReady(true);
      } catch {
        // Update checks must never block or alarm the shop owner.
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, []);

  const applyUpdate = useCallback(async () => {
    setIsApplying(true);
    try {
      await Updates.reloadAsync();
    } catch {
      setIsApplying(false);
    }
  }, []);

  return { updateReady, isApplying, applyUpdate };
}
