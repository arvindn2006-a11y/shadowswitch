import { LEVEL_META } from '../game/LevelData.js';

const STORAGE_KEY = 'shadow_switch_save_v1';

export const ACHIEVEMENTS = [
  { id: 'first_switch', name: 'Shadow Walker', desc: 'Execute your first Shadow Switch' },
  { id: 'crystal_hunter', name: 'Crystal Seeker', desc: 'Collect every crystal in a trial' },
  { id: 'untouchable', name: 'Untouchable', desc: 'Complete a trial with full health' },
  { id: 'speedrunner', name: 'Swift Phantom', desc: 'Clear a trial in under 45 seconds' },
  { id: 'fortress_conqueror', name: 'Master of Shadows', desc: 'Complete the final trial' }
];

const DEFAULT_LEVEL_RECORD = {
  completed: false,
  bestScore: 0,
  bestTime: null,
  rating: null,
  bestCrystals: 0,
  totalCrystals: 0,
  bestAccuracy: 0
};

export const DEFAULT_KEYBINDINGS = {
  left: 'KeyA',
  right: 'KeyD',
  jump: 'Space',
  switch: 'KeyE',
  restart: 'KeyR'
};

const DEFAULT_SETTINGS = {
  musicVolume: 0.65,
  sfxVolume: 0.8,
  muted: false,
  forceTouch: false,
  haptics: true,
  screenShake: true,
  speedrunMode: false,
  highContrast: false,
  tutorialSeen: false,
  keybindings: { ...DEFAULT_KEYBINDINGS }
};

function createDefaultSave(levelCount) {
  const levels = {};
  for (let id = 1; id <= levelCount; id++) {
    levels[id] = { ...DEFAULT_LEVEL_RECORD };
  }
  return {
    unlockedLevel: 1,
    levels,
    achievements: {},
    settings: { ...DEFAULT_SETTINGS, keybindings: { ...DEFAULT_KEYBINDINGS } }
  };
}

export class StorageManager {
  constructor(levelCount = LEVEL_META.length) {
    this.levelCount = Math.max(1, levelCount);
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave(this.levelCount);
      const parsed = JSON.parse(raw);
      const levels = {};
      for (let id = 1; id <= this.levelCount; id++) {
        levels[id] = { ...DEFAULT_LEVEL_RECORD, ...(parsed.levels?.[id] || {}) };
      }
      if (parsed.levels) {
        for (const key of Object.keys(parsed.levels)) {
          if (!levels[key]) {
            levels[key] = { ...DEFAULT_LEVEL_RECORD, ...parsed.levels[key] };
          }
        }
      }
      // Enforce sequential unlocking based on actual completed levels (prevents tampering)
      let sequentialUnlocked = 1;
      for (let id = 1; id < this.levelCount; id++) {
        if (levels[id]?.completed) {
          sequentialUnlocked = id + 1;
        } else {
          break;
        }
      }

      return {
        unlockedLevel: Math.max(1, Math.min(this.levelCount, sequentialUnlocked)),
        levels,
        achievements: { ...(parsed.achievements || {}) },
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings || {}),
          keybindings: {
            ...DEFAULT_KEYBINDINGS,
            ...(parsed.settings?.keybindings || {})
          }
        }
      };
    } catch {
      return createDefaultSave(this.levelCount);
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  getSettings() {
    return this.data.settings;
  }

  updateSettings(partial) {
    this.data.settings = { ...this.data.settings, ...partial };
    this.save();
  }

  isLevelUnlocked(levelId) {
    return levelId >= 1 && levelId <= this.levelCount && levelId <= this.data.unlockedLevel;
  }

  getCompletedCount() {
    let count = 0;
    for (let id = 1; id <= this.levelCount; id++) {
      if (this.data.levels[id]?.completed) count++;
    }
    return count;
  }

  getLevelRecord(levelId) {
    return this.data.levels[levelId] || { ...DEFAULT_LEVEL_RECORD };
  }

  recordLevelCompletion(levelId, score, time, rating, crystals = 0, totalCrystals = 0, accuracy = 100) {
    const prev = this.getLevelRecord(levelId);
    const bestScore = Math.max(prev.bestScore || 0, score);
    const bestTime = prev.bestTime === null ? time : Math.min(prev.bestTime, time);
    const bestCrystals = Math.max(prev.bestCrystals || 0, crystals);
    const bestAccuracy = Math.max(prev.bestAccuracy || 0, accuracy);
    const ratingOrder = { 'S+': 6, S: 5, A: 4, B: 3, C: 2, D: 1 };
    const bestRating =
      !prev.rating || (ratingOrder[rating] || 0) >= (ratingOrder[prev.rating] || 0)
        ? rating
        : prev.rating;

    this.data.levels[levelId] = {
      completed: true,
      bestScore,
      bestTime,
      rating: bestRating,
      bestCrystals,
      totalCrystals: totalCrystals || prev.totalCrystals || 0,
      bestAccuracy
    };

    if (levelId >= this.data.unlockedLevel && levelId < this.levelCount) {
      this.data.unlockedLevel = levelId + 1;
    }
    this.save();
  }

  unlockAchievement(id) {
    if (!this.data.achievements) this.data.achievements = {};
    if (this.data.achievements[id]) return false;
    this.data.achievements[id] = Date.now();
    this.save();
    return true;
  }

  reset() {
    this.data = createDefaultSave(this.levelCount);
    this.save();
  }
}
