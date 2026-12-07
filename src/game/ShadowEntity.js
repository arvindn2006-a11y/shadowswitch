import { resolveEntityPhysics, isPositionSafeForEntity } from './Physics.js';

export class ShadowTarget {
  constructor(x, y, opts = {}) {
    this.id = opts.id || 'shadow';
    this.w = 28;
    this.h = 44;
    this.x = x;
    this.y = y;
    this.initialX = x;
    this.initialY = y;
    this.safeX = x;
    this.safeY = y;
    this.abyssTimer = 0;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
    this.facing = opts.facing ?? -1;
    this.isPrimary = opts.isPrimary ?? true;
    this.mode = opts.mode || 'anchor'; // 'anchor' | 'lightCast' | 'mirror'
    this.mirrorAxisX = opts.mirrorAxisX ?? null;
    this.pinned = false;
    this.lightSourceId = opts.lightSourceId || null;
    this.valid = true;
    this.invalidReason = '';
    this.pulseTime = Math.random() * Math.PI * 2;
    this.visible = true;
  }

  getCenter() {
    return { x: this.x + this.w / 2, y: this.y + this.h / 2 };
  }

  recoverToSafeAnchor(level) {
    if (this.mode === 'lightCast') return;
    const safeCheck = level
      ? isPositionSafeForEntity(this.safeX, this.safeY, this.w, this.h, level)
      : { safe: true };
    if (safeCheck.safe) {
      this.x = this.safeX;
      this.y = this.safeY;
    } else {
      this.x = this.initialX;
      this.y = this.initialY;
    }
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
    this.abyssTimer = 0;
    if (level) {
      const safety = isPositionSafeForEntity(this.x, this.y, this.w, this.h, level);
      this.valid = safety.safe;
      this.invalidReason = safety.reason;
    }
  }

  resetToInitial() {
    this.x = this.initialX;
    this.y = this.initialY;
    this.safeX = this.initialX;
    this.safeY = this.initialY;
    this.vx = 0;
    this.vy = 0;
    this.grounded = false;
    this.standingPlatform = null;
    this.abyssTimer = 0;
    this.valid = true;
    this.invalidReason = '';
  }

  update(dt, level, player) {
    this.pulseTime += dt * 3.5;

    if (this.mode === 'lightCast' && this.lightSourceId) {
      // Position is computed dynamically from the linked light source
      const light = level.lights.find((l) => l.id === this.lightSourceId);
      if (!light || !light.enabled) {
        this.visible = false;
        this.valid = false;
        this.invalidReason = 'Light source inactive';
        return;
      }
      this.visible = true;
      // Project shadow along light beam direction onto nearest platform below beam tip
      const targetPos = light.getProjectedShadowPos(player, level);
      if (targetPos) {
        this.x += (targetPos.x - this.x) * Math.min(1, dt * 8);
        this.y += (targetPos.y - this.y) * Math.min(1, dt * 8);
      } else {
        this.visible = false;
        this.valid = false;
        this.invalidReason = 'No surface in light path';
        return;
      }
    } else {
      // Carry with moving platform (both horizontal and vertical)
      const carryDx =
        this.grounded && this.standingPlatform ? (this.standingPlatform.dx || 0) : 0;
      if (this.grounded && this.standingPlatform && this.standingPlatform.dy) {
        this.y += this.standingPlatform.dy;
      }

      if (this.mode === 'mirror' && !this.pinned && player) {
        this.vx = -player.vx * 0.92;
        if (Math.abs(player.vx) > 5) {
          this.facing = -Math.sign(player.vx);
        }
        if (this.grounded && player.vy < -320 && !player.grounded) {
          this.vy = player.jumpSpeed * 0.94;
          this.grounded = false;
        }
      } else if (this.mode === 'mirror' && this.pinned) {
        this.vx = 0;
      }

      resolveEntityPhysics(this, level, dt, { carryDx, role: 'shadow' });

      // Recover anchor shadow if it falls into the abyss
      if (this.y > level.height + 40) {
        this.abyssTimer += dt;
        this.valid = false;
        this.invalidReason = 'Shadow lost in abyss';
        if (this.abyssTimer >= 0.45 || this.y > level.height + 120) {
          this.recoverToSafeAnchor(level);
        }
        return;
      }
      this.abyssTimer = 0;
    }

    // Validate safety of switching to this shadow
    const safety = isPositionSafeForEntity(this.x, this.y, this.w, this.h, level);
    this.valid = safety.safe;
    this.invalidReason = safety.reason;

    if (
      this.mode !== 'lightCast' &&
      safety.safe &&
      this.grounded &&
      this.standingPlatform &&
      this.standingPlatform.type !== 'disappearing'
    ) {
      this.safeX = this.x;
      this.safeY = this.y;
    }
  }

  render(ctx, isSelected, inRange, energyOk, cooldownOk) {
    if (!this.visible) return;
    const cx = this.x + this.w / 2;
    const bottomY = this.y + this.h;
    const pulse = 0.5 + 0.5 * Math.sin(this.pulseTime);
    const canSwitch = this.valid && inRange && energyOk && cooldownOk;

    ctx.save();

    // Target ring / highlight
    if (isSelected) {
      const ringColor = canSwitch ? '#9bc4e2' : '#ff3d5a';
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = ringColor;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.ellipse(cx, bottomY - 2, 20 + pulse * 4, 7, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Overhead diamond indicator
      ctx.fillStyle = ringColor;
      const dy = this.y - 16 - pulse * 4;
      ctx.beginPath();
      ctx.moveTo(cx, dy - 6);
      ctx.lineTo(cx + 6, dy);
      ctx.lineTo(cx, dy + 6);
      ctx.lineTo(cx - 6, dy);
      ctx.closePath();
      ctx.fill();

      // World-space invalid reason tag
      if (!canSwitch) {
        const tag = !this.valid
          ? (this.invalidReason || 'BLOCKED').toUpperCase()
          : !inRange
          ? 'OUT OF RANGE'
          : !energyOk
          ? 'NO ENERGY'
          : 'RECHARGING';
        ctx.save();
        ctx.font = '700 9px Inter, sans-serif';
        ctx.textAlign = 'center';
        const tw = ctx.measureText(tag).width + 10;
        ctx.fillStyle = 'rgba(12, 6, 10, 0.85)';
        ctx.strokeStyle = 'rgba(255, 61, 90, 0.75)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(cx - tw / 2, dy - 26, tw, 15, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ff9eb0';
        ctx.fillText(tag, cx, dy - 15.5);
        ctx.restore();
      }
    }

    // Shadow silhouette
    ctx.translate(cx, bottomY);
    ctx.scale(this.facing, 1);

    const edgeColor = !this.valid
      ? '#ff3d5a'
      : canSwitch
      ? '#e5132b'
      : '#555866';

    ctx.shadowColor = edgeColor;
    ctx.shadowBlur = isSelected ? 16 : 8;
    ctx.fillStyle = 'rgba(5, 6, 10, 0.92)';
    ctx.strokeStyle = edgeColor;
    ctx.lineWidth = isSelected ? 2 : 1.3;

    // Living shadow body
    const sway = Math.sin(this.pulseTime * 0.9) * 1.6;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-8, -30 + sway);
    ctx.lineTo(-5, -39 + sway);
    ctx.arc(0, -35 + sway, 8, Math.PI * 1.1, -Math.PI * 0.1);
    ctx.lineTo(8, -30 + sway);
    ctx.lineTo(10, -2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shadow eyes
    ctx.fillStyle = !this.valid ? '#ff4d6d' : '#b794ff';
    ctx.beginPath();
    ctx.arc(3.5, -35 + sway, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Pin badge for anchored/mirror shadows
    if (this.pinned) {
      ctx.fillStyle = '#9bc4e2';
      ctx.beginPath();
      ctx.arc(0, -47 + sway, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Invalid X marker
    if (isSelected && !canSwitch) {
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-7, -26);
      ctx.lineTo(7, -14);
      ctx.moveTo(7, -26);
      ctx.lineTo(-7, -14);
      ctx.stroke();
    }

    ctx.restore();
  }
}
