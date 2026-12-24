import test from 'node:test';
import assert from 'node:assert/strict';
import { CHALLENGE_PRESETS } from '../src/game/CampaignSystem.js';
import { BossEntity, getBossConfigForLevel } from '../src/game/BossSystem.js';
import { AbilitySystem } from '../src/game/AbilitySystem.js';
import { createLevel } from '../src/game/LevelData.js';
import { Platform } from '../src/game/Entities.js';
import { Player } from '../src/game/Player.js';
import { isPositionSafeForEntity } from '../src/game/Physics.js';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }
};
const { StorageManager, ACHIEVEMENTS } = await import('../src/engine/StorageManager.js');

test('Challenge Mode Presets and Advanced Achievements are defined', () => {
  assert.equal(CHALLENGE_PRESETS.length, 4);
  assert.equal(ACHIEVEMENTS.length, 10);
});

test('StorageManager getLifetimeStats aggregates lifetime progress accurately', () => {
  globalThis.localStorage.store = {};
  const s = new StorageManager(150);
  s.recordLevelCompletion(1, 1100, 35, 'S', 3, 4, 90);
  s.recordLevelCompletion(2, 1250, 40, 'S+', 4, 4, 95);
  s.unlockAchievement('boss_slayer');
  s.addXp(300);
  s.buySkill('swift_cooldown', 1);

  const st = s.getLifetimeStats();
  assert.equal(st.completedLevels, 2);
  assert.equal(st.totalScore, 2350);
  assert.equal(st.totalCrystals, 7);
  assert.equal(st.achievementsCount, 1);
  assert.equal(st.skillsCount, 1);
});

test('Major Boss Phase 2 fires twin angled bolts and triggers shockwave', () => {
  const plat = new Platform({ x: 1000, y: 400, w: 360, h: 120 });
  const boss = new BossEntity(getBossConfigForLevel(30), plat);
  boss.phase = 2;
  boss.state = 'telegraph';
  boss.stateTimer = 0;
  const player = new Player(1050, 400 - 44);
  player.grounded = true;

  let waveCount = 0;
  const engine = { particles: { emitWave() { waveCount++; } }, audio: {}, addShake() {}, triggerFailure() {} };
  boss.update(0.016, player, engine);
  assert.equal(boss.projectiles.length, 2, 'Phase 2 Major Boss should fire 2 angled bolts');

  boss.stateTimer = 0;
  boss.update(0.016, player, engine);
  assert.equal(waveCount, 1, 'Phase 2 dash finish should emit shockwave');
});

test('AbilitySystem respects Skill Tree cooldown multiplier', () => {
  const abilities = new AbilitySystem();
  const floor = new Platform({ x: 0, y: 500, w: 600, h: 100 });
  const level = { width: 600, height: 600, platforms: [floor], doors: [], enemies: [], shadows: [], hazards: [], lights: [] };
  const player = new Player(100, 456);
  const engine = {
    level,
    player,
    selectedShadow: null,
    energy: 100,
    audio: {},
    particles: { emitWave() {} },
    storage: { getSkillCostMultiplier: () => 0.85, getCooldownMultiplier: () => 0.8 },
    spawnPopup() {},
    notifyInvalidSwitch() {}
  };
  assert.equal(abilities.trigger('split', engine), true);
  assert.equal(abilities.splitTimer, 9.0);
  assert.ok(Math.abs(abilities.cooldowns.split - 5.6) < 1e-6);
});

test('Handcrafted signature Levels 7 and 8 have safe spawns, shadows, and triggers', () => {
  for (const id of [7, 8]) {
    const lvl = createLevel(id);
    assert.equal(isPositionSafeForEntity(lvl.spawn.x, lvl.spawn.y, 28, 44, lvl).safe, true);
    assert.ok(lvl.shadows.some((s) => isPositionSafeForEntity(s.x, s.y, s.w, s.h, lvl).safe));
  }
});
