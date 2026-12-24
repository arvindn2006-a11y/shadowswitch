import test from 'node:test';
import assert from 'node:assert/strict';
import { AbilitySystem } from '../src/game/AbilitySystem.js';
import { Platform, Enemy } from '../src/game/Entities.js';
import { Player } from '../src/game/Player.js';
import { ShadowTarget } from '../src/game/ShadowEntity.js';

function makeMockEngine() {
  const floor = new Platform({ x: 0, y: 500, w: 800, h: 100 });
  const player = new Player(100, 456);
  const shadow = new ShadowTarget(320, 456, { mode: 'anchor' });
  const enemy = new Enemy({ x: 200, y: 462, minX: 160, maxX: 280 });
  const level = {
    width: 800,
    height: 600,
    platforms: [floor],
    doors: [],
    enemies: [enemy],
    shadows: [shadow],
    hazards: [],
    lights: []
  };
  return {
    level,
    player,
    selectedShadow: shadow,
    energy: 100,
    audio: {},
    particles: { emitWave() {} },
    storage: { getSkillCostMultiplier: () => 1 },
    spawnPopup() {},
    notifyInvalidSwitch() {}
  };
}

test('AbilitySystem executes Shadow Echo, Possess, Split, and Rift with energy & cooldowns', () => {
  const abilities = new AbilitySystem();
  const engine = makeMockEngine();

  // Record movement frames for Echo
  for (let i = 0; i < 15; i++) {
    engine.player.x += 2;
    abilities.update(1 / 60, engine);
  }
  assert.equal(abilities.trigger('echo', engine), true);
  assert.ok(abilities.activeEcho !== null);
  assert.equal(engine.energy, 80);

  // Possess nearby enemy
  assert.equal(abilities.trigger('possess', engine), true);
  assert.equal(engine.level.enemies[0].possessed, true);

  // Split creates temporary duplicate shadow
  const prevCount = engine.level.shadows.length;
  assert.equal(abilities.trigger('split', engine), true);
  assert.equal(engine.level.shadows.length, prevCount + 1);

  // Rift creates paired portals
  assert.equal(abilities.trigger('rift', engine), true);
  assert.ok(abilities.activeRift !== null);
});

test('Player supports double-jump in mid-air', () => {
  const floor = new Platform({ x: 0, y: 500, w: 800, h: 100 });
  const level = { width: 800, height: 600, platforms: [floor], doors: [] };
  const player = new Player(100, 456);
  player.grounded = true;
  const jumpInput = { isLeft: () => false, isRight: () => false, isJumpPressed: () => true, isJumpHeld: () => true };
  player.update(1 / 60, jumpInput, level, null, null);
  assert.equal(player.grounded, false);
  assert.equal(player.airJumpsLeft, 1);

  // Air jump
  player.vy = 50;
  player.update(1 / 60, jumpInput, level, null, null);
  assert.ok(player.vy < 0, 'Double jump should propel upward');
  assert.equal(player.airJumpsLeft, 0);
});
