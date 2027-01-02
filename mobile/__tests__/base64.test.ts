import assert from 'node:assert/strict';
import test from 'node:test';
import { bytesToBase64 } from '../utils/base64';

test('bytesToBase64 matches Buffer for padded, unpadded and empty input', () => {
  const cases = ['', 'f', 'fo', 'foo', 'foob', 'fooba', 'foobar', 'LaundryDesk ₹1250'];
  for (const text of cases) {
    const bytes = new TextEncoder().encode(text);
    assert.equal(bytesToBase64(bytes), Buffer.from(text, 'utf8').toString('base64'), text);
  }
});

test('bytesToBase64 encodes raw bytes above 127', () => {
  const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0x00, 0x01]);
  assert.equal(bytesToBase64(bytes), Buffer.from(bytes).toString('base64'));
});
