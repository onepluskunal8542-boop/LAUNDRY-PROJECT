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
  // Payments may carry a UPI transaction reference; the body stays minimal when unset.
  assert.match(api, /transactionReference\?: string \| null/);
  assert.match(api, /body\.transaction_reference = transactionReference/, 'reference must reach the API');
  assert.match(api, /const body: Record<string, unknown> = \{ amount, method \};/);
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
  // The payment window must show which QR is in use.
  assert.match(read('app/(app)/pay/[id].tsx'), /source === 'uploaded'/);
});

test('payment window offers CASH and UPI with quick-fill amounts and confirmations', () => {
  const pay = read('app/(app)/pay/[id].tsx');
  assert.match(pay, /QUICK_AMOUNTS/);
  assert.match(pay, /CONFIRM CASH RECEIVED/);
  assert.match(pay, /VERIFY PAYMENT RECEIVED/);
  assert.match(pay, /SCAN THE QR CODE TO COMPLETE YOUR PAYMENT/);
  assert.match(pay, /UPI QR code has not been configured\. Please contact the shop owner\./);
  assert.match(pay, /UPI reference \/ last 4 digits \(optional\)/);
  assert.match(pay, /ConfirmDialog/);
  assert.match(pay, /getUpiQrDataUri/);
  // One idempotency key per attempt so a double tap cannot record two payments.
  assert.match(pay, /idempotencyRef/);
  // Closing is only offered once the balance is settled, on the payment window too.
  assert.match(pay, /Close order & mark as delivered/);
});

test('order screen routes money work to the payment window and shares both templates', () => {
  const screen = read('app/(app)/order/[id].tsx');
  assert.match(screen, /router\.push\(`\/\(app\)\/pay\/\$\{orderId\}`\)/);
  assert.match(screen, /Share delivery confirmation on WhatsApp/);
  const api = read('services/api.ts');
  assert.match(api, /getReceipt\(orderId: string, template/);
  assert.match(api, /\?template=\$\{template\}/);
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


test('home, settings and the payment window respect the server-decided role', () => {
  const home = read('app/(app)/(tabs)/home.tsx');
  assert.match(home, /useSession/);
  assert.match(home, /DeveloperHome/);
  assert.match(home, /EmployeeHome/);
  // The owner dashboard query must not even run for a non-owner.
  assert.match(home, /enabled: isOwner/);

  const settings = read('app/(app)/(tabs)/settings.tsx');
  assert.match(settings, /canManageSettings/);
  assert.match(settings, /session\.isDeveloper/);

  const pay = read('app/(app)/pay/[id].tsx');
  assert.match(pay, /PERM\.verifyUpi/);
  assert.match(pay, /disabled=\{paymentMutation\.isPending \|\| upiNotConfigured \|\| !canVerifyUpi\}/);

  const employeeHome = read('components/EmployeeHome.tsx');
  // No money aggregates for employees.
  assert.ok(!/collected_today|getDashboard/.test(employeeHome));
});

test('developer screens exist and are registered in the app stack', () => {
  const layout = read('app/(app)/_layout.tsx');
  for (const route of ['dev/accounts', 'dev/monitoring', 'dev/shop/[id]']) {
    assert.match(layout, new RegExp(route.replace(/[/[]/g, (m) => '\\' + m)));
  }
  const accounts = read('app/(app)/dev/accounts.tsx');
  assert.match(accounts, /createDevAccount/);
  assert.match(accounts, /updateDevAccount/);
  assert.match(accounts, /Suspend access/);
});

test('the session hook mirrors permissions but never stores a role locally', () => {
  const hook = read('hooks/useSession.ts');
  assert.match(hook, /getMe/);
  assert.match(hook, /permissions/);
  // Role must never be read from storage/params.
  assert.ok(!/AsyncStorage|SecureStore|localStorage/.test(hook));
});
