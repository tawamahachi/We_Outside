import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = 'saved_restaurants';

interface SavedEntry {
  slug: string;
  name: string;
  savedAt: string;
}

async function loadAll(): Promise<Record<string, SavedEntry>> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function saveAll(data: Record<string, SavedEntry>): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export async function getSaved(): Promise<SavedEntry[]> {
  const all = await loadAll();
  return Object.values(all).sort(
    (a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime()
  );
}

export async function isSaved(slug: string): Promise<boolean> {
  const all = await loadAll();
  return slug in all;
}

/** Returns the new saved state (true = now saved, false = now removed) */
export async function toggleSave(slug: string, name: string): Promise<boolean> {
  const all = await loadAll();
  if (slug in all) {
    delete all[slug];
    await saveAll(all);
    return false;
  } else {
    all[slug] = { slug, name, savedAt: new Date().toISOString() };
    await saveAll(all);
    return true;
  }
}

export async function clearSaved(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
