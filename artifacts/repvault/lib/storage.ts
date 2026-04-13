import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Lead, Activity, Deal, UserSettings, LeadStage, LeadSource, ActivityType,
  GeminiModel, ImageModel, DEFAULT_COMMISSION_FORMULA, DEFAULT_DEALER_FEES, DEFAULT_FOLLOW_UP_SEQUENCES,
} from './supabase';

export { Lead, Activity, Deal };

const KEYS = {
  LEADS: 'repvault_leads',
  ACTIVITIES: 'repvault_activities',
  DEALS: 'repvault_deals',
  SETTINGS: 'repvault_settings',
  USER: 'repvault_user',
};

function generateId(): string {
  return Date.now().toString() + Math.random().toString(36).substr(2, 9);
}

function now(): string {
  return new Date().toISOString();
}

const DEFAULT_SETTINGS: UserSettings = {
  id: 'local',
  user_id: 'local',
  gemini_api_key: '',
  preferred_gemini_model: 'gemini-2.0-flash',
  preferred_image_model: 'gemini-2.0-flash-preview-image-generation',
  ai_features_enabled: false,
  paywall_unlocked: false,
  rep_name: '',
  dealership_name: '',
  dealership_address: '',
  dealership_phone: '',
  dealership_website: '',
  dealership_place_id: '',
  rep_photo_uri: '',
  commission_formula: DEFAULT_COMMISSION_FORMULA,
  dealer_fees: DEFAULT_DEALER_FEES,
  follow_up_sequences: DEFAULT_FOLLOW_UP_SEQUENCES,
  first_launch: true,
};

export const localDB = {
  leads: {
    async getAll(): Promise<Lead[]> {
      const data = await AsyncStorage.getItem(KEYS.LEADS);
      return data ? JSON.parse(data) : [];
    },
    async getById(id: string): Promise<Lead | null> {
      const leads = await localDB.leads.getAll();
      return leads.find((l) => l.id === id) || null;
    },
    async create(lead: Omit<Lead, 'id' | 'created_at' | 'last_touch' | 'user_id'>): Promise<Lead> {
      const leads = await localDB.leads.getAll();
      const newLead: Lead = { ...lead, id: generateId(), user_id: 'local', created_at: now(), last_touch: now() };
      leads.push(newLead);
      await AsyncStorage.setItem(KEYS.LEADS, JSON.stringify(leads));
      return newLead;
    },
    async update(id: string, updates: Partial<Lead>): Promise<Lead | null> {
      const leads = await localDB.leads.getAll();
      const idx = leads.findIndex((l) => l.id === id);
      if (idx === -1) return null;
      leads[idx] = { ...leads[idx], ...updates, last_touch: now() };
      await AsyncStorage.setItem(KEYS.LEADS, JSON.stringify(leads));
      return leads[idx];
    },
    async delete(id: string): Promise<void> {
      const leads = await localDB.leads.getAll();
      await AsyncStorage.setItem(KEYS.LEADS, JSON.stringify(leads.filter((l) => l.id !== id)));
    },
  },
  activities: {
    async getAll(): Promise<Activity[]> {
      const data = await AsyncStorage.getItem(KEYS.ACTIVITIES);
      return data ? JSON.parse(data) : [];
    },
    async getByLeadId(leadId: string): Promise<Activity[]> {
      const activities = await localDB.activities.getAll();
      return activities
        .filter((a) => a.lead_id === leadId)
        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    },
    async create(activity: Omit<Activity, 'id'>): Promise<Activity> {
      const activities = await localDB.activities.getAll();
      const newActivity: Activity = { ...activity, id: generateId() };
      activities.push(newActivity);
      await AsyncStorage.setItem(KEYS.ACTIVITIES, JSON.stringify(activities));
      await localDB.leads.update(activity.lead_id, { last_touch: activity.timestamp });
      return newActivity;
    },
  },
  deals: {
    async getAll(): Promise<Deal[]> {
      const data = await AsyncStorage.getItem(KEYS.DEALS);
      return data ? JSON.parse(data) : [];
    },
    async getByLeadId(leadId: string): Promise<Deal | null> {
      const deals = await localDB.deals.getAll();
      return deals.find((d) => d.lead_id === leadId) || null;
    },
    async create(deal: Omit<Deal, 'id'>): Promise<Deal> {
      const deals = await localDB.deals.getAll();
      const newDeal: Deal = { ...deal, id: generateId() };
      deals.push(newDeal);
      await AsyncStorage.setItem(KEYS.DEALS, JSON.stringify(deals));
      return newDeal;
    },
    async update(id: string, updates: Partial<Deal>): Promise<void> {
      const deals = await localDB.deals.getAll();
      const idx = deals.findIndex((d) => d.id === id);
      if (idx !== -1) {
        deals[idx] = { ...deals[idx], ...updates };
        await AsyncStorage.setItem(KEYS.DEALS, JSON.stringify(deals));
      }
    },
  },
  settings: {
    async get(): Promise<UserSettings> {
      const data = await AsyncStorage.getItem(KEYS.SETTINGS);
      if (data) {
        const stored = JSON.parse(data);
        return {
          ...DEFAULT_SETTINGS,
          ...stored,
          commission_formula: { ...DEFAULT_COMMISSION_FORMULA, ...(stored.commission_formula || {}) },
          dealer_fees: { ...DEFAULT_DEALER_FEES, ...(stored.dealer_fees || {}) },
          follow_up_sequences: stored.follow_up_sequences?.length > 0
            ? stored.follow_up_sequences
            : DEFAULT_FOLLOW_UP_SEQUENCES,
        };
      }
      return { ...DEFAULT_SETTINGS };
    },
    async update(updates: Partial<UserSettings>): Promise<UserSettings> {
      const settings = await localDB.settings.get();
      const updated = { ...settings, ...updates };
      await AsyncStorage.setItem(KEYS.SETTINGS, JSON.stringify(updated));
      return updated;
    },
  },
};

export const MOCK_LEADS: Omit<Lead, 'user_id'>[] = [
  {
    id: 'demo1',
    name: 'Marcus Johnson',
    phone: '(555) 234-5678',
    email: 'marcus.j@email.com',
    source: 'walk_in',
    stage: 'test_drive',
    vin: '',
    vehicle_details: '2025 Toyota Tacoma TRD Off-Road',
    budget: 52000,
    timing: 'This week',
    notes: 'Really interested in the TRD package. Wife wants silver.',
    created_at: new Date(Date.now() - 86400000 * 3).toISOString(),
    last_touch: new Date(Date.now() - 3600000).toISOString(),
  },
  {
    id: 'demo2',
    name: 'Sarah Chen',
    phone: '(555) 987-6543',
    email: 'sarah.chen@email.com',
    source: 'referral',
    stage: 'negotiating',
    vin: '',
    vehicle_details: '2025 Chevy Silverado 1500 LTZ',
    budget: 65000,
    timing: 'End of month',
    notes: 'Wants to trade in 2022 F-150. Waiting on appraisal.',
    created_at: new Date(Date.now() - 86400000 * 7).toISOString(),
    last_touch: new Date(Date.now() - 7200000).toISOString(),
  },
  {
    id: 'demo3',
    name: 'Derek Patel',
    phone: '(555) 456-7890',
    email: 'dpatel@email.com',
    source: 'website',
    stage: 'qualified',
    vin: '',
    vehicle_details: '2024 Ford Bronco Wildtrak',
    budget: 58000,
    timing: 'Next 2 weeks',
    notes: 'Pre-approved at $850/mo. Flexible on color.',
    created_at: new Date(Date.now() - 86400000 * 2).toISOString(),
    last_touch: new Date(Date.now() - 86400000).toISOString(),
  },
  {
    id: 'demo4',
    name: 'Lisa Moreno',
    phone: '(555) 321-0987',
    email: 'lisa.m@email.com',
    source: 'phone',
    stage: 'contacted',
    vin: '',
    vehicle_details: '2025 Honda CR-V Hybrid',
    budget: 42000,
    timing: '30 days',
    notes: 'First-time buyer. Needs financing help.',
    created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
    last_touch: new Date(Date.now() - 86400000 * 1).toISOString(),
  },
];
