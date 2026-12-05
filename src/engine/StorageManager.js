const STORAGE_KEY = 'shadow_switch_save_v1';

const DEFAULT_SAVE = {
  unlockedLevel: 1,
  levels: {
    1: { completed: false, bestScore: 0, bestTime: null, rating: null },
    2: { completed: false, bestScore: 0, bestTime: null, rating: null },
    3: { completed: false, bestScore: 0, bestTime: null, rating: null },
    4: { completed: false, bestScore: 0, bestTime: null, rating: null }
  },
  settings: {
    musicVolume: 0.65,
    sfxVolume: 0.8,
    muted: false,
    forceTouch: false
  }
};

export class StorageManager {
  constructor() {
    this.data = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_SAVE);
      const parsed = JSON.parse(raw);
      return {
        unlockedLevel: Math.max(1, Math.min(4, parsed.unlockedLevel || 1)),
        levels: {
          1: { ...DEFAULT_SAVE.levels[1], ...(parsed.levels?.[1] || {}) },
          2: { ...DEFAULT_SAVE.levels[2], ...(parsed.levels?.[2] || {}) },
          3: { ...DEFAULT_SAVE.levels[3], ...(parsed.levels?.[3] || {}) },
          4: { ...DEFAULT_SAVE.levels[4], ...(parsed.levels?.[4] || {}) }
        },
        settings: {
          ...DEFAULT_SAVE.settings,
          ...(parsed.settings || {})
        }
      };
    } catch {
      return structuredClone(DEFAULT_SAVE);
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
    return this.data.levels[levelId] || DEFAULT_SAVE.levels[1];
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

    if (levelId >= this.data.unlockedLevel && levelId < 4) {
      this.data.unlockedLevel = levelId + 1;
    }
    this.save();
  }

  reset() {
    this.data = structuredClone(DEFAULT_SAVE);
    this.save();
  }
}
