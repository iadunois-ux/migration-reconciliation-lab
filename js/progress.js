// Best score per scenario, kept in this browser only. Nothing is sent anywhere.
const KEY = 'mrl-best';

export function loadBest() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || {};
  } catch {
    return {};
  }
}

export function saveBest(id, percent) {
  const best = loadBest();
  best[id] = Math.max(percent, best[id] ?? 0);
  try {
    localStorage.setItem(KEY, JSON.stringify(best));
  } catch {
    // Storage is blocked or full: the lab still works, progress is not kept.
  }
}
