import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { localDB, MOCK_LEADS } from '../lib/storage';
import { Lead, Activity, Deal, UserSettings, CommissionFormula, DealerFees, FollowUpSequence } from '../lib/supabase';

interface CommissionEstimate {
  frontGross: number;
  commission: number;
  isUsingFormula: boolean;
}

interface AppContextType {
  leads: Lead[];
  activities: Activity[];
  deals: Deal[];
  settings: UserSettings;
  isLoading: boolean;
  isDemoMode: boolean;

  refreshLeads: () => Promise<void>;
  refreshActivities: () => Promise<void>;
  refreshDeals: () => Promise<void>;
  createLead: (lead: Omit<Lead, 'id' | 'created_at' | 'last_touch' | 'user_id'>) => Promise<Lead>;
  updateLead: (id: string, updates: Partial<Lead>) => Promise<void>;
  deleteLead: (id: string) => Promise<void>;
  createActivity: (activity: Omit<Activity, 'id'>) => Promise<Activity>;
  updateSettings: (updates: Partial<UserSettings>) => Promise<void>;
  updateCommissionFormula: (formula: Partial<CommissionFormula>) => Promise<void>;
  updateDealerFees: (fees: Partial<DealerFees>) => Promise<void>;
  updateFollowUpSequence: (sequence: FollowUpSequence) => Promise<void>;
  estimateCommission: (salePrice: number, invoice: number, backEndGross?: number) => CommissionEstimate;
  calcOTDPrice: (vehiclePrice: number, tradeIn: number, downPayment: number) => { otdPrice: number; fees: Record<string, number>; taxAmount: number };
  loadDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

const AppContext = createContext<AppContextType | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [leads, setLeads] = useState<Lead[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [deals, setDeals] = useState<Deal[]>([]);
  const [settings, setSettings] = useState<UserSettings>({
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
    commission_formula: {
      front_end_pct: 25,
      back_end_pct: 5,
      mini_flat: 150,
      pack_amount: 500,
      tier_bonuses: [{ units: 10, bonus: 100 }, { units: 15, bonus: 200 }],
    },
    dealer_fees: { doc_fee: 399, title_fee: 150, tax_rate: 8.25, store_pack: 0 },
    follow_up_sequences: [],
    first_launch: true,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);

  useEffect(() => {
    loadInitialData();
  }, []);

  async function loadInitialData() {
    setIsLoading(true);
    try {
      const [leadsData, activitiesData, dealsData, settingsData] = await Promise.all([
        localDB.leads.getAll(),
        localDB.activities.getAll(),
        localDB.deals.getAll(),
        localDB.settings.get(),
      ]);
      setLeads(leadsData);
      setActivities(activitiesData);
      setDeals(dealsData);
      setSettings(settingsData);
    } catch (e) {
      console.error('Error loading data:', e);
    } finally {
      setIsLoading(false);
    }
  }

  async function refreshLeads() {
    const data = await localDB.leads.getAll();
    setLeads(data);
  }

  async function refreshActivities() {
    const data = await localDB.activities.getAll();
    setActivities(data);
  }

  async function refreshDeals() {
    const data = await localDB.deals.getAll();
    setDeals(data);
  }

  async function createLead(lead: Omit<Lead, 'id' | 'created_at' | 'last_touch' | 'user_id'>): Promise<Lead> {
    const newLead = await localDB.leads.create(lead);
    setLeads((prev) => [...prev, newLead]);
    return newLead;
  }

  async function updateLead(id: string, updates: Partial<Lead>) {
    await localDB.leads.update(id, updates);
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...updates } : l)));
  }

  async function deleteLead(id: string) {
    await localDB.leads.delete(id);
    setLeads((prev) => prev.filter((l) => l.id !== id));
  }

  async function createActivity(activity: Omit<Activity, 'id'>): Promise<Activity> {
    const newActivity = await localDB.activities.create(activity);
    setActivities((prev) => [...prev, newActivity]);
    setLeads((prev) =>
      prev.map((l) => (l.id === activity.lead_id ? { ...l, last_touch: activity.timestamp } : l))
    );
    return newActivity;
  }

  async function updateSettings(updates: Partial<UserSettings>) {
    const updated = await localDB.settings.update(updates);
    setSettings(updated);
  }

  async function updateCommissionFormula(formula: Partial<CommissionFormula>) {
    const merged = { ...settings.commission_formula, ...formula };
    await updateSettings({ commission_formula: merged });
  }

  async function updateDealerFees(fees: Partial<DealerFees>) {
    const merged = { ...settings.dealer_fees, ...fees };
    await updateSettings({ dealer_fees: merged });
  }

  async function updateFollowUpSequence(sequence: FollowUpSequence) {
    const updated = settings.follow_up_sequences.map((s) =>
      s.lead_type === sequence.lead_type ? sequence : s
    );
    if (!updated.find((s) => s.lead_type === sequence.lead_type)) {
      updated.push(sequence);
    }
    await updateSettings({ follow_up_sequences: updated });
  }

  function estimateCommission(salePrice: number, invoice: number, backEndGross: number = 0): CommissionEstimate {
    const { front_end_pct, back_end_pct, mini_flat, pack_amount } = settings.commission_formula;
    const frontGross = Math.max(0, salePrice - invoice - pack_amount);
    const frontComm = frontGross * (front_end_pct / 100);
    const backComm = backEndGross * (back_end_pct / 100);
    const total = Math.max(frontComm + backComm, mini_flat);
    return { frontGross, commission: total, isUsingFormula: true };
  }

  function calcOTDPrice(vehiclePrice: number, tradeIn: number, downPayment: number) {
    const { doc_fee, title_fee, tax_rate, store_pack } = settings.dealer_fees;
    const basePrice = vehiclePrice - tradeIn;
    const taxAmount = (basePrice * tax_rate) / 100;
    const fees = {
      'Doc Fee': doc_fee,
      'Title & Registration': title_fee,
      'Sales Tax': taxAmount,
      ...(store_pack > 0 ? { 'Store Pack': store_pack } : {}),
    };
    const totalFees = doc_fee + title_fee + taxAmount + store_pack;
    const otdPrice = basePrice + totalFees - downPayment;
    return { otdPrice, fees, taxAmount };
  }

  async function loadDemoData() {
    const existing = await localDB.leads.getAll();
    if (existing.length === 0) {
      for (const lead of MOCK_LEADS) {
        const { id, ...rest } = lead;
        await localDB.leads.create(rest);
      }
    }
    setIsDemoMode(true);
    await refreshLeads();
  }

  async function clearDemoData() {
    await AsyncStorage.multiRemove(['repvault_leads', 'repvault_activities', 'repvault_deals']);
    setLeads([]);
    setActivities([]);
    setDeals([]);
    setIsDemoMode(false);
  }

  async function completeOnboarding() {
    await updateSettings({ first_launch: false });
  }

  return (
    <AppContext.Provider
      value={{
        leads, activities, deals, settings, isLoading, isDemoMode,
        refreshLeads, refreshActivities, refreshDeals,
        createLead, updateLead, deleteLead, createActivity,
        updateSettings, updateCommissionFormula, updateDealerFees, updateFollowUpSequence,
        estimateCommission, calcOTDPrice,
        loadDemoData, clearDemoData, completeOnboarding,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
