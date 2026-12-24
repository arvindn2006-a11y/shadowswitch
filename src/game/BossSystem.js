import { aabbOverlap } from './Physics.js';

export const MAJOR_BOSSES = {
  30: { id: 'hollow_king', name: 'The Hollow King', title: 'Lord of the Outer Ruins', maxHp: 4, color: '#9bc4e2', isMajor: true },
  60: { id: 'crimson_sentinel', name: 'Crimson Sentinel', title: 'Warden of the Eclipse', maxHp: 5, color: '#e5132b', isMajor: true },
  90: { id: 'mirror_twin', name: 'The Mirror Twin', title: 'Reflection Unbound', maxHp: 5, color: '#c084fc', isMajor: true },
  120: { id: 'void_devourer', name: 'Void Devourer', title: 'Hunger Between Realms', maxHp: 6, color: '#ff3d5a', isMajor: true },
  150: { id: 'eternal_shadow', name: 'Eternal Shadow', title: 'Sovereign of All Darkness', maxHp: 7, color: '#e5132b', isMajor: true }
};

const MINI_BOSS_NAMES = [
  'Ruin Stalker', 'Gatekeeper Golem', 'Clockwork Automaton', 'Glass Phantom',
  'Foundry Colossus', 'Beam Weaver', 'Abyssal Hound', 'Bastion Captain',
  'Conduit Wraith', 'Citadel Harbinger'
];

export function getBossConfigForLevel(levelId) {
  if (MAJOR_BOSSES[levelId]) return MAJOR_BOSSES[levelId];
  if (levelId % 10 === 0 && levelId >= 10 && levelId <= 140) {
    const idx = Math.floor(levelId / 10) - 1;
    const name = MINI_BOSS_NAMES[idx % MINI_BOSS_NAMES.length];
    return {
      id: `mini_${levelId}`,
      name,
      title: `World ${levelId / 10} Guardian`,
      maxHp: 3,
      color: '#ff9f43',
      isMajor: false
    };
  }
  return null;
}

export class BossEntity {
  constructor(cfg, arenaPlat) {
    this.id = cfg.id;
    this.name = cfg.name;
    this.title = cfg.title;
    this.isMajor = !!cfg.isMajor;
    this.color = cfg.color || '#e5132b';
    this.maxHp = cfg.maxHp || 4;
    this.hp = this.maxHp;

    this.w = this.isMajor ? 52 : 40;
    this.h = this.isMajor ? 68 : 54;
    this.minX = arenaPlat.x + 24;
    this.maxX = arenaPlat.x + arenaPlat.w - this.w - 24;
    this.x = (this.minX + this.maxX) * 0.5;
    this.y = arenaPlat.y - this.h;
    this.baseY = this.y;

    this.dir = -1;
    this.phase = 1;
    this.state = 'patrol'; // 'patrol' | 'telegraph' | 'dash' | 'vulnerable' | 'defeated'
    this.stateTimer = 1.8;
    this.vulnerableTimer = 0;
    this.attackCooldown = 2.2;
    this.projectiles = [];
    this.anim = 0;
    this.defeated = false;
  }

  onPlayerShadowSwitch(playerCenter, targetCenter) {
    if (this.defeated) return false;
    const bx = this.x + this.w / 2;
    const by = this.y + this.h / 2;
    const distP = Math.hypot(playerCenter.x - bx, playerCenter.y - by);
    const distT = Math.hypot(targetCenter.x - bx, targetCenter.y - by);
    // Shadow-based weakness: switching near or across the boss shatters its Shadow Shield!
    if (Math.min(distP, distT) <= 210) {
      this.vulnerableTimer = 2.6;
      this.state = 'vulnerable';
      this.takeDamage(1);
      return true;
    }
    return false;
  }

  takeDamage(amount = 1) {
    if (this.defeated) return;
    this.hp = Math.max(0, this.hp - amount);
    if (this.hp <= Math.ceil(this.maxHp / 2)) {
      this.phase = 2;
    }
    if (this.hp <= 0) {
      this.defeated = true;
      this.state = 'defeated';
      this.projectiles.length = 0;
    }
  }

  update(dt, player, engine) {
    if (this.defeated) return;
    this.anim += dt * (this.phase === 2 ? 6.5 : 4.2);

    if (this.vulnerableTimer > 0) {
      this.vulnerableTimer -= dt;
      if (this.vulnerableTimer <= 0) {
        this.state = 'patrol';
      }
    }

    const speedMult = this.phase === 2 ? 1.4 : 1.0;

    if (this.state === 'patrol') {
      this.x += this.dir * 85 * speedMult * dt;
      if (this.x <= this.minX) { this.x = this.minX; this.dir = 1; }
      if (this.x >= this.maxX) { this.x = this.maxX; this.dir = -1; }
      this.y = this.baseY + Math.sin(this.anim * 0.7) * (this.isMajor ? 8 : 4);

      this.attackCooldown -= dt;
      if (this.attackCooldown <= 0) {
        this.state = 'telegraph';
        this.stateTimer = this.phase === 2 ? 0.55 : 0.75;
        this.dir = Math.sign(player.x - this.x) || 1;
      }
    } else if (this.state === 'telegraph') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        // Fire shadow bolt (plus angled spread in Phase 2 for Major Bosses)
        this.projectiles.push({
          x: this.x + this.w / 2,
          y: this.y + this.h * 0.45,
          vx: this.dir * (this.phase === 2 ? 250 : 195),
          vy: 0,
          r: this.isMajor ? 9 : 7,
          life: 2.4
        });
        if (this.phase === 2 && this.isMajor) {
          this.projectiles.push({
            x: this.x + this.w / 2,
            y: this.y + this.h * 0.45,
            vx: this.dir * 225,
            vy: -70,
            r: 7,
            life: 2.2
          });
        }
        this.state = 'dash';
        this.stateTimer = 0.45;
      }
    } else if (this.state === 'dash') {
      this.x += this.dir * 240 * speedMult * dt;
      this.x = Math.max(this.minX, Math.min(this.maxX, this.x));
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.phase === 2) {
          engine.particles?.emitWave(this.x + this.w / 2, this.y + this.h, this.color, 95, 0.35);
          if (player.grounded && Math.abs(player.x - this.x) < 95) {
            const dir = Math.sign(player.x - this.x) || -1;
            if (player.triggerDamage(dir)) {
              engine.audio?.playDamage();
              engine.addShake?.(0.45);
              if (player.health <= 0) {
                engine.triggerFailure(`Crushed by ${this.name}'s shockwave.`);
                return;
              }
            }
          }
        }
        this.state = 'patrol';
        this.attackCooldown = this.phase === 2 ? 1.5 : 2.1;
      }
    }

    // Update projectiles & check player hit
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const pBox = { x: pr.x - pr.r, y: pr.y - pr.r, w: pr.r * 2, h: pr.r * 2 };
      if (aabbOverlap(player, pBox)) {
        this.projectiles.splice(i, 1);
        const dir = Math.sign(pr.vx) || -1;
        if (player.triggerDamage(dir)) {
          engine.audio?.playDamage();
          engine.addShake?.(0.45);
          if (player.health <= 0) {
            engine.triggerFailure(`Defeated by ${this.name}.`);
            return;
          }
        }
      }
    }

    // Contact check
    if (aabbOverlap(player, this) && this.state !== 'vulnerable') {
      const dir = Math.sign(player.x - this.x) || -1;
      if (player.triggerDamage(dir)) {
        engine.audio?.playDamage();
        engine.addShake?.(0.5);
        if (player.health <= 0) {
          engine.triggerFailure(`Struck by ${this.name}.`);
        }
      }
    }
  }

  render(ctx) {
    if (this.defeated) return;
    ctx.save();
    const cx = this.x + this.w / 2;
    const cy = this.y + this.h / 2;

    // Aura
    ctx.shadowColor = this.state === 'vulnerable' ? '#9bc4e2' : this.color;
    ctx.shadowBlur = this.state === 'telegraph' ? 24 : 14;
    ctx.fillStyle = '#0d0912';
    ctx.strokeStyle = this.state === 'vulnerable' ? '#9bc4e2' : this.color;
    ctx.lineWidth = this.isMajor ? 3 : 2.2;

    ctx.beginPath();
    ctx.moveTo(cx, this.y);
    ctx.lineTo(this.x + this.w, cy);
    ctx.lineTo(this.x + this.w - 8, this.y + this.h);
    ctx.lineTo(this.x + 8, this.y + this.h);
    ctx.lineTo(this.x, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crown / Phase 2 eyes
    ctx.fillStyle = this.state === 'telegraph' ? '#ffd166' : this.color;
    ctx.beginPath();
    ctx.arc(cx + this.dir * 8, cy - 8, this.isMajor ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();

    // Render projectiles
    for (const pr of this.projectiles) {
      ctx.fillStyle = this.color;
      ctx.beginPath();
      ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
