import test from 'node:test';
import assert from 'node:assert/strict';
import { GravityZone, Platform } from '../src/game/Entities.js';
import { Player } from '../src/game/Player.js';
import { createLevel } from '../src/game/LevelData.js';

globalThis.localStorage = {
  store: {},
  getItem(k) { return this.store[k] ?? null; },
  setItem(k, v) { this.store[k] = String(v); }
};
const { StorageManager } = await import('../src/engine/StorageManager.js');

test('GravityZone applies inverted/low gravity inside zone', () => {
  const floor = new Platform({ x: 0, y: 500, w: 600, h: 100 });
  const gz = new GravityZone({ x: 100, y: 200, w: 120, h: 280, gravityScale: -0.5 });
  const level = { width: 600, height: 600, platforms: [floor], doors: [], gravityZones: [gz] };
  const player = new Player(130, 400);
  player.vy = 0;
  const idle = { isLeft: () => false, isRight: () => false, isJumpPressed: () => false, isJumpHeld: () => false };
  player.update(0.1, idle, level, null, null);
  assert.ok(player.vy < 0, 'Negative gravityScale inside GravityZone should lift player upward');
});

test('Worlds 13-15 include GravityZones', () => {
  const l135 = createLevel(135);
  assert.ok(Array.isArray(l135.gravityZones) && l135.gravityZones.length > 0);
});

test('StorageManager persists difficulty, textSize, and endlessBest', () => {
  globalThis.localStorage.store = {};
  const s = new StorageManager(150);
  s.updateSettings({ difficulty: 'master', textSize: 'large' });
  s.data.endlessBest = 12;
  s.save();

  const s2 = new StorageManager(150);
  assert.equal(s2.getSettings().difficulty, 'master');
  assert.equal(s2.getSettings().textSize, 'large');
  assert.equal(s2.data.endlessBest, 12);
});

test('Spike hazard hitbox uses fair inset margin and AudioEngine safely handles muted state', async () => {
  const { Hazard } = await import('../src/game/Entities.js');
  const { AudioEngine } = await import('../src/engine/AudioEngine.js');
  const spikes = new Hazard({ type: 'spikes', x: 100, y: 482, w: 48, h: 18 });
  const hb = spikes.getHitbox();
  assert.equal(hb.x, 105);
  assert.equal(hb.y, 488);
  assert.equal(hb.w, 38);
  assert.equal(hb.h, 12);

  const audio = new AudioEngine({ muted: true });
  audio.playJump();
  audio.playLand();
  assert.equal(audio.settings.muted, true);
});
