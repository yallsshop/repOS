import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    if (Platform.OS === 'web') return AsyncStorage.getItem(key);
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    if (Platform.OS === 'web') return AsyncStorage.setItem(key, value);
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    if (Platform.OS === 'web') return AsyncStorage.removeItem(key);
    return SecureStore.deleteItemAsync(key);
  },
};

export const supabase = SUPABASE_URL && SUPABASE_ANON_KEY
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: ExpoSecureStoreAdapter as any,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export interface TierBonus {
  units: number;
  bonus: number;
}

export interface VolumeBonus {
  units: number;
  bonus_per_unit: number;
}

export interface RetroPay {
  threshold_units: number;
  amount: number;
}

export interface CommissionFormula {
  front_end_pct: number;
  back_end_pct: number;
  mini_flat: number;
  pack_amount: number;
  tier_bonuses: TierBonus[];
  volume_bonuses?: VolumeBonus[];
  spiffs?: Record<string, number>;
  retro_pay?: RetroPay;
  unit_bonus?: number;
  house_deal_split?: number;
}

export interface DealerFees {
  doc_fee: number;
  title_fee: number;
  tax_rate: number;
  store_pack: number;
}

export interface FollowUpStep {
  day: number;
  channel: 'text' | 'call' | 'email';
  template: string;
}

export interface FollowUpSequence {
  lead_type: 'internet' | 'walk_in' | 'referral' | 'post_sale';
  steps: FollowUpStep[];
}

export interface Lead {
  id: string;
  user_id: string;
  name: string;
  phone: string;
  email: string;
  source: LeadSource;
  stage: LeadStage;
  vin: string;
  vehicle_details: string;
  budget: number;
  timing: string;
  notes: string;
  created_at: string;
  last_touch: string;
}

export interface Activity {
  id: string;
  lead_id: string;
  type: ActivityType;
  timestamp: string;
  outcome: string;
  notes: string;
}

export interface Deal {
  id: string;
  lead_id: string;
  price: number;
  trade_in: number;
  down_payment: number;
  term: number;
  monthly_payment: number;
  my_commission: number;
  close_date: string;
}

export interface UserSettings {
  id: string;
  user_id: string;
  gemini_api_key: string;
  preferred_gemini_model: GeminiModel;
  preferred_image_model: ImageModel;
  ai_features_enabled: boolean;
  paywall_unlocked: boolean;
  rep_name: string;
  dealership_name: string;
  dealership_address: string;
  dealership_phone: string;
  dealership_website: string;
  dealership_place_id: string;
  rep_photo_uri: string;
  commission_formula: CommissionFormula;
  dealer_fees: DealerFees;
  follow_up_sequences: FollowUpSequence[];
  first_launch: boolean;
}

export const DEFAULT_COMMISSION_FORMULA: CommissionFormula = {
  front_end_pct: 25,
  back_end_pct: 5,
  mini_flat: 150,
  pack_amount: 500,
  tier_bonuses: [
    { units: 10, bonus: 100 },
    { units: 15, bonus: 200 },
  ],
};

export const DEFAULT_DEALER_FEES: DealerFees = {
  doc_fee: 399,
  title_fee: 150,
  tax_rate: 8.25,
  store_pack: 0,
};

export const DEFAULT_FOLLOW_UP_SEQUENCES: FollowUpSequence[] = [
  {
    lead_type: 'internet',
    steps: [
      { day: 0, channel: 'text', template: "Hi {{name}}! Thanks for your interest in the {{vehicle}}. I'd love to answer any questions — when are you available to come in?" },
      { day: 1, channel: 'call', template: 'Follow-up call — ask about timeline and financing needs' },
      { day: 3, channel: 'text', template: "Hey {{name}}, still thinking about the {{vehicle}}? I have a couple of similar options you might love. Let me know!" },
      { day: 7, channel: 'email', template: "Hi {{name}}, I wanted to check in on your vehicle search. I'd love to get you behind the wheel for a test drive at your convenience." },
    ],
  },
  {
    lead_type: 'walk_in',
    steps: [
      { day: 0, channel: 'text', template: 'Great meeting you today, {{name}}! Let me know if you have any questions about the {{vehicle}}.' },
      { day: 2, channel: 'call', template: "Check-in call — see if they've made a decision or need more info" },
      { day: 5, channel: 'text', template: "Hey {{name}}, just following up! The {{vehicle}} is still available — want to come back in and take another look?" },
    ],
  },
  {
    lead_type: 'referral',
    steps: [
      { day: 0, channel: 'call', template: "Introduction call — mention who referred them, make them feel special" },
      { day: 1, channel: 'text', template: "Hi {{name}}! So glad they connected us. I'd love to help you find your perfect vehicle. What are you looking for?" },
      { day: 4, channel: 'text', template: "Hey {{name}}, just checking in! Any questions I can answer about the {{vehicle}}?" },
    ],
  },
  {
    lead_type: 'post_sale',
    steps: [
      { day: 3, channel: 'text', template: "Hi {{name}}! Hope you're loving the {{vehicle}}! Let me know if you have any questions about the features." },
      { day: 30, channel: 'text', template: "{{name}}, it's been a month! How are you liking your {{vehicle}}? A review would really help me out — and I'd love a referral if you know anyone looking!" },
      { day: 90, channel: 'call', template: 'Check-in call — ask for referrals, remind about service schedule' },
    ],
  },
];

export type Database = {
  public: {
    Tables: {
      leads: { Row: Lead; Insert: Omit<Lead, 'id' | 'created_at' | 'last_touch'>; Update: Partial<Omit<Lead, 'id'>> };
      activities: { Row: Activity; Insert: Omit<Activity, 'id'>; Update: Partial<Omit<Activity, 'id'>> };
      deals: { Row: Deal; Insert: Omit<Deal, 'id'>; Update: Partial<Omit<Deal, 'id'>> };
      user_settings: { Row: UserSettings; Insert: Omit<UserSettings, 'id'>; Update: Partial<UserSettings> };
    };
  };
};

export type LeadStage = 'new' | 'contacted' | 'qualified' | 'test_drive' | 'negotiating' | 'closed_won' | 'closed_lost';
export type LeadSource = 'walk_in' | 'referral' | 'website' | 'social' | 'phone' | 'email' | 'other';
export type ActivityType = 'call' | 'text' | 'email' | 'test_drive' | 'voice_note' | 'note';
export type GeminiModel = 'gemini-2.0-flash' | 'gemini-2.5-pro-preview-06-05' | 'gemini-2.5-flash-preview-05-20' | 'gemini-2.5-flash-lite-preview-06-17';
export type ImageModel = 'gemini-2.0-flash-preview-image-generation' | 'imagen-3.0-generate-002';
