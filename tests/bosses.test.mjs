import test from 'node:test';
import assert from 'node:assert/strict';
import { BossEntity, getBossConfigForLevel, MAJOR_BOSSES } from '../src/game/BossSystem.js';
import { Platform, Enemy } from '../src/game/Entities.js';
import { Player } from '../src/game/Player.js';

test('5 Major Bosses and 10 Mini-Bosses are configured across 15 Worlds', () => {
  assert.equal(Object.keys(MAJOR_BOSSES).length, 5);
  let miniCount = 0;
  let majorCount = 0;
  for (let id = 1; id <= 150; id++) {
    const cfg = getBossConfigForLevel(id);
    if (cfg) {
      if (cfg.isMajor) majorCount++;
      else miniCount++;
    }
  }
  assert.equal(majorCount, 5);
  assert.equal(miniCount, 10);
});

test('Boss transitions to Phase 2 at 50% HP and shatters shield on Shadow Switch', () => {
  const plat = new Platform({ x: 1000, y: 400, w: 360, h: 120 });
  const cfg = getBossConfigForLevel(30); // The Hollow King (4 HP)
  const boss = new BossEntity(cfg, plat);
  const bx = boss.x + boss.w / 2;
  const by = boss.y + boss.h / 2;

  assert.equal(boss.phase, 1);
  assert.equal(boss.onPlayerShadowSwitch({ x: bx - 40, y: by }, { x: bx + 40, y: by }), true);
  assert.equal(boss.hp, 3);
  assert.equal(boss.state, 'vulnerable');

  boss.onPlayerShadowSwitch({ x: bx - 40, y: by }, { x: bx + 40, y: by });
  assert.equal(boss.hp, 2);
  assert.equal(boss.phase, 2, 'Boss must enter Phase 2 at <= 50% HP');
});

test('Diverse Enemy archetypes (flyer, hunter, teleporter) update cleanly', () => {
  const player = new Player(210, 456);
  const flyer = new Enemy({ x: 200, y: 400, minX: 150, maxX: 280, archetype: 'flyer' });
  const hunter = new Enemy({ x: 150, y: 462, minX: 100, maxX: 300, archetype: 'hunter' });
  const teleporter = new Enemy({ x: 160, y: 462, minX: 100, maxX: 260, archetype: 'teleporter' });

  flyer.update(0.1, player);
  hunter.update(0.1, player);
  assert.equal(hunter.dir, 1, 'Hunter should chase player');
  teleporter.update(2.7, player);
  assert.ok(teleporter.x !== 160 || teleporter.dir === -1);
});
