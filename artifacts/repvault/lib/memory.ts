import AsyncStorage from '@react-native-async-storage/async-storage';

export interface UserMemory {
  id: string;
  content: string;
  category: 'preference' | 'procedure' | 'reminder' | 'fact' | 'script';
  created_at: string;
}

const MEMORY_KEY = 'repvault_memories';

export const memoryDB = {
  async getAll(): Promise<UserMemory[]> {
    const data = await AsyncStorage.getItem(MEMORY_KEY);
    return data ? JSON.parse(data) : [];
  },

  async save(content: string, category: UserMemory['category'] = 'preference'): Promise<UserMemory> {
    const memories = await memoryDB.getAll();
    const memory: UserMemory = {
      id: Date.now().toString() + Math.random().toString(36).slice(2, 7),
      content,
      category,
      created_at: new Date().toISOString(),
    };
    memories.unshift(memory);
    await AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(memories.slice(0, 60)));
    return memory;
  },

  async delete(id: string): Promise<void> {
    const memories = await memoryDB.getAll();
    await AsyncStorage.setItem(MEMORY_KEY, JSON.stringify(memories.filter((m) => m.id !== id)));
  },

  async formatForPrompt(): Promise<string> {
    const memories = await memoryDB.getAll();
    if (memories.length === 0) return '';
    return (
      '\n\nYour saved memories & preferences (reference naturally in conversation):\n' +
      memories
        .slice(0, 15)
        .map((m) => `• [${m.category}] ${m.content}`)
        .join('\n')
    );
  },
};
