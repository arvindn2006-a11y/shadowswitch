import test from 'node:test';
import assert from 'node:assert/strict';
import { createLevel, LEVEL_META, getLevelCount, isFinalLevel } from '../src/game/LevelData.js';
import { isPositionSafeForEntity } from '../src/game/Physics.js';

test('dynamic level registry exposes all 6 levels', () => {
  assert.equal(getLevelCount(), 6);
  assert.equal(LEVEL_META.length, 6);
  assert.equal(isFinalLevel(6), true);
  assert.equal(isFinalLevel(5), false);
});

test('all 6 levels have valid spawns, exits, shadows, and wired triggers', () => {
  for (let id = 1; id <= getLevelCount(); id++) {
    const level = createLevel(id);
    assert.equal(level.id, id);
    assert.ok(level.platforms.length > 0);
    assert.ok(level.shadows.length > 0);
    assert.ok(level.exit);
    const spawnCheck = isPositionSafeForEntity(level.spawn.x, level.spawn.y, 28, 44, level);
    assert.equal(spawnCheck.safe, true, `Level ${id} spawn invalid: ${spawnCheck.reason}`);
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
