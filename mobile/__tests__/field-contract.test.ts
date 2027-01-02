import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

/**
 * Regression guard.
 *
 * React Native's TextInput reports typing through `onChangeText` (plain string).
 * react-hook-form's Controller `field.onChange` expects a DOM-style event, so binding
 * only `{...field}` leaves controlled inputs permanently empty on Android/iOS —
 * the owner could not type an email or password. This test fails if the native
 * handler is ever dropped again.
 */
test('controlled Field binds onChangeText for native typing', () => {
  const source = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'components', 'Field.tsx'), 'utf8');
  assert.match(source, /onChangeText=\{\(text\) => field\.onChange\(text\)\}/, 'Field must wire onChangeText to field.onChange');
  assert.doesNotMatch(
    source,
    /onChange=\{[^}]*field\.onChange/,
    'native inputs must not rely on a DOM-style onChange handler',
  );
});
