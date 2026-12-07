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

    // Level light sources
    for (const light of level.lights) {
      if (!light.enabled) continue;
      if (light.type === 'ambient') {
        carveRadial(light.x, light.y, light.radius, 0.9);
      } else {
        // Spotlight cone
        const sx = light.x - camera.x;
        const sy = light.y - camera.y;
        const r = light.radius;
        const grad = lctx.createRadialGradient(sx, sy, 8, sx, sy, r);
        grad.addColorStop(0, 'rgba(0,0,0,0.95)');
        grad.addColorStop(0.7, 'rgba(0,0,0,0.55)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lctx.fillStyle = grad;
        lctx.beginPath();
        lctx.moveTo(sx, sy);
        lctx.arc(sx, sy, r, light.angle - light.spread, light.angle + light.spread);
        lctx.closePath();
        lctx.fill();
      }
    }

    lctx.restore();

    // Composite darkness onto main canvas
    mainCtx.save();
    mainCtx.drawImage(this.lightCanvas, 0, 0);

    // Additive volumetric spotlight beams
    mainCtx.scale(zoom, zoom);
    mainCtx.globalCompositeOperation = 'screen';
    for (const light of level.lights) {
      if (!light.enabled || light.type === 'ambient') continue;
      const sx = light.x - camera.x;
      const sy = light.y - camera.y;
      const r = light.radius;
      const beamGrad = mainCtx.createRadialGradient(sx, sy, 4, sx, sy, r);
      beamGrad.addColorStop(0, light.color);
      beamGrad.addColorStop(1, 'rgba(86, 224, 255, 0)');
      mainCtx.fillStyle = beamGrad;
      mainCtx.beginPath();
      mainCtx.moveTo(sx, sy);
      mainCtx.arc(sx, sy, r, light.angle - light.spread * 0.85, light.angle + light.spread * 0.85);
      mainCtx.closePath();
      mainCtx.fill();
    }
    mainCtx.restore();
  }
}
