import { aabbOverlap } from './Physics.js';

export class Platform {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = cfg.w;
    this.h = cfg.h;
    this.type = cfg.type || 'solid'; // 'solid' | 'moving' | 'disappearing' | 'crumbling'
    this.dx = 0;
    this.dy = 0;
    this.vx = 0;
    this.vy = 0;

    // Moving platform
    this.startX = cfg.x;
    this.startY = cfg.y;
    this.endX = cfg.endX ?? cfg.x;
    this.endY = cfg.endY ?? cfg.y;
    this.speed = cfg.speed ?? 1.2;
    this.phase = cfg.phase ?? 0;

    // Disappearing / crumbling platform
    this.cycleOn = cfg.cycleOn ?? 2.8;
    this.cycleOff = cfg.cycleOff ?? 1.8;
    this.timer = cfg.offset ?? 0;
    this.active = true;
    this.warning = false;
    this.crumbleDelay = cfg.crumbleDelay ?? 0.65;
    this.respawnDelay = cfg.respawnDelay ?? 3.2;
    this.crumbleState = 'idle'; // 'idle' | 'shaking' | 'gone'
    this.crumbleTimer = 0;
  }

  triggerCrumble() {
    if (this.type === 'crumbling' && this.crumbleState === 'idle') {
      this.crumbleState = 'shaking';
      this.crumbleTimer = this.crumbleDelay;
      this.warning = true;
    }
  }

  update(dt) {
    this.dx = 0;
    this.dy = 0;
    this.vx = 0;
    this.vy = 0;

    if (this.type === 'moving') {
      const prevX = this.x;
      const prevY = this.y;
      this.phase += dt * this.speed;
      const t = 0.5 - 0.5 * Math.cos(this.phase);
      this.x = this.startX + (this.endX - this.startX) * t;
      this.y = this.startY + (this.endY - this.startY) * t;
      this.dx = this.x - prevX;
      this.dy = this.y - prevY;
      if (dt > 0) {
        this.vx = this.dx / dt;
        this.vy = this.dy / dt;
      }
    } else if (this.type === 'disappearing') {
      const total = this.cycleOn + this.cycleOff;
      this.timer = (this.timer + dt) % total;
      this.active = this.timer < this.cycleOn;
      this.warning = this.active && this.timer > this.cycleOn - 0.75;
    } else if (this.type === 'crumbling') {
      if (this.crumbleState === 'shaking') {
        this.crumbleTimer -= dt;
        if (this.crumbleTimer <= 0) {
          this.crumbleState = 'gone';
          this.crumbleTimer = this.respawnDelay;
          this.active = false;
          this.warning = false;
        }
      } else if (this.crumbleState === 'gone') {
        this.crumbleTimer -= dt;
        if (this.crumbleTimer <= 0) {
          this.crumbleState = 'idle';
          this.active = true;
          this.warning = false;
        }
      }
    }
  }
}

export class PressurePlate {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = cfg.w ?? 48;
    this.h = 10;
    this.pressed = false;
    this.wasPressed = false;
  }

  update(player, shadows, blocks = []) {
    this.wasPressed = this.pressed;
    const zone = { x: this.x, y: this.y - 8, w: this.w, h: this.h + 8 };
    let active = aabbOverlap(player, zone);
    if (!active) {
      for (const s of shadows) {
        if (s.visible && aabbOverlap(s, zone)) {
          active = true;
          break;
        }
      }
    }
    if (!active && blocks) {
      for (const b of blocks) {
        if (aabbOverlap(b, zone)) {
          active = true;
          break;
        }
      }
    }
    this.pressed = active;
    return this.pressed && !this.wasPressed;
  }
}

export class LightSwitch {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = 24;
    this.h = 34;
    this.initialActive = cfg.initialActive ?? false;
    this.active = this.initialActive;
    this.cooldown = 0;
    this.wasTouched = false;
    this.targetIds = cfg.targetIds || [];
  }

  resetInteractionState() {
    this.cooldown = 0;
    this.wasTouched = false;
  }

  reset() {
    this.active = this.initialActive;
    this.resetInteractionState();
  }

  update(dt, player, shadows = []) {
    if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - dt);
    }

    let touched = !!(player && aabbOverlap(player, this));
    if (!touched && shadows) {
      for (let i = 0; i < shadows.length; i++) {
        const s = shadows[i];
        if (s.visible && aabbOverlap(s, this)) {
          touched = true;
          break;
        }
      }
    }

    const justEntered = touched && !this.wasTouched;
    this.wasTouched = touched;

    if (justEntered && this.cooldown <= 0) {
      this.active = !this.active;
      this.cooldown = 0.45;
      return true;
    }
    return false;
  }
}

export class MechanicalDoor {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = cfg.w ?? 26;
    this.h = cfg.h ?? 96;
    this.closedH = this.h;
    this.open = false;
    this.openProgress = 0;
    this.triggerIds = cfg.triggerIds || [];
    this.requireAll = cfg.requireAll ?? true;
    this.timedDuration = cfg.timedDuration ?? 0;
    this.openTimer = 0;
  }

  getCollisionRect() {
    if (this.openProgress >= 0.92) return null;
    const currentH = Math.max(8, this.h - this.openProgress * (this.h - 8));
    return { x: this.x, y: this.y, w: this.w, h: currentH, isDoor: true, door: this };
  }

  reset() {
    this.open = false;
    this.openProgress = 0;
    this.openTimer = 0;
  }

  update(dt, triggerStates, blockers = []) {
    let shouldOpen = false;
    if (this.triggerIds.length > 0) {
      shouldOpen = this.requireAll
        ? this.triggerIds.every((id) => !!triggerStates[id])
        : this.triggerIds.some((id) => !!triggerStates[id]);
    }

    if (this.timedDuration > 0) {
      if (shouldOpen) {
        this.openTimer = this.timedDuration;
      } else if (this.openTimer > 0) {
        this.openTimer = Math.max(0, this.openTimer - dt);
      }
      shouldOpen = this.openTimer > 0;
    }

    // Prevent closing directly onto or trapping a player/shadow inside the doorway
    if (!shouldOpen && this.openProgress >= 0.45 && blockers.length > 0) {
      const doorway = { x: this.x - 2, y: this.y, w: this.w + 4, h: this.h };
      for (let i = 0; i < blockers.length; i++) {
        const b = blockers[i];
        if (!b || b.visible === false) continue;
        if (aabbOverlap(b, doorway)) {
          shouldOpen = true;
          break;
        }
      }
    }

    const wasOpen = this.open;
    this.open = shouldOpen;
    const target = this.open ? 1 : 0;
    this.openProgress += (target - this.openProgress) * Math.min(1, dt * 8);
    return this.open !== wasOpen;
  }
}

export class LightSource {
  constructor(cfg) {
    this.id = cfg.id;
    this.x = cfg.x;
    this.y = cfg.y;
    this.baseX = cfg.x;
    this.baseY = cfg.y;
    this.radius = cfg.radius ?? 240;
    this.angle = cfg.angle ?? Math.PI * 0.5;
    this.baseAngle = this.angle;
    this.spread = cfg.spread ?? 0.45;
    this.type = cfg.type || 'ambient'; // 'ambient' | 'spotlight' | 'rotating' | 'sweeping'
    this.speed = cfg.speed ?? 1.1;
    this.sweepRange = cfg.sweepRange ?? 0.55;
    this.moveRangeX = cfg.moveRangeX ?? 0;
    this.color = cfg.color || 'rgba(130, 210, 255, 0.28)';
    this.enabled = cfg.enabled ?? true;
    this.toggleById = cfg.toggleById || null;
    this.altAngle = cfg.altAngle ?? null;
    this.shadowLandingPoints = cfg.shadowLandingPoints || null;
    this.time = cfg.phase ?? 0;
  }

  update(dt, triggerStates) {
    this.time += dt;
    if (this.toggleById && triggerStates[this.toggleById] !== undefined) {
      if (this.altAngle !== null) {
        const targetAngle = triggerStates[this.toggleById] ? this.altAngle : this.baseAngle;
        this.angle += (targetAngle - this.angle) * Math.min(1, dt * 5);
      } else {
        this.enabled = !!triggerStates[this.toggleById];
      }
    }

    if (this.type === 'rotating') {
      this.angle = this.baseAngle + Math.sin(this.time * this.speed) * this.sweepRange;
    } else if (this.type === 'sweeping') {
      this.x = this.baseX + Math.sin(this.time * this.speed) * this.moveRangeX;
    }
  }

  getProjectedShadowPos(player, level) {
    // Project along the spotlight angle to find a platform surface
    if (this.shadowLandingPoints && this.shadowLandingPoints.length > 0) {
      // Pick the landing point closest to the ray direction
      let best = null;
      let bestDot = -Infinity;
      const rx = Math.cos(this.angle);
      const ry = Math.sin(this.angle);
      for (const pt of this.shadowLandingPoints) {
        const dx = pt.x - this.x;
        const dy = pt.y - this.y;
        const len = Math.hypot(dx, dy) || 1;
        const dot = (dx / len) * rx + (dy / len) * ry;
        if (dot > bestDot) {
          bestDot = dot;
          best = pt;
        }
      }
      if (best && bestDot > 0.72) {
        return { x: best.x - 14, y: best.y - 44 };
      }
      return null;
    }

    // True 2D raycast along beam against all active solid platforms & closed doors
    const rx = Math.cos(this.angle);
    const ry = Math.sin(this.angle);
    const maxDist = this.radius * 1.15;
    let bestT = Infinity;
    let hitX = null;
    let hitY = null;

    if (ry > 0.05) {
      for (let i = 0; i < level.platforms.length; i++) {
        const p = level.platforms[i];
        if (p.type === 'disappearing' && !p.active) continue;
        if (p.y <= this.y) continue;
        const t = (p.y - this.y) / ry;
        if (t <= 0 || t > maxDist || t >= bestT) continue;
        const ix = this.x + rx * t;
        if (ix >= p.x + 14 && ix <= p.x + p.w - 14) {
          bestT = t;
          hitX = ix;
          hitY = p.y;
        }
      }
    }

    if (hitY !== null) {
      return { x: hitX - 14, y: hitY - 44 };
    }
    return null;
  }
}

export class Hazard {
  constructor(cfg) {
    this.type = cfg.type || 'spikes'; // 'spikes' | 'blade' | 'laser'
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = cfg.w ?? 48;
    this.h = cfg.h ?? 18;
    this.radius = cfg.radius ?? 20;
    this.baseX = cfg.x;
    this.baseY = cfg.y;
    this.moveX = cfg.moveX ?? 0;
    this.moveY = cfg.moveY ?? 0;
    this.speed = cfg.speed ?? 2;
    this.angle = 0;
    this.time = cfg.phase ?? 0;
    this.cycleOn = cfg.cycleOn ?? 1.8;
    this.cycleOff = cfg.cycleOff ?? 1.6;
    this.toggleById = cfg.toggleById || null;
    this.active = true;
    this.warning = false;
  }

  update(dt, triggerStates = null) {
    this.time += dt;
    this.angle += dt * 5.5;
    if (this.type === 'blade') {
      this.x = this.baseX + Math.sin(this.time * this.speed) * this.moveX;
      this.y = this.baseY + Math.cos(this.time * this.speed) * this.moveY;
    } else if (this.type === 'laser') {
      if (this.toggleById && triggerStates && triggerStates[this.toggleById]) {
        this.active = false;
        this.warning = false;
      } else if (this.cycleOff > 0) {
        const total = this.cycleOn + this.cycleOff;
        const t = this.time % total;
        this.active = t < this.cycleOn;
        this.warning = !this.active && t > total - 0.45;
      } else {
        this.active = true;
        this.warning = false;
      }
    }
  }

  getHitbox() {
    if (this.type === 'laser') {
      return this.active ? { x: this.x, y: this.y, w: this.w, h: this.h } : null;
    }
    if (this.type === 'blade') {
      return {
        x: this.x - this.radius * 0.72,
        y: this.y - this.radius * 0.72,
        w: this.radius * 1.44,
        h: this.radius * 1.44
      };
    }
    return { x: this.x + 5, y: this.y + 6, w: Math.max(4, this.w - 10), h: Math.max(4, this.h - 6) };
  }
}

export class Enemy {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.baseY = cfg.y;
    this.w = 28;
    this.h = 38;
    this.minX = cfg.minX ?? cfg.x - 70;
    this.maxX = cfg.maxX ?? cfg.x + 70;
    this.speed = cfg.speed ?? 95;
    this.archetype = cfg.archetype || 'patrol'; // 'patrol' | 'flyer' | 'hunter' | 'guardian' | 'teleporter'
    this.dir = 1;
    this.pauseTimer = 0;
    this.teleportTimer = 2.6;
    this.possessed = false;
    this.anim = Math.random() * Math.PI * 2;
  }

  update(dt, player = null) {
    this.anim += dt * 5;
    if (this.possessed) return;
    if (this.pauseTimer > 0) {
      this.pauseTimer = Math.max(0, this.pauseTimer - dt);
      return;
    }

    let curSpeed = this.speed;
    if (this.archetype === 'hunter' && player) {
      const dist = Math.hypot(player.x - this.x, player.y - this.y);
      if (dist < 220) {
        this.dir = Math.sign(player.x - this.x) || this.dir;
        curSpeed = this.speed * 1.45;
      }
    } else if (this.archetype === 'flyer') {
      this.y = this.baseY + Math.sin(this.anim * 0.85) * 18;
    } else if (this.archetype === 'teleporter') {
      this.teleportTimer -= dt;
      if (this.teleportTimer <= 0) {
        this.teleportTimer = 2.6;
        this.x = this.dir > 0 ? this.maxX - this.w : this.minX;
        this.dir *= -1;
        this.pauseTimer = 0.35;
        return;
      }
    }

    this.x += this.dir * curSpeed * dt;
    if (this.x <= this.minX) {
      this.x = this.minX;
      this.dir = 1;
      this.pauseTimer = 0.22;
    } else if (this.x + this.w >= this.maxX) {
      this.x = this.maxX - this.w;
      this.dir = -1;
      this.pauseTimer = 0.22;
    }
  }
}

export class Crystal {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = 20;
    this.h = 24;
    this.collected = false;
    this.bob = Math.random() * Math.PI * 2;
  }

  update(dt) {
    this.bob += dt * 3.5;
  }
}

export class EnergyOrb {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = 22;
    this.h = 22;
    this.amount = cfg.amount ?? 40;
    this.available = true;
    this.respawnTime = cfg.respawnTime ?? 7;
    this.timer = 0;
    this.bob = Math.random() * Math.PI * 2;
  }

  update(dt) {
    this.bob += dt * 4;
    if (!this.available && this.respawnTime > 0) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.available = true;
      }
    }
  }

  consume() {
    this.available = false;
    this.timer = this.respawnTime;
  }
}

export class Checkpoint {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = 26;
    this.h = 42;
    this.activated = false;
  }
}

export class PhaseBarrier {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = cfg.w ?? 18;
    this.h = cfg.h ?? 96;
    this.kind = cfg.kind || 'shadow'; // 'shadow' blocks player (shadows pass), 'light' blocks shadows (player passes)
  }
}

export class PushBlock {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.initialX = cfg.x;
    this.initialY = cfg.y;
    this.w = cfg.w ?? 34;
    this.h = cfg.h ?? 34;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
  }

  reset() {
    this.x = this.initialX;
    this.y = this.initialY;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
  }
}

export class GravityZone {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = cfg.w ?? 120;
    this.h = cfg.h ?? 180;
    this.gravityScale = cfg.gravityScale ?? -0.55;
  }
}

export class ExitPortal {
  constructor(cfg) {
    this.x = cfg.x;
    this.y = cfg.y;
    this.w = 48;
    this.h = 68;
    this.requiredTriggers = cfg.requiredTriggers || [];
    this.unlocked = this.requiredTriggers.length === 0;
    this.spin = 0;
  }

  update(dt, triggerStates) {
    this.spin += dt * 2.8;
    if (this.requiredTriggers.length === 0) {
      this.unlocked = true;
    } else {
      this.unlocked = this.requiredTriggers.every((id) => !!triggerStates[id]);
    }
  }
}
