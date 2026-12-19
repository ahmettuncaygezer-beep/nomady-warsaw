export type Lang = 'en' | 'pl';
export type Currency = 'PLN' | 'EUR';

export interface PaymentConfig {
  stripeConfigured: boolean;
  stripeMode: 'live' | 'test' | 'demo';
  publishableKey?: string;
  webhookConfigured?: boolean;
  demoEscrowEnabled?: boolean;
  connectCountry?: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  avatar_url: string;
  bio: string;
  role: 'user' | 'admin';
  verified: number | boolean;
  email_verified?: number | boolean;
  phone_verified?: number | boolean;
  has_password?: boolean;
  has_google?: boolean;
  phone?: string;
  status: string;
  home_city: string;
  current_city: string;
  current_district: string;
  current_lat: number;
  current_lng: number;
  location_shared: number | boolean;
  location_status: string;
  location_updated_at?: string;
  rating_avg: number;
  rating_count: number;
  response_rate: number;
  response_time_en?: string;
  response_time_pl?: string;
  terms_accepted_at?: string | null;
  marketing_consent?: number | boolean;
  has_stripe_account?: boolean;
  stripe_onboarding_complete?: boolean;
  stripe_charges_enabled?: boolean;
  stripe_payouts_enabled?: boolean;
  payout_iban_last4?: string;
  created_at: string;
}

export interface Listing {
  id: number;
  seller_id: number;
  seller_name: string;
  seller_avatar: string;
  seller_bio?: string;
  seller_verified: boolean;
  seller_rating_avg?: number;
  seller_rating_count?: number;
  seller_response_rate?: number;
  seller_response_time_en?: string;
  seller_response_time_pl?: string;
  seller_joined_at?: string;
  title_en: string;
  title_pl: string;
  description_en: string;
  description_pl: string;
  mode: 'buy' | 'rent' | 'both';
  seller_type?: 'private' | 'business';
  category: string;
  condition: string;
  price_pln: number;
  retail_price_pln: number;
  rent_daily_pln: number;
  rent_weekly_pln: number;
  rent_monthly_pln: number;
  deposit_pln: number;
  district: string;
  handover_hub: string;
  lat: number;
  lng: number;
  images: string[];
  tags: string[];
  fits_in_metro: boolean;
  instant_book: boolean;
  brand?: string;
  dimensions?: string;
  purchase_year?: string;
  defects_note?: string;
  featured: boolean;
  status: string;
  rating_avg: number;
  rating_count: number;
  views_count?: number;
  created_at: string;
}

export interface Review {
  id: number;
  author_id: number;
  author_name: string;
  author_avatar: string;
  author_city?: string;
  target_type: 'listing' | 'event' | 'seller';
  target_id: number;
  rating: number;
  accuracy_rating: number;
  communication_rating: number;
  handover_rating: number;
  value_rating: number;
  comment: string;
  helpful_count: number;
  verified_purchase?: boolean;
  voted?: boolean;
  status: string;
  created_at: string;
}

export interface NomadyEvent {
  id: number;
  organizer_id: number;
  organizer_name: string;
  organizer_avatar: string;
  organizer_verified?: boolean;
  organizer_bio?: string;
  title_en: string;
  title_pl: string;
  description_en: string;
  description_pl: string;
  category: string;
  district: string;
  venue: string;
  address: string;
  lat: number;
  lng: number;
  start_at: string;
  end_at: string;
  capacity: number;
  price_pln: number;
  cover_image: string;
  upvotes_count: number;
  rsvp_count: number;
  user_rsvp?: { ticket_code: string; status: string } | null;
  voted?: boolean;
  featured: number;
  status: string;
}

export interface Article {
  id: number;
  slug: string;
  title_en: string;
  title_pl: string;
  excerpt_en: string;
  excerpt_pl: string;
  body_en: string;
  body_pl: string;
  category: string;
  district: string;
  cover_image: string;
  author_name: string;
  read_minutes: number;
  upvotes_count: number;
  voted?: boolean;
  featured: number;
  published: number;
  created_at: string;
}

export interface WarsawDistrict {
  name: string;
  lat: number;
  lng: number;
  vibe_en: string;
  vibe_pl: string;
}

export interface HandoverHub {
  id: string;
  name: string;
  name_pl: string;
  district: string;
  address: string;
  lat: number;
  lng: number;
  hours: string;
  transit: string;
}

export interface CartItem {
  listing: Listing;
  order_type: 'buy' | 'rent';
  rent_start?: string;
  rent_end?: string;
  unit_price_pln: number;
  deposit_pln: number;
}

export interface SiteSettings {
  announcement_enabled: boolean;
  announcement_en: string;
  announcement_pl: string;
  commission_rate: number;
  eur_rate: number;
  legal_name?: string;
  legal_address?: string;
  legal_court?: string;
  legal_krs?: string;
  legal_nip?: string;
  legal_regon?: string;
  legal_capital?: string;
  legal_phone?: string;
  legal_email?: string;
  dsa_email?: string;
  contact_email?: string;
  partners_email?: string;
  social_instagram?: string;
  social_facebook?: string;
  support_hours?: string;
  payment_provider_name?: string;
  terms_effective_date?: string;
  hero_eyebrow_en: string;
  hero_eyebrow_pl: string;
  hero_title_en: string;
  hero_title_pl: string;
  hero_subtitle_en: string;
  hero_subtitle_pl: string;
  chapters: Array<{
    id: number;
    eyebrow_en: string;
    eyebrow_pl: string;
    title_en: string;
    title_pl: string;
    body_en: string;
    body_pl: string;
    cta_en: string;
    cta_pl: string;
    href: string;
  }>;
}
