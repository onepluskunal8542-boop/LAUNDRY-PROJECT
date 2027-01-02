import { Linking } from 'react-native';

/**
 * Opens WhatsApp click-to-chat with a server-built receipt.
 * The app never claims the message was delivered or even sent — the owner sends it
 * manually and the app only records "receipt marked sent" when they confirm.
 */
export async function openWhatsApp(url: string): Promise<{ ok: boolean; message?: string }> {
  try {
    const supported = await Linking.canOpenURL(url);
    if (!supported) {
      return { ok: false, message: 'WhatsApp is not installed on this phone. Send the receipt manually.' };
    }
    await Linking.openURL(url);
    return { ok: true };
  } catch {
    return { ok: false, message: 'Could not open WhatsApp. Send the receipt manually.' };
  }
}
