import assert from 'node:assert/strict';
import test from 'node:test';
import { formatINR, formatToken, friendlyErrorMessage, parseDecimalToPaise } from '../utils/format';

test('parseDecimalToPaise handles whole and fractional rupees without float drift', () => {
  assert.equal(parseDecimalToPaise('350'), 35000);
  assert.equal(parseDecimalToPaise('350.5'), 35050);
  assert.equal(parseDecimalToPaise('0.01'), 1);
  assert.equal(parseDecimalToPaise('350.123'), null);
  assert.equal(parseDecimalToPaise('-10'), null);
  assert.equal(parseDecimalToPaise(''), null);
});

test('formatINR formats INR using en-IN grouping', () => {
  assert.equal(formatINR('350'), '₹350');
  assert.equal(formatINR('1250.50'), '₹1,250.50');
  assert.equal(formatINR(0), '₹0');
});

test('formatToken produces five-digit zero-padded token', () => {
  assert.equal(formatToken(1), '00001');
  assert.equal(formatToken(126), '00126');
  assert.equal(formatToken(99999), '99999');
});

test('friendlyErrorMessage explains network and auth failures', () => {
  assert.match(friendlyErrorMessage('fetch failed', 0), /Unable to reach the server/);
  assert.match(friendlyErrorMessage('network request failed', 0), /internet connection/);
  assert.match(
    friendlyErrorMessage('The server is taking longer than usual to respond. It may be starting up — please try again.', 0),
    /starting up/,
  );
  assert.doesNotMatch(friendlyErrorMessage('The server is taking longer', 0), /No internet connection/);
  assert.match(friendlyErrorMessage('expired', 401), /session has expired/);
  assert.match(friendlyErrorMessage('down', 503), /temporarily unavailable/);
  assert.equal(friendlyErrorMessage('Custom message', 400), 'Custom message');
});
