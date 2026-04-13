import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '';

const ExpoSecureStoreAdapter = {
  getItem: (key: string) => {
    if (Platform.OS === 'web') {
      return AsyncStorage.getItem(key);
    }
    return SecureStore.getItemAsync(key);
  },
  setItem: (key: string, value: string) => {
    if (Platform.OS === 'web') {
      return AsyncStorage.setItem(key, value);
    }
    return SecureStore.setItemAsync(key, value);
  },
  removeItem: (key: string) => {
    if (Platform.OS === 'web') {
      return AsyncStorage.removeItem(key);
    }
    return SecureStore.deleteItemAsync(key);
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: ExpoSecureStoreAdapter as any,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

export type Database = {
  public: {
    Tables: {
      leads: {
        Row: Lead;
        Insert: Omit<Lead, 'id' | 'created_at' | 'last_touch'>;
        Update: Partial<Omit<Lead, 'id'>>;
      };
      activities: {
        Row: Activity;
        Insert: Omit<Activity, 'id'>;
        Update: Partial<Omit<Activity, 'id'>>;
      };
      deals: {
        Row: Deal;
        Insert: Omit<Deal, 'id'>;
        Update: Partial<Omit<Deal, 'id'>>;
      };
      user_settings: {
        Row: UserSettings;
        Insert: Omit<UserSettings, 'id'>;
        Update: Partial<UserSettings>;
      };
    };
  };
};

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
}

export type LeadStage = 'new' | 'contacted' | 'qualified' | 'test_drive' | 'negotiating' | 'closed_won' | 'closed_lost';
export type LeadSource = 'walk_in' | 'referral' | 'website' | 'social' | 'phone' | 'email' | 'other';
export type ActivityType = 'call' | 'text' | 'email' | 'test_drive' | 'voice_note' | 'note';
export type GeminiModel = 'gemini-2.0-flash' | 'gemini-2.5-pro-preview-06-05' | 'gemini-2.5-flash-preview-05-20' | 'gemini-2.5-flash-lite-preview-06-17';
export type ImageModel = 'gemini-2.0-flash-preview-image-generation' | 'imagen-3.0-generate-002';
