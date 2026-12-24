import { resolveEntityPhysics } from './Physics.js';

export class Player {
  constructor(x, y, opts = {}) {
    this.w = 28;
    this.h = 44;
    this.spawnX = x;
    this.spawnY = y;
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;

    this.facing = 1; // 1 right, -1 left
    this.grounded = false;
    this.justLanded = false;
    this.standingPlatform = null;
    this.onWall = 0;

    // Movement tuning
    this.moveAccel = 2200;
    this.maxSpeed = 275;
    this.friction = 1900;
    this.jumpSpeed = -575;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpsLeft = 0;
    this.maxAirJumps = 1; // Double jump support
    this.wallSlideTimer = 0;

    // Stats
    this.maxHealth = opts.maxHealth ?? 3;
    this.health = this.maxHealth;
    this.invulnTimer = 0;
    this.scarfColor = opts.scarfColor || '#e5132b';
    this.trimColor = opts.trimColor || 'rgba(155, 196, 226, 0.58)';

    // Animation state
    this.state = 'idle'; // idle, walk, run, jump, fall, land, switch, damage, victory
    this.animTime = 0;
    this.landTimer = 0;
    this.switchAnimTimer = 0;
    this.damageAnimTimer = 0;
    this.squashX = 1;
    this.squashY = 1;
    this.afterimages = [];
  }

  setSpawn(x, y) {
    this.spawnX = x;
    this.spawnY = y;
  }

  respawn() {
    this.x = this.spawnX;
    this.y = this.spawnY;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.airJumpsLeft = 0;
    this.maxAirJumps = 1; // Double jump support
    this.wallSlideTimer = 0;
    this.afterimages.length = 0;
    this.invulnTimer = 1.2;
    this.state = 'idle';
  }

  emitAfterimage(x = this.x, y = this.y, facing = this.facing) {
    this.afterimages.push({ x, y, facing, life: 0.28, maxLife: 0.28 });
    if (this.afterimages.length > 8) {
      this.afterimages.shift();
    }
  }

  triggerSwitchAnim() {
    this.switchAnimTimer = 0.28;
    this.squashX = 0.72;
    this.squashY = 1.28;
    this.invulnTimer = Math.max(this.invulnTimer, 0.22);
  }

  triggerDamage(knockDir = 0) {
    if (this.invulnTimer > 0) return false;
    this.health = Math.max(0, this.health - 1);
    this.invulnTimer = 1.25;
    this.damageAnimTimer = 0.32;
    this.vy = -310;
    if (knockDir !== 0) {
      this.vx = knockDir * 220;
    }
    return true;
  }

  update(dt, input, level, audio, particles) {
    this.animTime += dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.landTimer > 0) this.landTimer -= dt;
    if (this.switchAnimTimer > 0) this.switchAnimTimer -= dt;
    if (this.damageAnimTimer > 0) this.damageAnimTimer -= dt;
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      this.afterimages[i].life -= dt;
      if (this.afterimages[i].life <= 0) {
        this.afterimages.splice(i, 1);
      }
    }

    // Carry with moving platform (both horizontal and vertical)
    const carryPlatform = this.grounded ? this.standingPlatform : null;
    const carryDx = carryPlatform ? (carryPlatform.dx || 0) : 0;
    const carryDy = carryPlatform ? (carryPlatform.dy || 0) : 0;
    if (carryDy !== 0) {
      this.y += carryDy;
    }

    // Horizontal input
    const moveDir = (input.isRight() ? 1 : 0) - (input.isLeft() ? 1 : 0);
    if (moveDir !== 0) {
      this.facing = moveDir;
      this.vx += moveDir * this.moveAccel * dt;
      if (Math.abs(this.vx) > this.maxSpeed) {
        this.vx = moveDir * this.maxSpeed;
      }
    } else {
      const decel = this.friction * dt;
      if (Math.abs(this.vx) <= decel) {
        this.vx = 0;
      } else {
        this.vx -= Math.sign(this.vx) * decel;
      }
    }

    // Coyote time & jump buffer
    if (this.grounded) {
      this.coyoteTimer = 0.11;
      this.airJumpsLeft = this.maxAirJumps;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (input.isJumpPressed()) {
      this.jumpBufferTimer = 0.12;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (this.jumpBufferTimer > 0 && (this.coyoteTimer > 0 || this.onWall !== 0 || this.airJumpsLeft > 0)) {
      const isWallJump = !this.grounded && this.coyoteTimer <= 0 && this.onWall !== 0;
      const isAirJump = !this.grounded && this.coyoteTimer <= 0 && !isWallJump;
      this.vy = isWallJump ? this.jumpSpeed * 0.92 : this.jumpSpeed;
      if (isWallJump) {
        this.vx = -this.onWall * 255;
        this.facing = -this.onWall;
      } else if (isAirJump) {
        this.airJumpsLeft = Math.max(0, this.airJumpsLeft - 1);
      }
      if (carryPlatform) {
        if (carryPlatform.vx) {
          this.vx += carryPlatform.vx;
        }
        if (carryPlatform.vy < 0) {
          this.vy = Math.min(this.vy, this.jumpSpeed + carryPlatform.vy * 0.35);
        }
      }
      this.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.squashX = 0.8;
      this.squashY = 1.24;
      audio?.playJump();
      particles?.emit({
        x: this.x + this.w / 2,
        y: this.y + this.h,
        count: 7,
        color: '#88d4ff',
        speedMin: 20,
        speedMax: 75,
        sizeMin: 2,
        sizeMax: 3.5,
        lifeMin: 0.2,
        lifeMax: 0.4,
        angleMin: -Math.PI,
        angleMax: 0
      });
    }

    // Variable jump height
    if (!input.isJumpHeld() && this.vy < -180) {
      this.vy *= 0.88;
    }

    // Wall-slide friction when pressing against a wall while falling
    if (!this.grounded && this.onWall !== 0 && moveDir === this.onWall && this.vy > 190) {
      this.vy = 190;
    }

    // Check GravityZone overlap for low/inverted gravity physics
    let gravScale = 1;
    if (level.gravityZones) {
      for (let i = 0; i < level.gravityZones.length; i++) {
        const gz = level.gravityZones[i];
        if (
          this.x < gz.x + gz.w &&
          this.x + this.w > gz.x &&
          this.y < gz.y + gz.h &&
          this.y + this.h > gz.y
        ) {
          gravScale = gz.gravityScale;
          break;
        }
      }
    }

    this.onWall = 0;
    resolveEntityPhysics(this, level, dt, { carryDx, gravity: 1550 * gravScale });

    if (this.grounded && this.standingPlatform && this.standingPlatform.type === 'crumbling') {
      this.standingPlatform.triggerCrumble?.();
    }

    if (this.justLanded) {
      this.landTimer = 0.14;
      this.squashX = 1.24;
      this.squashY = 0.78;
      audio?.playLand();
      particles?.emit({
        x: this.x + this.w / 2,
        y: this.y + this.h,
        count: 6,
        color: '#9bb5d6',
        speedMin: 25,
        speedMax: 70,
        sizeMin: 1.8,
        sizeMax: 3.2,
        lifeMin: 0.18,
        lifeMax: 0.36,
        angleMin: -Math.PI,
        angleMax: 0,
        glow: false
      });
    }

    // Recover squash & stretch smoothly
    this.squashX += (1 - this.squashX) * Math.min(1, dt * 14);
    this.squashY += (1 - this.squashY) * Math.min(1, dt * 14);

    // Footstep sound
    if (this.grounded && Math.abs(this.vx) > 45) {
      audio?.playFootstep();
    }

    // Determine animation state
    if (this.damageAnimTimer > 0) {
      this.state = 'damage';
    } else if (this.switchAnimTimer > 0) {
      this.state = 'switch';
    } else if (!this.grounded) {
      this.state = this.vy < 0 ? 'jump' : 'fall';
    } else if (this.landTimer > 0) {
      this.state = 'land';
    } else if (Math.abs(this.vx) > 190) {
      this.state = 'run';
    } else if (Math.abs(this.vx) > 15) {
      this.state = 'walk';
    } else {
      this.state = 'idle';
    }
  }

  getCenter() {
    return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
  }

  render(ctx) {
    for (let i = 0; i < this.afterimages.length; i++) {
      const a = this.afterimages[i];
      const alpha = Math.max(0, a.life / a.maxLife) * 0.42;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = i % 2 === 0 ? '#9bc4e2' : '#e5132b';
      ctx.beginPath();
      ctx.roundRect(a.x + 4, a.y + 4, this.w - 8, this.h - 4, 6);
      ctx.fill();
      ctx.restore();
    }

    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 16) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.45;
    } else {
      ctx.save();
    }

    const cx = this.x + this.w / 2;
    const bottomY = this.y + this.h;
    ctx.translate(cx, bottomY);
    ctx.scale(this.facing * this.squashX, this.squashY);

    const t = this.animTime;
    const isMoving = this.state === 'walk' || this.state === 'run';
    const stride = isMoving ? Math.sin(t * (this.state === 'run' ? 16 : 10)) : 0;
    const bob = this.state === 'idle' ? Math.sin(t * 3.2) * 1.5 : Math.abs(stride) * -2;

    // Flowing shadow-woven scarf
    const scarfWave = Math.sin(t * 7) * 3 - (isMoving ? 6 : 0);
    ctx.fillStyle = this.state === 'damage' ? '#ff3d5a' : this.scarfColor;
    ctx.beginPath();
    ctx.moveTo(-4, -30 + bob);
    ctx.quadraticCurveTo(-15, -28 + bob + scarfWave, -22, -20 + bob + scarfWave * 1.3);
    ctx.quadraticCurveTo(-13, -18 + bob, -4, -24 + bob);
    ctx.closePath();
    ctx.fill();

    // Legs
    ctx.strokeStyle = '#141620';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -14 + bob);
    ctx.lineTo(-5 + stride * 7, -2);
    ctx.moveTo(4, -14 + bob);
    ctx.lineTo(5 - stride * 7, -2);
    ctx.stroke();

    // Cloak / Torso
    const cloakGrad = ctx.createLinearGradient(0, -34 + bob, 0, -10 + bob);
    cloakGrad.addColorStop(0, '#202430');
    cloakGrad.addColorStop(1, '#0b0c12');
    ctx.fillStyle = cloakGrad;
    ctx.beginPath();
    ctx.moveTo(-9, -12 + bob);
    ctx.lineTo(-7, -31 + bob);
    ctx.lineTo(7, -31 + bob);
    ctx.lineTo(10, -12 + bob);
    ctx.closePath();
    ctx.fill();

    // Glowing trim on cloak
    ctx.strokeStyle = this.state === 'switch' ? '#f4f1ec' : this.trimColor;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Hood / Head
    ctx.fillStyle = '#181a24';
    ctx.beginPath();
    ctx.arc(0, -35 + bob, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Hood visor / face shadow
    ctx.fillStyle = '#06070a';
    ctx.beginPath();
    ctx.arc(2.5, -34.5 + bob, 5.2, -Math.PI * 0.65, Math.PI * 0.65);
    ctx.fill();

    // Glowing eyes
    ctx.fillStyle = this.state === 'damage' ? '#ff3d5a' : '#9bc4e2';
    ctx.shadowColor = this.state === 'damage' ? '#ff3d5a' : '#9bc4e2';
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(4.2, -35 + bob, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
