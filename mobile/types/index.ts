export type OrderStatus = 'OPEN' | 'CLOSED';

export interface Shop {
  id: string;
  name: string;
  slug: string;
  currency: string;
  timezone: string;
}

export interface ShopSettings {
  receipt_header: string;
  receipt_footer: string;
  upi_id: string | null;
  upi_qr_storage_path: string | null;
  token_max: number;
  updated_at: string;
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
