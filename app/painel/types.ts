import type { Theme } from "../../lib/brand";
import type { Role } from "../../lib/roles";

export type Establishment = {
  id: string; name: string; slug: string | null; phone: string | null; address: string | null;
  latitude: number | null; longitude: number | null; legal_name: string | null; document: string | null; contact_email: string | null; logo_url: string | null; brand_color: string | null; customer_message: string | null; theme: Theme;
  menu_description: string | null; menu_enabled: boolean; extra_couriers: number; delivery_target_minutes: number;
  cashback_percent: number; cashback_min_order: number;
};
export type Plan = {
  includedCouriers: number; extraCouriers: number; courierLimit: number; activeCouriers: number;
  extraCourierPrice: number; menuEnabled: boolean; menuPrice: number; basePrice: number; monthly: number;
};
export type Courier = {
  id: string; name: string; phone: string | null; active: boolean; created_at: string;
  has_link: boolean; active_orders: number; route_orders: number; last_seen: string | null;
  last_latitude: number | null; last_longitude: number | null; vehicle_type: string; fee_per_delivery: number;
};
export type Order = {
  id: string; number: number | null; customer_name: string; customer_phone: string | null; destination: string;
  destination_latitude: number | null; destination_longitude: number | null; notes: string | null;
  status: "preparing" | "on_route" | "arrived" | "delivered" | "cancelled"; customer_ready: boolean; tracking_token: string;
  created_at: string; updated_at: string; delivered_at: string | null; cancelled_at: string | null;
  courier_id: string | null; courier_name: string | null; total_amount: number | null; cashback_used: number; cashback_earned: number;
  latitude: number | null; longitude: number | null; location_at: string | null; code_verified: boolean;
  payment_method: string | null; change_for: number | null; delivery_fee: number | null; courier_phone: string | null;
};
export type Today = { delivered: number; active: number; revenue: number; cashback: number; avg_minutes: number | null; delivery_fees: number; cancelled: number; on_time: number };
export type Access = { active: boolean; reason: "admin" | "exempt" | "paid" | "trial" | "none"; trialEndsAt: string | null; paidUntil: string | null };
export type Subscription = { status: string | null; amount: number | null; payerEmail: string | null; paidUntil: string | null };
export type MenuOrder = {
  id: string; customer_name: string; customer_phone: string; destination: string; notes: string | null;
  items: { id: string; name: string; price: number; qty: number }[]; total: number;
  payment_method: "pix" | "dinheiro" | "cartao" | null; change_for: number | null; created_at: string;
};
export type Overview = {
  user: { id: string; name: string; email: string; role: Role };
  establishment: Establishment; plan: Plan; access: Access; subscription: Subscription; couriers: Courier[]; orders: Order[]; today: Today;
  menuOrders?: MenuOrder[];
};
