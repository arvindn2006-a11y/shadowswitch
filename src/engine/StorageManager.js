import { LEVEL_META } from '../game/LevelData.js';
import { LEVELS_PER_WORLD } from '../game/WorldData.js';

const STORAGE_KEY = 'shadow_switch_save_v1';

export const ACHIEVEMENTS = [
  { id: 'first_switch', name: 'Shadow Walker', desc: 'Execute your first Shadow Switch' },
  { id: 'crystal_hunter', name: 'Crystal Seeker', desc: 'Collect every crystal in a trial' },
  { id: 'untouchable', name: 'Untouchable', desc: 'Complete a trial with full health' },
  { id: 'speedrunner', name: 'Swift Phantom', desc: 'Clear a trial in under 45 seconds' },
  { id: 'fortress_conqueror', name: 'Master of Shadows', desc: 'Complete the final trial' },
  { id: 'boss_slayer', name: 'Guardian Bane', desc: 'Defeat a World Guardian or Major Boss' },
  { id: 'world_conqueror', name: 'World Conqueror', desc: 'Clear all 10 trials in any World' },
  { id: 'skill_master', name: 'Shadow Adept', desc: 'Unlock all 4 Shadow Skill Tree upgrades' },
  { id: 'endless_survivor', name: 'Endless Wanderer', desc: 'Reach a streak of 5 in Endless Shadow' },
  { id: 'challenge_victor', name: 'Iron Challenger', desc: 'Complete a trial with a Challenge Preset' }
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
  difficulty: 'normal',
  textSize: 'normal',
  tutorialSeen: false,
  keybindings: { ...DEFAULT_KEYBINDINGS }
};

function createDefaultSave(levelCount) {
  return {
    unlockedLevel: 1,
    levels: {},
    worldRewards: {},
    achievements: {},
    xp: 0,
    skillPoints: 0,
    skills: {},
    cosmetic: 'crimson',
    endingChoice: 'harmony',
    newGamePlusUnlocked: false,
    endlessBest: 0,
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
      if (parsed.levels) {
        for (const key of Object.keys(parsed.levels)) {
          const rec = parsed.levels[key];
          if (rec && (rec.completed || rec.bestScore > 0)) {
            levels[key] = { ...DEFAULT_LEVEL_RECORD, ...rec };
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

      const worldRewards = { ...(parsed.worldRewards || {}) };
      const totalWorlds = Math.ceil(this.levelCount / LEVELS_PER_WORLD);
      for (let w = 1; w <= totalWorlds; w++) {
        const endId = Math.min(this.levelCount, w * LEVELS_PER_WORLD);
        let allDone = true;
        for (let id = (w - 1) * LEVELS_PER_WORLD + 1; id <= endId; id++) {
          if (!levels[id]?.completed) {
            allDone = false;
            break;
          }
        }
        if (allDone && !worldRewards[w]) {
          worldRewards[w] = Date.now();
        }
      }

      return {
        unlockedLevel: Math.max(1, Math.min(this.levelCount, sequentialUnlocked)),
        levels,
        worldRewards,
        achievements: { ...(parsed.achievements || {}) },
        xp: parsed.xp || 0,
        skillPoints: parsed.skillPoints || 0,
        skills: { ...(parsed.skills || {}) },
        cosmetic: parsed.cosmetic || 'crimson',
        endingChoice: parsed.endingChoice || 'harmony',
        newGamePlusUnlocked: !!parsed.newGamePlusUnlocked,
        endlessBest: parsed.endlessBest || 0,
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

  isWorldUnlocked(worldId) {
    if (worldId <= 1) return true;
    const firstLevelInWorld = (worldId - 1) * LEVELS_PER_WORLD + 1;
    return firstLevelInWorld <= this.data.unlockedLevel;
  }

  getWorldProgress(worldId) {
    const startId = (worldId - 1) * LEVELS_PER_WORLD + 1;
    const endId = Math.min(this.levelCount, worldId * LEVELS_PER_WORLD);
    const total = Math.max(1, endId - startId + 1);
    let completed = 0;
    for (let id = startId; id <= endId; id++) {
      if (this.data.levels[id]?.completed) completed++;
    }
    return {
      worldId,
      startId,
      endId,
      completed,
      total,
      percent: Math.round((completed / total) * 100),
      unlocked: this.isWorldUnlocked(worldId),
      rewardUnlocked: !!(this.data.worldRewards?.[worldId] || completed === total)
    };
  }

  getCompletedCount() {
    let count = 0;
    for (let id = 1; id <= this.levelCount; id++) {
      if (this.data.levels[id]?.completed) count++;
    }
    return count;
  }

  getOverallProgressPercent() {
    return Math.round((this.getCompletedCount() / this.levelCount) * 100);
  }

  getLifetimeStats() {
    let totalScore = 0;
    let totalTime = 0;
    let totalCrystals = 0;
    let completedLevels = 0;
    for (let id = 1; id <= this.levelCount; id++) {
      const rec = this.data.levels[id];
      if (rec?.completed) {
        completedLevels++;
        totalScore += rec.bestScore || 0;
        totalTime += rec.bestTime || 0;
        totalCrystals += rec.bestCrystals || 0;
      }
    }
    const worldRewardsCount = Object.keys(this.data.worldRewards || {}).length;
    const achievementsCount = Object.keys(this.data.achievements || {}).length;
    const skillsCount = Object.keys(this.data.skills || {}).length;
    return {
      completedLevels,
      totalLevels: this.levelCount,
      progressPercent: this.getOverallProgressPercent(),
      totalScore,
      totalTime,
      totalCrystals,
      worldRewardsCount,
      achievementsCount,
      skillsCount,
      xp: this.data.xp || 0,
      endlessBest: this.data.endlessBest || 0
    };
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

    const worldId = Math.ceil(levelId / LEVELS_PER_WORLD);
    const wp = this.getWorldProgress(worldId);
    let worldJustCompleted = false;
    if (wp.completed === wp.total) {
      if (!this.data.worldRewards) this.data.worldRewards = {};
      if (!this.data.worldRewards[worldId]) {
        this.data.worldRewards[worldId] = Date.now();
        worldJustCompleted = true;
      }
    }
    this.save();
    return { worldId, worldJustCompleted };
  }

  unlockAchievement(id) {
    if (!this.data.achievements) this.data.achievements = {};
    if (this.data.achievements[id]) return false;
    this.data.achievements[id] = Date.now();
    this.save();
    return true;
  }

  addXp(amount) {
    const prevLevel = Math.floor((this.data.xp || 0) / 250);
    this.data.xp = (this.data.xp || 0) + amount;
    const newLevel = Math.floor(this.data.xp / 250);
    if (newLevel > prevLevel) {
      this.data.skillPoints = (this.data.skillPoints || 0) + (newLevel - prevLevel);
    }
    this.save();
    return newLevel > prevLevel;
  }

  buySkill(skillId, cost = 1) {
    if (!this.data.skills) this.data.skills = {};
    if (this.data.skills[skillId] || (this.data.skillPoints || 0) < cost) return false;
    this.data.skillPoints -= cost;
    this.data.skills[skillId] = true;
    this.save();
    return true;
  }

  getSkillCostMultiplier() {
    return this.data.skills?.energy_efficiency ? 0.85 : 1;
  }

  getBonusMaxEnergy() {
    return this.data.skills?.max_energy ? 25 : 0;
  }

  getCooldownMultiplier() {
    return this.data.skills?.swift_cooldown ? 0.8 : 1;
  }

  getBonusHealth() {
    return this.data.skills?.vital_cloak ? 1 : 0;
  }

  reset() {
    this.data = createDefaultSave(this.levelCount);
    this.save();
  }
}
