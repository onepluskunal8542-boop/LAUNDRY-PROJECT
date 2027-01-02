import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative: string) => readFileSync(join(ROOT, relative), 'utf8');

test('api client exposes the UPI QR endpoints and optional payment note', () => {
  const api = read('services/api.ts');
  assert.match(api, /\/orders\/\$\{orderId\}\/upi-qr/);
  assert.match(api, /\/orders\/\$\{orderId\}\/upi-link/);
  assert.match(api, /note\?: string \| null/);
  assert.match(api, /body: note \? \{ amount, method, note \} : \{ amount, method \}/);
});

test('settings can upload the owner\'s own UPI QR image', () => {
  const api = read('services/api.ts');
  const card = read('components/UpiQrCard.tsx');
  assert.match(api, /\/settings\/upi-qr-image/);
  assert.match(api, /uploadUpiQrImage/);
  assert.match(api, /deleteUpiQrImage/);
  // The picker must be imported lazily so an older installed APK does not crash.
  assert.match(card, /await import\('expo-image-picker'\)/);
  assert.match(card, /launchImageLibraryAsync/);
  assert.match(card, /Remove uploaded QR/);
  // The order screen must respect which QR is in use.
  assert.match(read('app/(app)/order/[id].tsx'), /source === 'uploaded'/);
});

test('order screen offers quick-fill amounts, a note field and a close confirmation', () => {
  const screen = read('app/(app)/order/[id].tsx');
  assert.match(screen, /QUICK_AMOUNTS/);
  assert.match(screen, /Note \(optional\)/);
  assert.match(screen, /ConfirmDialog/);
  assert.match(screen, /getUpiQrDataUri/);
  // Closing is only possible once the balance is settled.
  assert.match(screen, /disabled=\{!settled\}/);
});

test('navigation is limited to Home, Orders and Settings', () => {
  const tabs = read('app/(app)/(tabs)/_layout.tsx');
  const names = [...tabs.matchAll(/name="([a-z-]+)"/g)].map((match) => match[1]);
  assert.deepEqual(names, ['home', 'orders', 'settings']);
});

test('theme keeps the locked palette and a >=52px primary touch height', () => {
  const theme = read('constants/theme.ts');
  for (const hex of ['#173F35', '#102E27', '#F7F5EF', '#C6A66B', '#252B29', '#68736D', '#25835A', '#B66B38', '#C44B4B']) {
    assert.match(theme.toLowerCase(), new RegExp(hex.toLowerCase()));
  }
  assert.match(theme, /minHeight: 52/);
  assert.match(theme, /Inter_400Regular/);
  assert.match(theme, /Inter_700Bold/);
});

test('amounts use the Indian lakh grouping formatter everywhere', () => {
  const orderRow = read('components/OrderRow.tsx');
  const home = read('app/(app)/(tabs)/home.tsx');
  for (const source of [orderRow, home]) {
    assert.match(source, /formatINR/);
    assert.doesNotMatch(source, /toLocaleString\('en-IN', \{ style: 'currency'/);
  }
});
