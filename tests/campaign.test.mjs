import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTS, SKILL_TREE, COSMETICS, ENDINGS, getActForWorld, getDailyTrialLevelId } from '../src/game/CampaignSystem.js';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }
};
const { StorageManager } = await import('../src/engine/StorageManager.js');

test('CampaignSystem defines 5 Acts, 3 Endings, 4 Skills, and 3 Cosmetics', () => {
  assert.equal(ACTS.length, 5);
  assert.equal(Object.keys(ENDINGS).length, 3);
  assert.equal(SKILL_TREE.length, 4);
  assert.equal(COSMETICS.length, 3);
  assert.equal(getActForWorld(1).id, 1);
  assert.equal(getActForWorld(15).id, 5);
  const daily = getDailyTrialLevelId(150);
  assert.ok(daily >= 1 && daily <= 150);
});

test('StorageManager XP, Skill Tree, and bonus getters work cleanly', () => {
  globalThis.localStorage.store = {};
  const s = new StorageManager(150);
  assert.equal(s.addXp(300), true);
  assert.equal(s.data.skillPoints, 1);
  assert.equal(s.buySkill('energy_efficiency', 1), true);
  assert.equal(s.getSkillCostMultiplier(), 0.85);
  assert.equal(s.buySkill('max_energy', 1), false, 'Should fail with 0 SP');
});
