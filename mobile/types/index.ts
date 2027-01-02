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

export type UserRole = 'developer' | 'owner' | 'employee';

export interface MeResponse {
  /** null for a developer account, which has no shop of its own. */
  shop: Shop | null;
  settings: ShopSettings | null;
  role: UserRole;
  display_name?: string | null;
  permissions?: Record<string, boolean>;
}

export interface MonthlyPoint {
  month: string;
  collected: string;
  payment_count: number;
}

export interface MonthlyAnalytics {
  collected_today: string;
  collected_this_month: string;
  collected_previous_month: string;
  outstanding_balance: string;
  open_orders: number;
  closed_orders: number;
  monthly_history: MonthlyPoint[];
}

export interface DevBusiness {
  shop_id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  timezone: string;
  created_at: string;
  owner_email: string | null;
  collected_today: string;
  collected_this_month: string;
  collected_total: string;
  order_count: number;
  open_orders: number;
  order_value: string;
  owners: number;
  employees: number;
}

export interface DevAccount {
  user_id: string;
  email: string | null;
  role: UserRole;
  status: 'active' | 'suspended';
  display_name: string | null;
  permissions: Record<string, boolean>;
  shop_id: string | null;
  shop_name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
}

export interface DevOverview {
  developer: string;
  business_count: number;
  businesses: DevBusiness[];
  monitoring: {
    errors_last_24h: number;
    active_businesses: number;
    active_owners: number;
    active_employees: number;
    suspended_accounts: number;
  };
}

export interface DevMonitoring {
  errors_last_24h: number;
  errors_last_7d: number;
  auth_failures_last_24h: number;
  payment_failures_last_24h: number;
  active_businesses: number;
  total_businesses: number;
  active_owners: number;
  active_employees: number;
  suspended_accounts: number;
  recent_errors: Array<{
    request_id: string | null;
    method: string | null;
    path: string | null;
    status_code: number | null;
    code: string | null;
    message: string | null;
    created_at: string;
  }>;
}

export interface DevAuditEntry {
  id: string;
  action: string;
  developer: string | null;
  shop_id: string | null;
  shop_name: string | null;
  user_id: string | null;
  meta: Record<string, unknown>;
  created_at: string;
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
