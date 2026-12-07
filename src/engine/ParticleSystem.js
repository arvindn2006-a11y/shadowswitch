export class ParticleSystem {
  constructor() {
    this.particles = [];
    this.waves = [];
  }

  clear() {
    this.particles.length = 0;
    this.waves.length = 0;
  }

  emit({
    x,
    y,
    count = 10,
    color = '#56e0ff',
    speedMin = 30,
    speedMax = 140,
    sizeMin = 2,
    sizeMax = 5,
    lifeMin = 0.3,
    lifeMax = 0.8,
    gravity = 120,
    angleMin = 0,
    angleMax = Math.PI * 2,
    glow = true
  }) {
    for (let i = 0; i < count; i++) {
      const angle = angleMin + Math.random() * (angleMax - angleMin);
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const life = lifeMin + Math.random() * (lifeMax - lifeMin);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: sizeMin + Math.random() * (sizeMax - sizeMin),
        life,
        maxLife: life,
        color,
        gravity,
        glow
      });
    }
  }

  emitWave(x, y, color = '#56e0ff', maxRadius = 85, duration = 0.42) {
    this.waves.push({
      x,
      y,
      radius: 8,
      maxRadius,
      life: duration,
      maxLife: duration,
      color
    });
  }

  emitSwitchBurst(x1, y1, x2, y2) {
    // Dissolve player into dark + silver-blue particles
    this.emit({
      x: x1,
      y: y1,
      count: 26,
      color: '#9bc4e2',
      speedMin: 50,
      speedMax: 210,
      sizeMin: 2.5,
      sizeMax: 6,
      lifeMin: 0.35,
      lifeMax: 0.75,
      gravity: -30
    });
    this.emit({
      x: x1,
      y: y1,
      count: 18,
      color: '#111218',
      speedMin: 30,
      speedMax: 130,
      sizeMin: 4,
      sizeMax: 8,
      lifeMin: 0.3,
      lifeMax: 0.6,
      gravity: 20,
      glow: false
    });
    this.emitWave(x1, y1, '#e5132b', 95, 0.45);

    // Reform at target
    this.emit({
      x: x2,
      y: y2,
      count: 28,
      color: '#e5132b',
      speedMin: 60,
      speedMax: 220,
      sizeMin: 2.5,
      sizeMax: 6,
      lifeMin: 0.35,
      lifeMax: 0.75,
      gravity: -40
    });
    this.emitWave(x2, y2, '#9bc4e2', 105, 0.48);

    // Trail particles along the exchange line
    const steps = 12;
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const tx = x1 + (x2 - x1) * t;
      const ty = y1 + (y2 - y1) * t;
      this.emit({
        x: tx,
        y: ty,
        count: 2,
        color: i % 2 === 0 ? '#9bc4e2' : '#e5132b',
        speedMin: 10,
        speedMax: 45,
        sizeMin: 2,
        sizeMax: 4,
        lifeMin: 0.25,
        lifeMax: 0.45,
        gravity: 0
      });
    }
  }

  emitAmbientMote(width, height, color = null) {
    if (this.particles.length > 260) return;
    const isCrimson = Math.random() < 0.35;
    this.particles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 14,
      vy: -8 - Math.random() * 14,
      size: 1.1 + Math.random() * 2.2,
      life: 2.5 + Math.random() * 2.5,
      maxLife: 5,
      color: color || (isCrimson ? 'rgba(229, 19, 43, 0.45)' : 'rgba(155, 196, 226, 0.5)'),
      gravity: 0,
      glow: true
    });
  }

  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      w.life -= dt;
      if (w.life <= 0) {
        this.waves.splice(i, 1);
        continue;
      }
      const progress = 1 - w.life / w.maxLife;
      w.radius = 10 + (w.maxRadius - 10) * progress;
    }
  }

  render(ctx) {
    for (const p of this.particles) {
      const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.glow) {
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 8;
      }
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const w of this.waves) {
      const alpha = Math.max(0, w.life / w.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = w.color;
      ctx.lineWidth = 3 * alpha + 1;
      ctx.shadowColor = w.color;
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }
}
