import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }
};

const { StorageManager } = await import('../src/engine/StorageManager.js');

test('StorageManager persists crystals, accuracy, achievements, and dynamic unlocks', () => {
  globalThis.localStorage.store = {};
  const storage = new StorageManager(150);
  storage.recordLevelCompletion(1, 1300, 42, 'S+', 4, 4, 92);
  const rec = storage.getLevelRecord(1);
  assert.equal(rec.completed, true);
  assert.equal(rec.bestScore, 1300);
  assert.equal(rec.bestCrystals, 4);
  assert.equal(rec.totalCrystals, 4);
  assert.equal(rec.bestAccuracy, 92);
  assert.equal(storage.data.unlockedLevel, 2);

  assert.equal(storage.unlockAchievement('first_switch'), true);
  assert.equal(storage.unlockAchievement('first_switch'), false);
});

test('sequential 1..150 unlocking, world unlocking, rewards, and v1 migration', () => {
  globalThis.localStorage.store = {};
  const s1 = new StorageManager(150);

  assert.equal(s1.isLevelUnlocked(1), true);
  assert.equal(s1.isLevelUnlocked(2), false);
  assert.equal(s1.isWorldUnlocked(1), true);
  assert.equal(s1.isWorldUnlocked(2), false);

  // Complete World 1 (Levels 1..10)
  for (let id = 1; id <= 10; id++) {
    const res = s1.recordLevelCompletion(id, 1000 + id * 20, 40, 'S', 2, 2, 95);
    assert.equal(res.worldJustCompleted, id === 10);
  }
  assert.equal(s1.isWorldUnlocked(2), true);
  assert.equal(s1.isLevelUnlocked(11), true);
  assert.equal(s1.isLevelUnlocked(12), false);
  assert.equal(s1.getWorldProgress(1).percent, 100);
  assert.equal(s1.getWorldProgress(1).rewardUnlocked, true);

  // Reload preserves all 150-level & world progress
  const s2 = new StorageManager(150);
  assert.equal(s2.getCompletedCount(), 10);
  assert.equal(s2.isWorldUnlocked(2), true);
  assert.equal(s2.isLevelUnlocked(11), true);

  // Legacy 6-level v1 save migration preserves completed 1..6 and unlocks Level 7
  globalThis.localStorage.setItem(
    'shadow_switch_save_v1',
    JSON.stringify({
      unlockedLevel: 6,
      levels: {
        1: { completed: true, bestScore: 900 },
        2: { completed: true, bestScore: 900 },
        3: { completed: true, bestScore: 900 },
        4: { completed: true, bestScore: 900 },
        5: { completed: true, bestScore: 900 },
        6: { completed: true, bestScore: 900 }
      }
    })
  );
  const s3 = new StorageManager(150);
  assert.equal(s3.getCompletedCount(), 6);
  assert.equal(s3.data.unlockedLevel, 7);
  assert.equal(s3.isLevelUnlocked(7), true);
});
