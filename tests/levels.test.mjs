import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel, LEVEL_META, getLevelCount, isFinalLevel } from '../src/game/LevelData.js';
import { WORLDS, LEVELS_PER_WORLD } from '../src/game/WorldData.js';
import { isPositionSafeForEntity } from '../src/game/Physics.js';
import { Hazard } from '../src/game/Entities.js';

test('dynamic level registry exposes 15 worlds and 150 levels', () => {
  assert.equal(WORLDS.length, 15);
  assert.equal(LEVELS_PER_WORLD, 10);
  assert.equal(getLevelCount(), 150);
  assert.equal(LEVEL_META.length, 150);
  assert.equal(isFinalLevel(150), true);
  assert.equal(isFinalLevel(149), false);
});

test('all 150 levels have valid spawns, safe shadows, exits, and wired triggers', () => {
  for (let id = 1; id <= getLevelCount(); id++) {
    const level = createLevel(id);
    assert.equal(level.id, id);
    assert.ok(level.platforms.length > 0, `Level ${id} missing platforms`);
    assert.ok(level.shadows.length > 0, `Level ${id} missing shadows`);
    assert.ok(level.exit, `Level ${id} missing exit`);

    const spawnCheck = isPositionSafeForEntity(level.spawn.x, level.spawn.y, 28, 44, level);
    assert.equal(spawnCheck.safe, true, `Level ${id} spawn invalid: ${spawnCheck.reason}`);

    const hasSafeShadow = level.shadows.some(
      (s) => s.mode === 'lightCast' || isPositionSafeForEntity(s.x, s.y, s.w, s.h, level).safe
    );
    assert.equal(hasSafeShadow, true, `Level ${id} has no safe shadow`);

    const triggerIds = new Set([
      ...level.switches.map((s) => s.id),
      ...level.plates.map((p) => p.id)
    ]);
    for (const req of level.exit.requiredTriggers) {
      assert.equal(triggerIds.has(req), true, `Level ${id} missing exit trigger ${req}`);
    }
  }
});

test('Level 4 p_final and sw_final both gate d_final', () => {
  const l4 = createLevel(4);
  const door = l4.doors[0];
  door.update(0.016, { p_final: true, sw_final: false }, []);
  assert.equal(door.open, false);
  door.update(0.016, { p_final: true, sw_final: true }, []);
  assert.equal(door.open, true);
});

test('laser hazards pulse and respect toggleById switches', () => {
  const laser = new Hazard({
    type: 'laser',
    x: 200,
    y: 400,
    w: 14,
    h: 96,
    cycleOn: 1.0,
    cycleOff: 1.0,
    toggleById: 'sw_las'
  });
  laser.update(0.2, { sw_las: false });
  assert.ok(laser.getHitbox() !== null);
  laser.update(1.0, { sw_las: false });
  assert.equal(laser.getHitbox(), null);
  laser.update(1.0, { sw_las: true });
  assert.equal(laser.getHitbox(), null);
});
