import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatINR,
  formatINRForDisplay,
  formatShortDate,
  formatToken,
  friendlyErrorMessage,
  groupIndianDigits,
  parseDecimalToPaise,
} from '../utils/format';

test('parseDecimalToPaise handles whole and fractional rupees without float drift', () => {
  assert.equal(parseDecimalToPaise('350'), 35000);
  assert.equal(parseDecimalToPaise('350.5'), 35050);
  assert.equal(parseDecimalToPaise('0.01'), 1);
  assert.equal(parseDecimalToPaise('350.123'), null);
  assert.equal(parseDecimalToPaise('-10'), null);
  assert.equal(parseDecimalToPaise(''), null);
});

test('groupIndianDigits uses lakh grouping (2-2-3 from the right)', () => {
  assert.equal(groupIndianDigits('1'), '1');
  assert.equal(groupIndianDigits('999'), '999');
  assert.equal(groupIndianDigits('1250'), '1,250');
  assert.equal(groupIndianDigits('12500'), '12,500');
  assert.equal(groupIndianDigits('125000'), '1,25,000');
  assert.equal(groupIndianDigits('1234567'), '12,34,567');
  assert.equal(groupIndianDigits('123456789'), '12,34,56,789');
});

test('formatINR renders Indian currency with lakh grouping', () => {
  assert.equal(formatINR('350'), '₹350');
  assert.equal(formatINR('1250.50'), '₹1,250.50');
  assert.equal(formatINR('125000'), '₹1,25,000');
  assert.equal(formatINR('1234567.25'), '₹12,34,567.25');
  assert.equal(formatINR(0), '₹0');
  assert.equal(formatINR('999.9'), '₹999.90');
});

test('formatINR can force or suppress paise', () => {
  assert.equal(formatINR('500', { decimals: 'always' }), '₹500.00');
  assert.equal(formatINR('500.75', { decimals: 'never' }), '₹500');
});

test('formatINRForDisplay splits symbol from digits', () => {
  assert.deepEqual(formatINRForDisplay('125000'), { symbol: '₹', amount: '1,25,000' });
});

test('formatToken produces five-digit zero-padded token', () => {
  assert.equal(formatToken(1), '00001');
  assert.equal(formatToken(126), '00126');
  assert.equal(formatToken(99999), '99999');
});

test('formatShortDate renders a readable day and month', () => {
  assert.equal(formatShortDate('2027-01-01T06:00:00Z'), '01 Jan');
  assert.equal(formatShortDate('not-a-date'), '—');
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
