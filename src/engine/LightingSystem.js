import { getSolidRects } from '../game/Physics.js';

function castRayAgainstSolids(ox, oy, dx, dy, maxDist, solids) {
  let bestT = maxDist;
  for (let i = 0; i < solids.length; i++) {
    const r = solids[i];
    let tmin = 0;
    let tmax = bestT;

    if (Math.abs(dx) < 1e-6) {
      if (ox < r.x || ox > r.x + r.w) continue;
    } else {
      const invD = 1 / dx;
      let t1 = (r.x - ox) * invD;
      let t2 = (r.x + r.w - ox) * invD;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (Math.abs(dy) < 1e-6) {
      if (oy < r.y || oy > r.y + r.h) continue;
    } else {
      const invD = 1 / dy;
      let t1 = (r.y - oy) * invD;
      let t2 = (r.y + r.h - oy) * invD;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) continue;
    }

    if (tmin > 2 && tmin < bestT) {
      bestT = tmin;
    }
  }
  return bestT;
}

export class LightingSystem {
  constructor() {
    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');
  }

  ensureSize(width, height) {
    if (this.lightCanvas.width !== width || this.lightCanvas.height !== height) {
      this.lightCanvas.width = width;
      this.lightCanvas.height = height;
    }
  }

  renderLighting(mainCtx, camera, level, player, shadows, viewW, viewH, zoom = 1) {
    this.ensureSize(viewW, viewH);
    const lctx = this.lightCtx;
    const darkness = level.ambientDarkness ?? 0.56;
    const vW = viewW / zoom;
    const vH = viewH / zoom;

    lctx.clearRect(0, 0, viewW, viewH);
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.fillStyle = `rgba(4, 6, 16, ${darkness})`;
    lctx.fillRect(0, 0, viewW, viewH);

    // Carve out light pools using destination-out in virtual world coordinates
    lctx.scale(zoom, zoom);
    lctx.globalCompositeOperation = 'destination-out';

    const carveRadial = (wx, wy, radius, strength = 0.92) => {
      const sx = wx - camera.x;
      const sy = wy - camera.y;
      if (sx + radius < 0 || sx - radius > vW || sy + radius < 0 || sy - radius > vH) return;
      const grad = lctx.createRadialGradient(sx, sy, radius * 0.08, sx, sy, radius);
      grad.addColorStop(0, `rgba(0,0,0,${strength})`);
      grad.addColorStop(0.55, `rgba(0,0,0,${strength * 0.45})`);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = grad;
      lctx.beginPath();
      lctx.arc(sx, sy, radius, 0, Math.PI * 2);
      lctx.fill();
    };

    // Player aura light
    const pc = player.getCenter();
    carveRadial(pc.x, pc.y, 145, 0.85);

    // Shadow aura lights
    for (const s of shadows) {
      if (!s.visible) continue;
      const sc = s.getCenter();
      carveRadial(sc.x, sc.y, 95, 0.65);
    }

    // Crystals & Exit portal glow
    for (const c of level.crystals) {
      if (!c.collected) carveRadial(c.x + 10, c.y + 12, 70, 0.6);
    }
    for (const orb of level.energyOrbs) {
      if (orb.available) carveRadial(orb.x + 11, orb.y + 11, 80, 0.7);
    }
    carveRadial(level.exit.x + level.exit.w / 2, level.exit.y + level.exit.h / 2, 165, 0.95);

    const solids = getSolidRects(level);
    const occludedCones = [];

    // Level light sources
    for (const light of level.lights) {
      if (!light.enabled) continue;
      if (light.type === 'ambient') {
        carveRadial(light.x, light.y, light.radius, 0.9);
      } else {
        // Occluded spotlight cone
        const sx = light.x - camera.x;
        const sy = light.y - camera.y;
        const r = light.radius;
        const steps = 18;
        const pts = [];
        const startA = light.angle - light.spread;
        const endA = light.angle + light.spread;
        for (let i = 0; i <= steps; i++) {
          const a = startA + ((endA - startA) * i) / steps;
          const dx = Math.cos(a);
          const dy = Math.sin(a);
          const hit = castRayAgainstSolids(light.x, light.y, dx, dy, r, solids);
          pts.push({ x: sx + dx * hit, y: sy + dy * hit });
        }
        occludedCones.push({ light, sx, sy, r, pts });

        const grad = lctx.createRadialGradient(sx, sy, 8, sx, sy, r);
        grad.addColorStop(0, 'rgba(0,0,0,0.95)');
        grad.addColorStop(0.7, 'rgba(0,0,0,0.55)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.moveTo(sx, sy);
        for (let i = 0; i < pts.length; i++) {
          lctx.lineTo(pts[i].x, pts[i].y);
        }
        lctx.closePath();
        lctx.fill();
      }
    }

    lctx.restore();

    // Composite darkness onto main canvas
    mainCtx.save();
    mainCtx.drawImage(this.lightCanvas, 0, 0);

    // Additive volumetric spotlight beams (clipped by occlusion)
    mainCtx.scale(zoom, zoom);
    mainCtx.globalCompositeOperation = 'screen';
    for (const cone of occludedCones) {
      const { light, sx, sy, r, pts } = cone;
      const beamGrad = mainCtx.createRadialGradient(sx, sy, 4, sx, sy, r);
      beamGrad.addColorStop(0, light.color);
      beamGrad.addColorStop(1, 'rgba(155, 196, 226, 0)');
      mainCtx.fillStyle = beamGrad;
      mainCtx.beginPath();
      mainCtx.moveTo(sx, sy);
      for (let i = 0; i < pts.length; i++) {
        mainCtx.lineTo(pts[i].x, pts[i].y);
      }
      mainCtx.closePath();
      mainCtx.fill();
    }
    mainCtx.restore();
  }
}
