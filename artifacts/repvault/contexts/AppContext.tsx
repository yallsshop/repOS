import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'react-native';
import { localDB, MOCK_LEADS } from '../lib/storage';
import { Lead, Activity, Deal, UserSettings } from '../lib/supabase';

interface AppContextType {
  leads: Lead[];
  activities: Activity[];
  deals: Deal[];
  settings: UserSettings;
  isLoading: boolean;
  isDemoMode: boolean;

  refreshLeads: () => Promise<void>;
  refreshActivities: () => Promise<void>;
  createLead: (lead: Omit<Lead, 'id' | 'created_at' | 'last_touch' | 'user_id'>) => Promise<Lead>;
  updateLead: (id: string, updates: Partial<Lead>) => Promise<void>;
  deleteLead: (id: string) => Promise<void>;
  createActivity: (activity: Omit<Activity, 'id'>) => Promise<Activity>;
  updateSettings: (updates: Partial<UserSettings>) => Promise<void>;
  loadDemoData: () => Promise<void>;
  clearDemoData: () => Promise<void>;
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

  async function createLead(lead: Omit<Lead, 'id' | 'created_at' | 'last_touch' | 'user_id'>): Promise<Lead> {
    const newLead = await localDB.leads.create(lead);
    setLeads((prev) => [...prev, newLead]);
    return newLead;
  }

  async function updateLead(id: string, updates: Partial<Lead>) {
    await localDB.leads.update(id, updates);
    setLeads((prev) => prev.map((l) => l.id === id ? { ...l, ...updates } : l));
  }

  async function deleteLead(id: string) {
    await localDB.leads.delete(id);
    setLeads((prev) => prev.filter((l) => l.id !== id));
  }

  async function createActivity(activity: Omit<Activity, 'id'>): Promise<Activity> {
    const newActivity = await localDB.activities.create(activity);
    setActivities((prev) => [...prev, newActivity]);
    setLeads((prev) => prev.map((l) =>
      l.id === activity.lead_id ? { ...l, last_touch: activity.timestamp } : l
    ));
    return newActivity;
  }

  async function updateSettings(updates: Partial<UserSettings>) {
    const updated = await localDB.settings.update(updates);
    setSettings(updated);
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
    await AsyncStorage.multiRemove([
      'repvault_leads',
      'repvault_activities',
      'repvault_deals',
    ]);
    setLeads([]);
    setActivities([]);
    setDeals([]);
    setIsDemoMode(false);
  }

  return (
    <AppContext.Provider value={{
      leads, activities, deals, settings, isLoading, isDemoMode,
      refreshLeads, refreshActivities,
      createLead, updateLead, deleteLead, createActivity,
      updateSettings, loadDemoData, clearDemoData,
    }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
