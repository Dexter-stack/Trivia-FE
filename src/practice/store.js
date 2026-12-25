// Downloaded practice packs, kept in localStorage under one key so they
// survive with no connection. They hold ANSWERS (see check.js), but only
// for practice puzzles, which never count for anything.
const KEY = 'rebus.practice.v1';

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readAll() {
  try {
    const raw = storage()?.getItem(KEY);
    const data = raw ? JSON.parse(raw) : null;
    return data && typeof data.packs === 'object' && data.packs ? data.packs : {};
  } catch {
    return {};
  }
}

function writeAll(packs) {
  storage()?.setItem(KEY, JSON.stringify({ packs }));
}

/** @returns {{ category: string, version: string, savedAt: string, puzzles: object[] }[]} saved packs, by category name */
export function savedPacks() {
  return Object.values(readAll()).sort((a, b) => a.category.localeCompare(b.category));
}

export function savedPack(category) {
  return readAll()[category] ?? null;
}

/** Saves (or replaces) a pack. Throws if the browser refuses (storage full or blocked). */
export function savePack(pack) {
  const packs = readAll();
  packs[pack.category] = { ...pack, savedAt: new Date().toISOString() };
  writeAll(packs);
}

export function removePack(category) {
  const packs = readAll();
  delete packs[category];
  writeAll(packs);
}
