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
