export type OrderStatus = 'OPEN' | 'CLOSED';

export interface Shop {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
  business_contact?: string | null;
}

export interface ShopSettings {
  receipt_header: string;
  receipt_footer: string;
  upi_id: string | null;
  upi_qr_storage_path: string | null;
  token_max: number;
  updated_at: string;
  /** True when the owner uploaded their own UPI QR image (see Settings). */
  has_upi_qr_image?: boolean;
}

export interface MeResponse {
  shop: Shop;
  settings: ShopSettings;
  role: string;
}

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated';

export interface Customer {
  id: string;
  full_name: string;
  phone_e164: string;
  phone_display: string | null;
}

export interface OrderItem {
  id: string;
  item_name: string;
  quantity: number;
  sort_order: number;
}

export interface Payment {
  id: string;
  amount: string;
  method: 'CASH' | 'UPI';
  note: string | null;
  payment_status?: 'PAID' | 'PENDING' | null;
  confirmed_by?: string | null;
  transaction_reference?: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  token_number: number;
  token_display: string;
  status: OrderStatus;
  estimated_total: string;
  total_received: string;
  remaining_balance: string;
  received_at: string;
  expected_delivery_date: string;
  closed_at: string | null;
  closed_by?: string | null;
  receipt_sent_at: string | null;
  notes: string | null;
  customer: Customer;
  items: OrderItem[];
  payments: Payment[];
}

export interface OrderListItem {
  id: string;
  token_number: number;
  token_display: string;
  status: OrderStatus;
  customer_name: string;
  customer_phone: string;
  estimated_total: string;
  total_received: string;
  remaining_balance: string;
  received_at: string;
  expected_delivery_date: string;
}

export interface OrderListResponse {
  items: OrderListItem[];
  total: number;
}

export interface TokenPreview {
  next_token: number;
  token_display: string;
  token_max: number;
}

export interface Receipt {
  order_id: string;
  token_display: string;
  message: string;
  wa_url: string;
  phone_e164: string;
  template?: 'order' | 'delivery';
}

export interface UpiLink {
  /** null when the shop has no UPI ID (e.g. it only uses an uploaded QR image). */
  payload: string | null;
  shop_name: string;
  upi_id: string | null;
  /** 'uploaded' = the owner's own QR image, 'generated' = one made for this order. */
  source: 'uploaded' | 'generated';
  amount: string;
}

export interface Dashboard {
  open_orders: number;
  closed_orders: number;
  outstanding_balance: string;
  collected_today: string;
  orders_today: number;
  recent_orders: OrderListItem[];
}

export interface OrderCreatePayload {
  customer: { full_name: string; phone: string };
  items: { item_name: string; quantity: number }[];
  estimated_total: string;
  advance_amount: string;
  advance_method: 'CASH' | 'UPI';
  expected_delivery_date: string;
  notes?: string | null;
}
