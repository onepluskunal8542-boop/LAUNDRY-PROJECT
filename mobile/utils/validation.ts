import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});
export type LoginForm = z.infer<typeof loginSchema>;

export const resetPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});
export type ResetPasswordForm = z.infer<typeof resetPasswordSchema>;

const moneyField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required.`)
    .refine((value) => /^\d{1,9}(\.\d{1,2})?$/.test(value.replace(/,/g, '')), `${label} must be a valid amount.`);

export const newOrderSchema = z.object({
  customerName: z.string().trim().min(2, 'Enter the customer name.').max(120, 'Name is too long.'),
  customerPhone: z
    .string()
    .trim()
    .refine((value) => {
      const digits = value.replace(/\D/g, '');
      return digits.length === 10 || (value.startsWith('+') && digits.length >= 8 && digits.length <= 15);
    }, 'Enter a 10-digit mobile number.'),
  estimatedTotal: moneyField('Total amount'),
  advanceAmount: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{1,9}(\.\d{1,2})?$/.test(value.replace(/,/g, '')), 'Enter a valid advance.'),
  expectedDeliveryDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a delivery date.'),
});
export type NewOrderForm = z.infer<typeof newOrderSchema>;

export const paymentSchema = z.object({
  amount: moneyField('Amount'),
});
export type PaymentForm = z.infer<typeof paymentSchema>;

export const settingsSchema = z.object({
  shopName: z.string().trim().min(1, 'Shop name is required.').max(120, 'Shop name is too long.'),
  businessContact: z.string().trim().max(160, 'Too long.'),
  receiptHeader: z.string().trim().min(1, 'Receipt header is required.').max(200, 'Too long.'),
  receiptFooter: z.string().trim().max(300, 'Too long.'),
  upiId: z.string().trim().max(120, 'Too long.'),
});
export type SettingsForm = z.infer<typeof settingsSchema>;
