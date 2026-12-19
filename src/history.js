const STORAGE_KEY = 'tarja-pallet-history-v1';
const MAX_ITEMS = 40;

export function loadHistory() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, MAX_ITEMS)));
}

export function addHistoryItem(item) {
  const items = loadHistory().filter((entry) => entry.code !== item.code || entry.mode !== item.mode);
  items.unshift({
    ...item,
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    at: new Date().toISOString()
  });
  saveHistory(items);
  return items;
}

export function clearHistory() {
  localStorage.removeItem(STORAGE_KEY);
  return [];
}
