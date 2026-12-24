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
  const storage = new StorageManager(6);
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

test('sequential unlocking, persistence across reload, and tamper/corruption protection', () => {
  globalThis.localStorage.store = {};
  const s1 = new StorageManager(6);

  // 1. Initially only Level 1 is unlocked
  assert.equal(s1.isLevelUnlocked(1), true);
  for (let id = 2; id <= 6; id++) {
    assert.equal(s1.isLevelUnlocked(id), false, `Level ${id} must start locked`);
  }

  // 2. Completing each level unlocks only the next level
  for (let id = 1; id <= 6; id++) {
    s1.recordLevelCompletion(id, 1000 + id * 50, 40, 'S', 4, 4, 95);
    if (id < 6) {
      assert.equal(s1.isLevelUnlocked(id + 1), true, `Completing ${id} unlocks ${id + 1}`);
      for (let j = id + 2; j <= 6; j++) {
        assert.equal(s1.isLevelUnlocked(j), false, `Level ${j} stays locked`);
      }
    }
  }
  assert.equal(s1.getCompletedCount(), 6);

  // 3. Reloading preserves progress
  const s2 = new StorageManager(6);
  assert.equal(s2.getCompletedCount(), 6);
  assert.equal(s2.isLevelUnlocked(6), true);

  // 4. Tampering localStorage unlockedLevel without completing previous levels is blocked
  globalThis.localStorage.setItem(
    'shadow_switch_save_v1',
    JSON.stringify({ unlockedLevel: 6, levels: { 1: { completed: false } } })
  );
  const s3 = new StorageManager(6);
  assert.equal(s3.data.unlockedLevel, 1);
  assert.equal(s3.isLevelUnlocked(2), false);

  // 5. Corrupted localStorage falls back safely
  globalThis.localStorage.setItem('shadow_switch_save_v1', '{invalid-json');
  const s4 = new StorageManager(6);
  assert.equal(s4.isLevelUnlocked(1), true);
  assert.equal(s4.isLevelUnlocked(2), false);
});
