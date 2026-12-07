import { LEVEL_META } from '../game/LevelData.js';

const STORAGE_KEY = 'shadow_switch_save_v1';

const DEFAULT_LEVEL_RECORD = {
  completed: false,
  bestScore: 0,
  bestTime: null,
  rating: null
};

const DEFAULT_SETTINGS = {
  musicVolume: 0.65,
  sfxVolume: 0.8,
  muted: false,
  forceTouch: false,
  haptics: true,
  screenShake: true
};

function createDefaultSave(levelCount) {
  const levels = {};
  for (let id = 1; id <= levelCount; id++) {
    levels[id] = { ...DEFAULT_LEVEL_RECORD };
  }
  return {
    unlockedLevel: 1,
    levels,
    settings: { ...DEFAULT_SETTINGS }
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
      return {
        unlockedLevel: Math.max(1, Math.min(this.levelCount, parsed.unlockedLevel || 1)),
        levels,
        settings: {
          ...DEFAULT_SETTINGS,
          ...(parsed.settings || {})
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
    return levelId <= this.data.unlockedLevel;
  }

  getLevelRecord(levelId) {
    return this.data.levels[levelId] || { ...DEFAULT_LEVEL_RECORD };
  }

  recordLevelCompletion(levelId, score, time, rating) {
    const prev = this.getLevelRecord(levelId);
    const bestScore = Math.max(prev.bestScore || 0, score);
    const bestTime = prev.bestTime === null ? time : Math.min(prev.bestTime, time);
    const ratingOrder = { 'S+': 6, S: 5, A: 4, B: 3, C: 2, D: 1 };
    const bestRating =
      !prev.rating || (ratingOrder[rating] || 0) >= (ratingOrder[prev.rating] || 0)
        ? rating
        : prev.rating;

    this.data.levels[levelId] = {
      completed: true,
      bestScore,
      bestTime,
      rating: bestRating
    };

    if (levelId >= this.data.unlockedLevel && levelId < this.levelCount) {
      this.data.unlockedLevel = levelId + 1;
    }
    this.save();
  }

  reset() {
    this.data = createDefaultSave(this.levelCount);
    this.save();
  }
}
