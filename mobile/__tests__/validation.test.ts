import assert from 'node:assert/strict';
import test from 'node:test';
import { loginSchema, resetPasswordSchema } from '../utils/validation';

test('loginSchema accepts valid owner credentials and trims email', () => {
  const result = loginSchema.safeParse({ email: '  owner@example.com ', password: 'securepassword' });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.email, 'owner@example.com');
});

test('loginSchema rejects invalid email and short password', () => {
  assert.equal(loginSchema.safeParse({ email: 'not-an-email', password: 'securepassword' }).success, false);
  assert.equal(loginSchema.safeParse({ email: 'owner@example.com', password: 'short' }).success, false);
});

test('resetPasswordSchema validates email', () => {
  assert.equal(resetPasswordSchema.safeParse({ email: 'owner@example.com' }).success, true);
  assert.equal(resetPasswordSchema.safeParse({ email: '' }).success, false);
});
