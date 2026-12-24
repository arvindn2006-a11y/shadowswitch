import { ShadowTarget } from './ShadowEntity.js';
import { aabbOverlap, isPositionSafeForEntity } from './Physics.js';

export const ABILITY_DEFS = [
  { id: 'echo', key: '1', name: 'Echo', cost: 20, cooldown: 5.0, glyph: '◈' },
  { id: 'possess', key: '2', name: 'Possess', cost: 25, cooldown: 6.0, glyph: '◉' },
  { id: 'split', key: '3', name: 'Split', cost: 25, cooldown: 7.0, glyph: '❖' },
  { id: 'rift', key: '4', name: 'Rift', cost: 30, cooldown: 8.0, glyph: '◎' }
];

export class AbilitySystem {
  constructor() {
    this.cooldowns = { echo: 0, possess: 0, split: 0, rift: 0 };
    this.history = []; // Ring buffer of player positions for Shadow Echo
    this.activeEcho = null; // { x, y, w, h, facing, frames, idx, life, visible }
    this.activeSplitShadow = null;
    this.splitTimer = 0;
    this.possessedEnemy = null;
    this.possessTimer = 0;
    this.activeRift = null; // { a: {x,y}, b: {x,y}, life, teleportCooldown }
  }

  reset() {
    this.cooldowns = { echo: 0, possess: 0, split: 0, rift: 0 };
    this.history.length = 0;
    this.activeEcho = null;
    this.activeSplitShadow = null;
    this.splitTimer = 0;
    if (this.possessedEnemy) {
      this.possessedEnemy.possessed = false;
      this.possessedEnemy = null;
    }
    this.possessTimer = 0;
    this.activeRift = null;
  }

  recordPlayerFrame(player) {
    this.history.push({ x: player.x, y: player.y, facing: player.facing });
    if (this.history.length > 150) {
      this.history.shift();
    }
  }

  update(dt, engine) {
    for (const key of Object.keys(this.cooldowns)) {
      if (this.cooldowns[key] > 0) {
        this.cooldowns[key] = Math.max(0, this.cooldowns[key] - dt);
      }
    }

    this.recordPlayerFrame(engine.player);

    // Update active Shadow Echo replay
    if (this.activeEcho) {
      this.activeEcho.life -= dt;
      if (this.activeEcho.life <= 0 || this.activeEcho.idx >= this.activeEcho.frames.length) {
        this.activeEcho = null;
      } else {
        const f = this.activeEcho.frames[this.activeEcho.idx++];
        this.activeEcho.x = f.x;
        this.activeEcho.y = f.y;
        this.activeEcho.facing = f.facing;
      }
    }

    // Update active Shadow Split duplicate
    if (this.activeSplitShadow) {
      this.splitTimer -= dt;
      if (this.splitTimer <= 0) {
        const idx = engine.level.shadows.indexOf(this.activeSplitShadow);
        if (idx !== -1) engine.level.shadows.splice(idx, 1);
        if (engine.selectedShadow === this.activeSplitShadow) {
          engine.selectedShadow = engine.level.shadows[0] || null;
        }
        this.activeSplitShadow = null;
      }
    }

    // Update active Shadow Possession
    if (this.possessedEnemy) {
      this.possessTimer -= dt;
      if (this.possessTimer <= 0) {
        this.possessedEnemy.possessed = false;
        this.possessedEnemy = null;
      }
    }

    // Update active Shadow Rift pair
    if (this.activeRift) {
      this.activeRift.life -= dt;
      if (this.activeRift.teleportCooldown > 0) {
        this.activeRift.teleportCooldown -= dt;
      }
      if (this.activeRift.life <= 0) {
        this.activeRift = null;
      } else if (this.activeRift.teleportCooldown <= 0) {
        const p = engine.player;
        const boxA = { x: this.activeRift.a.x - 16, y: this.activeRift.a.y - 22, w: 32, h: 44 };
        const boxB = { x: this.activeRift.b.x - 16, y: this.activeRift.b.y - 22, w: 32, h: 44 };
        if (aabbOverlap(p, boxA)) {
          p.x = this.activeRift.b.x - p.w / 2;
          p.y = this.activeRift.b.y - p.h / 2;
          p.vy = 0;
          this.activeRift.teleportCooldown = 0.65;
          engine.audio.playRift?.();
          engine.particles.emitWave(this.activeRift.b.x, this.activeRift.b.y, '#9bc4e2', 55, 0.3);
        } else if (aabbOverlap(p, boxB)) {
          p.x = this.activeRift.a.x - p.w / 2;
          p.y = this.activeRift.a.y - p.h / 2;
          p.vy = 0;
          this.activeRift.teleportCooldown = 0.65;
          engine.audio.playRift?.();
          engine.particles.emitWave(this.activeRift.a.x, this.activeRift.a.y, '#e5132b', 55, 0.3);
        }
      }
    }
  }

  getHelperShadows() {
    return this.activeEcho ? [this.activeEcho] : [];
  }

  trigger(abilityId, engine) {
    const def = ABILITY_DEFS.find((a) => a.id === abilityId);
    if (!def || !engine.level || !engine.player) return false;

    if (this.cooldowns[abilityId] > 0) {
      engine.notifyInvalidSwitch(`${def.name} recharging...`, 1.0);
      return false;
    }

    const costMult = engine.storage?.getSkillCostMultiplier?.() ?? 1;
    const actualCost = Math.round(def.cost * costMult);
    if (engine.energy < actualCost) {
      engine.notifyInvalidSwitch(`Need ${actualCost} Energy for ${def.name}`, 1.2);
      return false;
    }

    if (abilityId === 'echo') {
      if (this.history.length < 10) {
        engine.notifyInvalidSwitch('Move first to record a Shadow Echo', 1.2);
        return false;
      }
      this.activeEcho = {
        x: this.history[0].x,
        y: this.history[0].y,
        w: 28,
        h: 44,
        facing: this.history[0].facing,
        frames: this.history.slice(),
        idx: 0,
        life: 3.5,
        visible: true
      };
      engine.audio.playEcho?.();
      engine.spawnPopup(engine.player.x + 14, engine.player.y - 12, 'SHADOW ECHO', '#9bc4e2');
    } else if (abilityId === 'possess') {
      const pc = engine.player.getCenter();
      let nearest = null;
      let bestDist = 280;
      for (const e of engine.level.enemies) {
        const d = Math.hypot(e.x + e.w / 2 - pc.x, e.y + e.h / 2 - pc.y);
        if (d < bestDist) {
          bestDist = d;
          nearest = e;
        }
      }
      if (!nearest) {
        engine.notifyInvalidSwitch('No enemy within Possession range', 1.2);
        return false;
      }
      if (this.possessedEnemy) this.possessedEnemy.possessed = false;
      nearest.possessed = true;
      this.possessedEnemy = nearest;
      this.possessTimer = 4.5;
      engine.audio.playPossess?.();
      engine.particles.emitWave(nearest.x + nearest.w / 2, nearest.y + nearest.h / 2, '#e5132b', 65, 0.35);
      engine.spawnPopup(nearest.x + 14, nearest.y - 12, 'POSSESSED', '#e5132b');
    } else if (abilityId === 'split') {
      const p = engine.player;
      const check = isPositionSafeForEntity(p.x, p.y, p.w, p.h, engine.level);
      if (!check.safe) {
        engine.notifyInvalidSwitch('Cannot Split Shadow here', 1.2);
        return false;
      }
      if (this.activeSplitShadow) {
        const idx = engine.level.shadows.indexOf(this.activeSplitShadow);
        if (idx !== -1) engine.level.shadows.splice(idx, 1);
      }
      const dup = new ShadowTarget(p.x, p.y, {
        id: `s_split_${Date.now()}`,
        isPrimary: false,
        mode: 'anchor',
        facing: p.facing
      });
      engine.level.shadows.push(dup);
      this.activeSplitShadow = dup;
      const hasHaste = (engine.storage?.getCooldownMultiplier?.() ?? 1) < 1;
      this.splitTimer = hasHaste ? 9.0 : 6.5;
      engine.audio.playSplit?.();
      engine.particles.emitWave(p.x + p.w / 2, p.y + p.h / 2, '#9bc4e2', 70, 0.35);
      engine.spawnPopup(p.x + 14, p.y - 12, 'SHADOW SPLIT', '#9bc4e2');
    } else if (abilityId === 'rift') {
      const target = engine.selectedShadow;
      if (!target || !target.visible || !target.valid) {
        engine.notifyInvalidSwitch('Select a valid Shadow for Rift', 1.2);
        return false;
      }
      const pc = engine.player.getCenter();
      const sc = target.getCenter();
      this.activeRift = {
        a: { x: pc.x, y: pc.y },
        b: { x: sc.x, y: sc.y },
        life: 5.5,
        teleportCooldown: 0.7
      };
      engine.audio.playRift?.();
      engine.particles.emitWave(pc.x, pc.y, '#e5132b', 75, 0.4);
      engine.particles.emitWave(sc.x, sc.y, '#9bc4e2', 75, 0.4);
      engine.spawnPopup(pc.x, pc.y - 18, 'SHADOW RIFT', '#f4f1ec');
    }

    engine.energy = Math.max(0, engine.energy - actualCost);
    const cdMult = engine.storage?.getCooldownMultiplier?.() ?? 1;
    this.cooldowns[abilityId] = def.cooldown * cdMult;
    return true;
  }

  render(ctx, time) {
    if (this.activeEcho) {
      const e = this.activeEcho;
      ctx.save();
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = '#9bc4e2';
      ctx.strokeStyle = '#f4f1ec';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(e.x + 4, e.y + 4, e.w - 8, e.h - 4, 7);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (this.activeRift) {
      const drawPortal = (pt, color) => {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y, 16, 24, time * 2, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6 + Math.sin(time * 6) * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      };
      drawPortal(this.activeRift.a, '#e5132b');
      drawPortal(this.activeRift.b, '#9bc4e2');
    }
  }
}
