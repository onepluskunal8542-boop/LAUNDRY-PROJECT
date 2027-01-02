import assert from 'node:assert/strict';
import test from 'node:test';
import { asArray, asBoolean, asNumber, asString, clampMoney, safeCall } from '../utils/safe';
import { clearErrors, formatErrorsForSharing, readErrors, recordError, subscribeErrors } from '../utils/errorLog';
import { installGlobalErrorHandler, resetGlobalErrorHandlerForTests } from '../utils/globalErrorHandler';

test('asArray survives every shape an API might return', () => {
  assert.deepEqual(asArray([1, 2]), [1, 2]);
  for (const bad of [null, undefined, {}, 'abc', 42, false]) {
    assert.deepEqual(asArray(bad), []);
  }
});

test('asNumber never returns NaN', () => {
  assert.equal(asNumber('663.00'), 663);
  assert.equal(asNumber(12.5), 12.5);
  for (const bad of [null, undefined, '', 'abc', NaN, Infinity, {}, []]) {
    assert.equal(asNumber(bad), 0);
    assert.equal(asNumber(bad, 7), 7);
  }
});

test('asString and asBoolean are total functions', () => {
  assert.equal(asString('Ravi'), 'Ravi');
  assert.equal(asString(undefined, '—'), '—');
  assert.equal(asString(42), '');
  assert.equal(asBoolean(true), true);
  assert.equal(asBoolean('true'), false);
  assert.equal(asBoolean(1), false);
});

test('safeCall swallows a throwing callback and reports it', () => {
  const seen: unknown[] = [];
  const value = safeCall(
    () => {
      throw new Error('boom');
    },
    'fallback',
    (error) => seen.push(error),
  );
  assert.equal(value, 'fallback');
  assert.equal(seen.length, 1);
  assert.equal(safeCall(() => 5, 0), 5);
});

test('clampMoney keeps balances sane', () => {
  assert.equal(clampMoney(-10), 0);
  assert.equal(clampMoney(NaN), 0);
  assert.equal(clampMoney(250.5), 250.5);
});

test('error journal keeps the newest entries, caps the list and notifies listeners', () => {
  clearErrors();
  let notifications = 0;
  const unsubscribe = subscribeErrors(() => {
    notifications += 1;
  });
  for (let i = 0; i < 30; i += 1) recordError('test', new Error(`failure ${i}`));
  const entries = readErrors();
  assert.equal(entries.length, 25);
  assert.match(entries[0]?.message ?? '', /failure 29/);
  assert.equal(notifications, 30);
  unsubscribe();
  clearErrors();
  assert.equal(readErrors().length, 0);
  assert.equal(notifications, 30, 'unsubscribed listeners must not be called');
});

test('error journal turns anything into a readable line', () => {
  clearErrors();
  recordError('api', 'plain string problem');
  recordError('render', { code: 500 });
  const text = formatErrorsForSharing('LaundryDesk diagnostics');
  assert.match(text, /plain string problem/);
  assert.match(text, /code/);
  assert.match(formatErrorsForSharing('custom header'), /^custom header/);
  clearErrors();
  assert.match(formatErrorsForSharing('header'), /No errors recorded/);
});

test('global handler installs once and never throws without ErrorUtils', () => {
  resetGlobalErrorHandlerForTests();
  assert.doesNotThrow(() => installGlobalErrorHandler(false));
  const calls: unknown[] = [];
  const globalWithErrorUtils = globalThis as unknown as { ErrorUtils?: unknown };
  globalWithErrorUtils.ErrorUtils = {
    getGlobalHandler: () => undefined,
    setGlobalHandler: (handler: (error: unknown) => void) => calls.push(handler),
  };
  resetGlobalErrorHandlerForTests();
  installGlobalErrorHandler(false);
  installGlobalErrorHandler(false);
  assert.equal(calls.length, 1, 'handler must be installed exactly once');
  (calls[0] as (error: unknown) => void)(new Error('uncaught boom'));
  assert.match(readErrors()[0]?.message ?? '', /uncaught boom/);
  clearErrors();
  delete globalWithErrorUtils.ErrorUtils;
});
