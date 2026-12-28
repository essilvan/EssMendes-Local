export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "super_admin" | "tenant_owner" | "owner" | "admin" | "staff";

export interface SuperAdminTenantItem {
  id: string;
  name: string;
  slug: string;
  niche?: string | null;
  theme_niche?: string | null;
  category?: string | null;
  business_category?: string | null;
  theme_settings?: Record<string, any> | null;
  city: string;
  phone?: string | null;
  contact_email?: string | null;
  logo_url?: string | null;
  google_place_id?: string | null;
  google_rating: number | null;
  google_reviews_count: number | null;
  opening_hours?: string[] | null;
  total_products: number;
  presence_score: number;
  status: string;
  permissions?: TenantPermissions | null;
  setup_fee_paid?: boolean | null;
  setup_fee_amount?: number | null;
  setup_paid_at?: string | null;
  monthly_fee_amount?: number | null;
  plan_tier?: string | null;
  subscription_status?: string | null;
  next_billing_date?: string | null;
  subscription_expires_at?: string | null;
  created_at: string;
}

export interface PlatformPixSettings {
  pix_agency_key: string;
  pix_agency_holder: string;
  updated_at?: string;
}

export interface TenantPermissions {
  dashboard: boolean;          // Dashboard
  appointments: boolean;       // Agendamentos
  vehicle_quotes?: boolean;    // Orçamentos por Placa (Automotivo)
  maintenance_schedules?: boolean; // Revisões Preventivas (Automotivo)
  restaurant_menu?: boolean;   // Cardápio Digital (Restaurante)
  restaurant_tables?: boolean; // Mesas & Garçons (Restaurante)
  restaurant_orders?: boolean; // Pedidos da Mesa (Restaurante)
  professionals?: boolean;     // Profissionais / Equipe
  services: boolean;           // Serviços
  products: boolean;           // Vitrine Produtos
  before_after: boolean;       // Antes & Depois
  reviews: boolean;            // Avaliações Google
  posts_seo: boolean;          // Posts & SEO
  reports: boolean;            // Resultados & Relatórios
  subscription_pro: boolean;   // Assinatura Pro
  billing_plans: boolean;      // Faturamento & Planos
  settings: boolean;           // Configurações

  // Compatibilidade Legada (opcional)
  showcase?: boolean;
  billing?: boolean;
}

export const DEFAULT_TENANT_PERMISSIONS: TenantPermissions = {
  dashboard: true,
  appointments: true,
  vehicle_quotes: true,
  maintenance_schedules: true,
  restaurant_menu: true,
  restaurant_tables: true,
  restaurant_orders: true,
  professionals: true,
  services: true,
  products: true,
  before_after: true,
  reviews: true,
  posts_seo: true,
  reports: true,
  subscription_pro: true,
  billing_plans: true,
  settings: true,
  showcase: true,
  billing: true,
};

export interface BusinessAttributes {
  menu_options?: string[];
  dining_options?: string[];
  amenities?: string[];
  atmosphere?: string[];
  [key: string]: string[] | undefined;
}

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  headline?: string | null;
  cta_text?: string | null;
  highlights?: any[] | null;
  tags?: string[] | null;
  services?: Service[];
  category?: string | null;
  segment?: string | null;
  template?: string | null;
  place_id?: string | null;
  google_place_id?: string | null;
  address?: string | null;
  city?: string | null;
  phone?: string | null;
  contact_email?: string | null;
  custom_domain?: string | null;
  plan_tier: "free" | "pro" | "enterprise";
  subscription_status?: "active" | "trialing" | "pending" | "overdue" | "canceled" | null;
  subscription_plan?: "setup_monthly" | "semiannual" | "monthly_renewal" | string | null;
  subscription_expires_at?: string | null;
  setup_paid?: boolean;
  setup_fee_paid?: boolean | null;
  setup_fee_amount?: number | null;
  setup_paid_at?: string | null;
  subscription_starts_at?: string | null;
  monthly_fee_amount?: number | null;
  current_period_end?: string | null;
  mp_payment_id?: string | null;
  permissions?: TenantPermissions | null;
  google_rating?: number | null;
  google_reviews_count?: number | null;
  presence_score?: number | null;
  business_attributes?: BusinessAttributes | null;
  niche?: string | null;
  theme_niche?: string | null;
  theme_settings?: {
    template_id?: string;
    template?: string;
    niche?: string;
    primary_color?: string;
    cta_text?: string;
    [key: string]: any;
  } | null;
  cover_url?: string | null;
  cover_image_url?: string | null;
  photos?: string[] | null;
  google_photo_url?: string | null;
  google_types?: string[] | null;
  last_synced_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type OfferType = "setup_monthly" | "semiannual" | "monthly_renewal" | "setup" | "yearly";

export interface TenantProfile {
  id: string;
  tenant_id: string;
  name?: string | null;
  description?: string | null;
  editorial_summary?: string | null;
  phone_whatsapp?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  logo_url?: string | null;
  template_id: string;
  primary_color?: string | null;
  google_maps_url?: string | null;
  google_place_id?: string | null;
  place_id?: string | null;
  rating?: number | null;
  google_rating?: number | null;
  review_count?: number | null;
  google_reviews_count?: number | null;
  business_category?: string | null;
  opening_hours_json?: string[] | null;
  latitude?: number | null;
  longitude?: number | null;
  hero_image_url?: string | null;
  place_photos?: string[] | null;
  business_attributes?: BusinessAttributes | null;
  cover_image_url?: string | null;
  photos?: string[] | null;
  google_photo_url?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantReview {
  id: string;
  tenant_id: string;
  author_name: string;
  author_photo_url?: string | null;
  profile_photo_url?: string | null;
  author_url?: string | null;
  rating: number;
  text: string;
  review_text?: string | null;
  relative_time?: string | null;
  relative_time_description?: string | null;
  reply_text?: string | null;
  replied_at?: string | null;
  is_official_google?: boolean;
  is_visible?: boolean;
  created_at: string;
  updated_at: string;
}

export interface TenantPost {
  id: string;
  tenant_id: string;
  title: string;
  content: string;
  image_url?: string | null;
  cta_type?: "booking" | "whatsapp" | "link" | null;
  cta_label?: string | null;
  cta_url?: string | null;
  tags?: string[] | null;
  meta_description?: string | null;
  slug?: string | null;
  is_active: boolean;
  show_on_site?: boolean;
  is_published?: boolean;
  published_at: string;
  created_at: string;
  updated_at: string;
}

export interface Service {
  id: string;
  tenant_id: string;
  name: string;
  description?: string | null;
  price: number | null;
  duration_minutes: number | null;
  show_duration?: boolean;
  is_active: boolean;
  image_url?: string | null;
  eyebrow?: string | null;
  tags?: string[] | null;
  created_at: string;
  updated_at?: string;
}

export type AppointmentStatus = "pending" | "confirmed" | "completed" | "canceled";

export interface TenantProfessional {
  id: string;
  tenant_id: string;
  name: string;
  phone: string;
  role_title?: string | null;
  specialty?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  access_pin?: string | null;
  receives_quotes?: boolean;
  is_primary_quote_contact?: boolean;
  created_at: string;
  updated_at?: string;
}

export interface Customer {
  id: string;
  tenant_id: string;
  name: string;
  phone: string;
  email?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Appointment {
  id: string;
  tenant_id: string;
  customer_id?: string | null;
  service_id?: string | null;
  professional_id?: string | null;
  professional?: TenantProfessional | {
    id: string;
    name: string;
    phone?: string | null;
    avatar_url?: string | null;
    role_title?: string | null;
  } | null;
  service_name: string;
  customer_name: string;
  customer_phone: string;
  customer_email?: string | null;
  start_time: string;
  end_time: string;
  total_duration: number;
  price: number;
  status: AppointmentStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AvailableSlot {
  time: string; // "09:00"
  available: boolean;
  reason?: string;
}

export interface PortfolioItem {
  id: string;
  tenant_id: string;
  title: string;
  description?: string | null;
  before_image_url: string;
  after_image_url: string;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TenantProduct {
  id: string;
  tenant_id: string;
  name: string;
  description?: string | null;
  category?: string | null;
  price: number;
  promotional_price?: number | null;
  image_url?: string | null;
  stock_quantity?: number | null;
  is_available: boolean;
  is_featured: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface TenantOpportunity {
  id: string;
  tenant_id: string;
  title: string;
  description: string;
  priority: "high" | "medium" | "low";
  impact: "high" | "medium" | "low";
  action_label: string;
  action_url: string;
  category: "profile" | "reputation" | "content" | "catalog" | "seo";
  status: "pending" | "in_progress" | "completed" | "dismissed";
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface TenantIntegration {
  id: string;
  tenant_id: string;
  provider: "google_business" | "google_places" | string;
  is_connected: boolean;
  account_id?: string | null;
  location_id?: string | null;
  location_name?: string | null;
  last_synced_at?: string | null;
  sync_status: "idle" | "syncing" | "success" | "error";
  sync_message?: string | null;
  metadata?: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface LeadDiagnostic {
  id: string;
  company_name: string;
  city: string;
  whatsapp: string;
  calculated_score: number;
  google_found: boolean;
  google_place_id?: string | null;
  google_rating?: number | null;
  google_reviews_count?: number | null;
  issues_detected: string[];
  opportunities_detected: string[];
  created_at: string;
}

export interface PresenceScoreCategory {
  category: "profile" | "reputation" | "content" | "catalog" | "seo";
  title: string;
  score: number;
  maxScore: number;
  weight: number;
  status: "excellent" | "good" | "needs_attention" | "poor";
  items: Array<{
    name: string;
    pointsEarned: number;
    maxPoints: number;
    completed: boolean;
    recommendation?: string;
  }>;
}

export interface LocalScoreResult {
  totalScore: number; // 0 - 100
  statusLevel: "excelente" | "forte" | "moderada" | "critica";
  categories: PresenceScoreCategory[];
  totalOpportunities: number;
}

export type VehicleQuoteStatus =
  | "pending"
  | "quoted"
  | "approved"
  | "in_progress"
  | "completed"
  | "canceled";

export interface VehicleQuotePart {
  name: string;
  quantity?: number;
  unit_price?: number;
}

export interface VehicleQuote {
  id: string;
  tenant_id: string;
  license_plate: string;
  plate_display?: string | null;
  vehicle_model?: string | null;
  client_name: string;
  client_phone: string;
  complaint?: string | null;
  category_tags?: string[] | null;
  status: VehicleQuoteStatus | string;
  parts_needed?: VehicleQuotePart[] | any;
  labor_cost?: number | null;
  parts_cost?: number | null;
  total_cost?: number | null;
  scheduled_for?: string | null;
  mechanic_notes?: string | null;
  public_token?: string | null;
  damaged_parts_photos?: string[] | null;
  approved_at?: string | null;
  post_sale_contacted?: boolean | null;
  created_at: string;
}

export interface VehicleInspection {
  id: string;
  tenant_id: string;
  quote_id?: string | null;
  license_plate: string;
  entry_km?: number | null;
  fuel_level?: "1/4" | "1/2" | "3/4" | "Cheio" | string | null;
  photos?: string[] | null;
  scratch_notes?: string | null;
  spare_tire?: boolean | null;
  jack_tool?: boolean | null;
  created_at: string;
}

export type VehicleMaintenanceStatus =
  | "scheduled"
  | "notified"
  | "completed"
  | "overdue"
  | "canceled";

export interface VehicleMaintenanceSchedule {
  id: string;
  tenant_id: string;
  license_plate: string;
  client_name: string;
  client_phone: string;
  vehicle_model?: string | null;
  service_type: string;
  last_service_date?: string | null;
  due_date: string;
  due_km?: number | null;
  status: VehicleMaintenanceStatus | string;
  notes?: string | null;
  created_at: string;
}

export interface MenuCategory {
  id: string;
  tenant_id: string;
  name: string;
  description?: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string;
}

export interface MenuItem {
  id: string;
  tenant_id: string;
  category_id?: string | null;
  category?: string | null;
  name: string;
  description?: string | null;
  price: number;
  image_url?: string | null;
  is_available: boolean;
  is_active: boolean;
  display_order: number;
  created_at: string;
}

export interface RestaurantTable {
  id: string;
  tenant_id: string;
  table_number: string;
  name?: string | null;
  capacity?: number | null;
  waiter_id?: string | null;
  assigned_staff_id?: string | null;
  waiter_name?: string | null;
  waiter_phone?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface RestaurantOrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  notes?: string | null;
  delivered?: boolean;
}

export type RestaurantOrderStatus = "pending" | "in_kitchen" | "delivered" | "canceled";

export interface RestaurantOrder {
  id: string;
  tenant_id: string;
  table_id?: string | null;
  table_number: string;
  customer_name?: string | null;
  customer_phone?: string | null;
  items: RestaurantOrderItem[];
  notes?: string | null;
  total_amount: number;
  status: RestaurantOrderStatus | string;
  waiter_id?: string | null;
  assigned_staff_id?: string | null;
  waiter_name?: string | null;
  waiter_phone?: string | null;
  confirmed_at?: string | null;
  delivered_at?: string | null;
  review_sent?: boolean;
  is_paid?: boolean;
  paid_at?: string | null;
  is_individual_tab?: boolean;
  service_fee_included?: boolean;
  service_fee_amount?: number;
  created_at: string;
}
