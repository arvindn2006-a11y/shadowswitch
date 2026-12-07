import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveEntityPhysics, resolveDoorOverlap, isPositionSafeForEntity } from '../src/game/Physics.js';
import { Platform, MechanicalDoor, PhaseBarrier } from '../src/game/Entities.js';
import { Player } from '../src/game/Player.js';
import { ShadowTarget } from '../src/game/ShadowEntity.js';

test('swept vertical collision catches 22px platform at 20 FPS maxFall', () => {
  const plat = new Platform({ type: 'moving', x: 100, y: 480, endX: 200, endY: 480, w: 110, h: 22 });
  const level = { width: 1000, height: 700, platforms: [plat], doors: [] };
  const entity = { x: 130, y: 426, w: 28, h: 44, vx: 0, vy: 820, grounded: false, justLanded: false, standingPlatform: null, onWall: 0 };
  resolveEntityPhysics(entity, level, 0.05);
  assert.equal(entity.y, 480 - 44);
  assert.equal(entity.grounded, true);
  assert.equal(entity.standingPlatform, plat);
});

test('vertical moving platform carry keeps player grounded without flicker', () => {
  const plat = new Platform({ type: 'moving', x: 200, y: 420, endX: 200, endY: 300, w: 110, h: 22, speed: 1.5 });
  const level = { width: 1000, height: 600, platforms: [plat], doors: [] };
  const player = new Player(230, 420 - 44);
  player.grounded = true;
  player.standingPlatform = plat;
  const idleInput = { isLeft: () => false, isRight: () => false, isJumpPressed: () => false, isJumpHeld: () => false };

  for (let i = 0; i < 120; i++) {
    plat.update(1 / 60);
    player.update(1 / 60, idleInput, level, null, null);
    assert.equal(player.grounded, true);
    assert.equal(player.justLanded, false);
  }
});

test('closing door holds open when player is inside doorway and ejects safely if overlapping', () => {
  const floor = new Platform({ x: 0, y: 500, w: 600, h: 100 });
  const wall = new Platform({ x: 276, y: 404, w: 40, h: 96 });
  const door = new MechanicalDoor({ id: 'd1', x: 250, y: 404, w: 26, h: 96, triggerIds: ['sw1'] });
  door.open = true;
  door.openProgress = 0.95;
  const player = new Player(248, 500 - 44);
  door.update(1 / 60, { sw1: false }, [player]);
  assert.equal(door.open, true);

  door.open = false;
  door.openProgress = 0;
  const level = { width: 600, height: 600, platforms: [floor, wall], doors: [door] };
  resolveDoorOverlap(player, level);
  assert.equal(player.x, door.x - player.w);
});

test('phase barrier blocks player but allows shadow pass-through', () => {
  const floor = new Platform({ x: 0, y: 500, w: 600, h: 100 });
  const barrier = new PhaseBarrier({ x: 250, y: 404, w: 18, h: 96, kind: 'shadow' });
  const level = { width: 600, height: 600, platforms: [floor], doors: [], barriers: [barrier], hazards: [], enemies: [], lights: [] };

  const playerBox = { x: 245, y: 456, w: 28, h: 44, vx: 150, vy: 0, grounded: true, onWall: 0 };
  resolveEntityPhysics(playerBox, level, 0.05, { role: 'player' });
  assert.ok(playerBox.x + playerBox.w <= barrier.x + 1e-6);

  const shadow = new ShadowTarget(245, 456, { mode: 'anchor' });
  shadow.vx = 150;
  resolveEntityPhysics(shadow, level, 0.05, { role: 'shadow' });
  assert.ok(shadow.x > 245);
});

test('anchor shadow recovers to safe ledge after falling into abyss', () => {
  const floor = new Platform({ x: 100, y: 500, w: 200, h: 100 });
  const level = { width: 800, height: 600, platforms: [floor], doors: [], hazards: [], enemies: [], lights: [] };
  const player = new Player(120, 456);
  const shadow = new ShadowTarget(150, 456, { mode: 'anchor' });
  for (let i = 0; i < 10; i++) shadow.update(1 / 60, level, player);
  shadow.x = 500;
  shadow.y = 500;
  shadow.grounded = false;
  for (let i = 0; i < 90; i++) shadow.update(1 / 60, level, player);
  assert.ok(Math.abs(shadow.x - 150) < 1e-6);
  assert.equal(shadow.valid, true);
  assert.equal(isPositionSafeForEntity(shadow.x, shadow.y, shadow.w, shadow.h, level).safe, true);
});
