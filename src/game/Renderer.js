export class Renderer {
  constructor(lightingSystem) {
    this.lighting = lightingSystem;
  }

  renderWorld(ctx, state, viewW, viewH, time) {
    const { level, camera, player, shadows, selectedShadow, particles, switchRange, energy, switchCost, cooldown, switchCooldown, popups } = state;
    const zoom = camera.zoom ?? 1;

    ctx.clearRect(0, 0, viewW, viewH);
    this.drawBackground(ctx, level.theme, camera, viewW, viewH, time);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);

    // Draw platforms
    for (const p of level.platforms) {
      this.drawPlatform(ctx, p, level.theme, time);
    }

    // Draw glowing energy conduits linking triggers to doors, lights, and exit
    this.drawConduits(ctx, level, time);

    // Draw doors & phase barriers
    for (const d of level.doors) {
      this.drawDoor(ctx, d);
    }
    if (level.barriers) {
      for (const b of level.barriers) {
        this.drawPhaseBarrier(ctx, b, time);
      }
    }
    if (level.blocks) {
      for (const blk of level.blocks) {
        this.drawPushBlock(ctx, blk);
      }
    }
    if (level.gravityZones) {
      for (const gz of level.gravityZones) {
        this.drawGravityZone(ctx, gz, time);
      }
    }

    // Draw pressure plates
    for (const plate of level.plates) {
      this.drawPlate(ctx, plate);
    }

    // Draw light switches
    for (const sw of level.switches) {
      this.drawLightSwitch(ctx, sw, time);
    }

    // Draw checkpoints
    for (const cp of level.checkpoints) {
      this.drawCheckpoint(ctx, cp, time);
    }

    // Draw exit portal
    this.drawExitPortal(ctx, level.exit, time);

    // Draw hazards
    for (const haz of level.hazards) {
      this.drawHazard(ctx, haz);
    }

    // Draw enemies & boss
    for (const enemy of level.enemies) {
      this.drawEnemy(ctx, enemy);
    }
    if (state.boss && !state.boss.defeated) {
      state.boss.render(ctx);
    }

    // Draw crystals & energy orbs
    for (const c of level.crystals) {
      if (!c.collected) this.drawCrystal(ctx, c);
    }
    for (const orb of level.energyOrbs) {
      if (orb.available) this.drawEnergyOrb(ctx, orb);
    }

    // Draw light source emitters
    for (const light of level.lights) {
      if (light.type !== 'ambient') {
        this.drawLightEmitter(ctx, light);
      }
    }

    // Draw switch range ring & tether to selected shadow
    if (selectedShadow && selectedShadow.visible) {
      const pc = player.getCenter();
      const sc = selectedShadow.getCenter();
      const dist = Math.hypot(sc.x - pc.x, sc.y - pc.y);
      const inRange = dist <= switchRange;
      const energyOk = energy >= switchCost;
      const cooldownOk = cooldown <= 0;
      const canSwitch = selectedShadow.valid && inRange && energyOk && cooldownOk;

      // Subtle range circle around player
      ctx.save();
      ctx.strokeStyle = 'rgba(155, 196, 226, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.arc(pc.x, pc.y, switchRange, 0, Math.PI * 2);
      ctx.stroke();

      // Curved trajectory arc
      const midX = (pc.x + sc.x) * 0.5;
      const midY = Math.min(pc.y, sc.y) - Math.min(95, dist * 0.24);
      ctx.strokeStyle = canSwitch ? 'rgba(155, 196, 226, 0.58)' : 'rgba(229, 19, 43, 0.52)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.lineDashOffset = -time * 28;
      ctx.beginPath();
      ctx.moveTo(pc.x, pc.y);
      ctx.quadraticCurveTo(midX, midY, sc.x, sc.y);
      ctx.stroke();

      // Destination ghost silhouette preview
      ctx.setLineDash([]);
      ctx.fillStyle = canSwitch ? 'rgba(155, 196, 226, 0.16)' : 'rgba(229, 19, 43, 0.14)';
      ctx.strokeStyle = canSwitch ? 'rgba(155, 196, 226, 0.45)' : 'rgba(229, 19, 43, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(selectedShadow.x + 2, selectedShadow.y + 2, player.w - 4, player.h - 2, 7);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Diegetic switch cooldown arc around player's feet
    if (cooldown > 0 && switchCooldown > 0) {
      const ratio = Math.max(0, Math.min(1, 1 - cooldown / switchCooldown));
      const pc = player.getCenter();
      ctx.save();
      ctx.strokeStyle = 'rgba(155, 196, 226, 0.72)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(pc.x, player.y + player.h - 2, 20, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
      ctx.stroke();
      ctx.restore();
    }

    // Draw cast shadows on ground beneath player
    this.drawGroundCastShadow(ctx, player, level);

    // Draw shadows
    for (const s of shadows) {
      const pc = player.getCenter();
      const sc = s.getCenter();
      const inRange = Math.hypot(sc.x - pc.x, sc.y - pc.y) <= switchRange;
      s.render(ctx, s === selectedShadow, inRange, energy >= switchCost, cooldown <= 0);
    }

    // High-contrast mode subtle outline boost on hazards & shadows
    if (state.highContrast) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      for (const haz of level.hazards) {
        const hb = haz.getHitbox ? haz.getHitbox() : haz;
        if (hb) ctx.strokeRect(hb.x, hb.y, hb.w, hb.h);
      }
      ctx.restore();
    }

    // Draw player
    player.render(ctx);

    // Draw particles & energy waves
    particles.render(ctx);

    // Draw active shadow abilities (Echo, Rift)
    if (state.abilities) {
      state.abilities.render(ctx, time);
    }

    // Draw floating world score/pickup popups
    if (popups && popups.length > 0) {
      this.drawPopups(ctx, popups);
    }

    // Draw floating world hints (Level 1 tutorial signs)
    if (level.hints) {
      const inputMode = state.inputMode || 'keyboard';
      for (const h of level.hints) {
        this.drawWorldHint(ctx, h, time, inputMode);
      }
    }

    ctx.restore();

    // Dynamic lighting & darkness pass
    this.lighting.renderLighting(ctx, camera, level, player, shadows, viewW, viewH, zoom);
  }

  drawBackground(ctx, theme, camera, w, h, time) {
    const palettes = {
      ruins: ['#040509', '#0b0e17', '#131824'],
      temple: ['#050508', '#120a10', '#1d0f16'],
      underground: ['#030408', '#090e16', '#101824'],
      fortress: ['#040408', '#11090f', '#1c0f1b']
    };
    const [c0, c1, c2] = palettes[theme] || palettes.ruins;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, c0);
    grad.addColorStop(0.65, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Stars
    ctx.fillStyle = 'rgba(220, 240, 255, 0.55)';
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 193 - camera.x * 0.08) % w + w) % w;
      const sy = (i * 89) % (h * 0.65);
      const twinkle = 0.4 + 0.6 * Math.sin(time * 2 + i);
      ctx.globalAlpha = twinkle * 0.65;
      ctx.fillRect(sx, sy, (i % 2) + 1, (i % 2) + 1);
    }
    ctx.globalAlpha = 1;

    if (theme === 'ruins' || theme === 'fortress') {
      // Silver-blue & Crimson Moon
      const mx = w * 0.78 - camera.x * 0.04;
      const my = h * 0.2;
      const moonGrad = ctx.createRadialGradient(mx, my, 12, mx, my, 95);
      moonGrad.addColorStop(0, theme === 'fortress' ? 'rgba(229, 19, 43, 0.85)' : 'rgba(205, 224, 242, 0.9)');
      moonGrad.addColorStop(0.4, theme === 'fortress' ? 'rgba(180, 20, 45, 0.25)' : 'rgba(155, 196, 226, 0.22)');
      moonGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(mx, my, 95, 0, Math.PI * 2);
      ctx.fill();
    }

    if (theme === 'temple') {
      // Giant background mechanical gears
      ctx.save();
      ctx.strokeStyle = 'rgba(160, 130, 220, 0.12)';
      ctx.lineWidth = 6;
      for (let g = 0; g < 3; g++) {
        const gx = ((g * 380 + 180 - camera.x * 0.15) % (w + 300)) - 100;
        const gy = 160 + g * 85;
        const r = 68 + g * 18;
        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(time * (g % 2 === 0 ? 0.22 : -0.18));
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
        for (let t = 0; t < 8; t++) {
          const a = (t / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * (r - 12), Math.sin(a) * (r - 12));
          ctx.lineTo(Math.cos(a) * (r + 12), Math.sin(a) * (r + 12));
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // Theme-specific parallax silhouettes
    ctx.fillStyle = 'rgba(7, 10, 22, 0.55)';
    for (let i = 0; i < 8; i++) {
      const px = ((i * 220 - camera.x * 0.25) % (w + 220) + (w + 220)) % (w + 220) - 110;
      const ph = 140 + (i % 3) * 60;
      if (theme === 'underground') {
        // Hanging stalactites + stone pillars
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px + 22, 55 + (i % 3) * 28);
        ctx.lineTo(px + 44, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(px + 4, h - ph * 0.85, 38, ph * 0.85);
      } else if (theme === 'fortress') {
        // Pointed crimson-lit spires
        ctx.beginPath();
        ctx.moveTo(px, h);
        ctx.lineTo(px + 23, h - ph - 32);
        ctx.lineTo(px + 46, h);
        ctx.closePath();
        ctx.fill();
      } else {
        // Ancient broken pillars & archways
        ctx.fillRect(px, h - ph, 46, ph);
        if (i % 2 === 0) {
          ctx.fillRect(px - 6, h - ph - 8, 58, 10);
        }
      }
    }

    // Low atmospheric fog
    const fogGrad = ctx.createLinearGradient(0, h * 0.72, 0, h);
    fogGrad.addColorStop(0, 'rgba(15, 25, 45, 0)');
    fogGrad.addColorStop(1, 'rgba(12, 22, 42, 0.45)');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
  }

  drawPlatform(ctx, p, theme, time) {
    if ((p.type === 'disappearing' || p.type === 'crumbling') && !p.active) {
      // Ghost outline
      ctx.save();
      ctx.strokeStyle = p.type === 'crumbling' ? 'rgba(229, 19, 43, 0.25)' : 'rgba(120, 180, 255, 0.22)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.restore();
      return;
    }

    ctx.save();
    if (p.type === 'disappearing' && p.warning) {
      if (Math.floor(time * 16) % 2 === 0) ctx.globalAlpha = 0.5;
    } else if (p.type === 'crumbling' && p.warning) {
      ctx.translate(Math.sin(time * 55) * 2.5, 0);
    }

    const topColors = {
      ruins: '#262b38',
      temple: '#331c24',
      underground: '#1e2836',
      fortress: '#381822'
    };
    const bodyColors = {
      ruins: '#0e1017',
      temple: '#140c10',
      underground: '#0b0f16',
      fortress: '#120a10'
    };

    ctx.fillStyle = bodyColors[theme] || '#0e1017';
    ctx.fillRect(p.x, p.y, p.w, p.h);

    // Procedural stone masonry seams on solid platforms
    if (p.type === 'solid' && p.h >= 36) {
      ctx.strokeStyle = 'rgba(155, 196, 226, 0.07)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let ry = p.y + 24; ry < p.y + p.h - 6; ry += 24) {
        ctx.moveTo(p.x + 2, ry);
        ctx.lineTo(p.x + p.w - 2, ry);
        const offset = ((ry - p.y) / 24) % 2 === 0 ? 0 : 22;
        for (let rx = p.x + 24 + offset; rx < p.x + p.w - 6; rx += 44) {
          ctx.moveTo(rx, ry - 24);
          ctx.lineTo(rx, ry);
        }
      }
      ctx.stroke();
    }

    // Top stone rim
    ctx.fillStyle = topColors[theme] || '#262b38';
    ctx.fillRect(p.x, p.y, p.w, Math.min(8, p.h));

    // Moving or disappearing rune accent
    if (p.type === 'moving') {
      ctx.fillStyle = '#9bc4e2';
      ctx.fillRect(p.x + 6, p.y + 2, p.w - 12, 3);
    } else if (p.type === 'disappearing') {
      ctx.fillStyle = '#e5132b';
      ctx.fillRect(p.x + 6, p.y + 2, p.w - 12, 3);
    } else if (p.type === 'crumbling') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(p.x + 6, p.y + 2, p.w - 12, 3);
    }

    ctx.strokeStyle = 'rgba(150, 200, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    ctx.restore();
  }

  drawDoor(ctx, d) {
    const slide = d.openProgress * (d.h - 8);
    const drawH = Math.max(8, d.h - slide);
    ctx.save();
    ctx.fillStyle = d.open ? '#182234' : '#2a121c';
    ctx.fillRect(d.x, d.y, d.w, drawH);
    ctx.strokeStyle = d.open ? '#9bc4e2' : '#e5132b';
    ctx.lineWidth = 2;
    ctx.strokeRect(d.x + 1, d.y + 1, d.w - 2, drawH - 2);
    ctx.restore();
  }

  drawPhaseBarrier(ctx, b, time) {
    ctx.save();
    const isShadow = b.kind === 'shadow';
    const color = isShadow ? '#e5132b' : '#9bc4e2';
    ctx.fillStyle = isShadow ? 'rgba(229, 19, 43, 0.18)' : 'rgba(155, 196, 226, 0.18)';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -time * 24;
    ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1);
    ctx.restore();
  }

  drawPushBlock(ctx, blk) {
    ctx.save();
    ctx.fillStyle = '#181b26';
    ctx.fillRect(blk.x, blk.y, blk.w, blk.h);
    ctx.strokeStyle = '#9bc4e2';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(blk.x + 0.5, blk.y + 0.5, blk.w - 1, blk.h - 1);
    ctx.fillStyle = '#e5132b';
    ctx.fillRect(blk.x + blk.w * 0.35, blk.y + blk.h * 0.35, blk.w * 0.3, blk.h * 0.3);
    ctx.restore();
  }

  drawGravityZone(ctx, gz, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(155, 196, 226, 0.08)';
    ctx.fillRect(gz.x, gz.y, gz.w, gz.h);
    ctx.strokeStyle = 'rgba(155, 196, 226, 0.35)';
    ctx.setLineDash([4, 6]);
    ctx.lineDashOffset = time * 30;
    ctx.strokeRect(gz.x + 0.5, gz.y + 0.5, gz.w - 1, gz.h - 1);
    ctx.restore();
  }

  drawPlate(ctx, plate) {
    ctx.save();
    const yOff = plate.pressed ? 5 : 0;
    ctx.fillStyle = '#181c28';
    ctx.fillRect(plate.x - 4, plate.y + 6, plate.w + 8, 6);
    ctx.fillStyle = plate.pressed ? '#9bc4e2' : '#e5132b';
    ctx.shadowColor = plate.pressed ? '#9bc4e2' : '#e5132b';
    ctx.shadowBlur = plate.pressed ? 12 : 6;
    ctx.fillRect(plate.x, plate.y + yOff, plate.w, 6);
    ctx.restore();
  }

  drawLightSwitch(ctx, sw, time) {
    ctx.save();
    const cx = sw.x + sw.w / 2;
    const cy = sw.y + sw.h / 2;
    ctx.fillStyle = '#1d2232';
    ctx.fillRect(cx - 5, sw.y + 10, 10, sw.h - 10);
    ctx.fillStyle = sw.active ? '#9bc4e2' : '#e5132b';
    ctx.shadowColor = sw.active ? '#9bc4e2' : '#e5132b';
    ctx.shadowBlur = 12 + Math.sin(time * 5) * 3;
    ctx.beginPath();
    ctx.moveTo(cx, sw.y);
    ctx.lineTo(cx + 9, cy - 4);
    ctx.lineTo(cx, cy + 8);
    ctx.lineTo(cx - 9, cy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawCheckpoint(ctx, cp, time) {
    ctx.save();
    const cx = cp.x + cp.w / 2;
    ctx.fillStyle = '#2a3552';
    ctx.fillRect(cx - 3, cp.y + 8, 6, cp.h - 8);
    ctx.fillStyle = cp.activated ? '#70f8ba' : '#6c7a9c';
    ctx.shadowColor = cp.activated ? '#70f8ba' : 'transparent';
    ctx.shadowBlur = cp.activated ? 14 : 0;
    ctx.beginPath();
    ctx.arc(cx, cp.y + 8, 7 + (cp.activated ? Math.sin(time * 5) * 1.5 : 0), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawExitPortal(ctx, exit, time) {
    ctx.save();
    const cx = exit.x + exit.w / 2;
    const cy = exit.y + exit.h / 2;
    const color = exit.unlocked ? '#9bc4e2' : '#e5132b';
    ctx.shadowColor = color;
    ctx.shadowBlur = exit.unlocked ? 24 : 8;

    // Outer stone arch
    ctx.strokeStyle = '#394b73';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, exit.w * 0.52, exit.h * 0.52, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Inner swirl
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.ellipse(
        cx,
        cy,
        exit.w * (0.24 + i * 0.08),
        exit.h * (0.26 + i * 0.08),
        time * (i % 2 === 0 ? 1.5 : -1.2),
        0,
        Math.PI * 1.5
      );
      ctx.stroke();
    }

    if (!exit.unlocked) {
      ctx.fillStyle = 'rgba(255, 77, 109, 0.85)';
      ctx.font = '700 10px Inter, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('LOCKED', cx, exit.y - 8);
    }
    ctx.restore();
  }

  drawHazard(ctx, haz) {
    ctx.save();
    if (haz.type === 'laser') {
      if (haz.active) {
        ctx.fillStyle = '#ff3d5a';
        ctx.shadowColor = '#e5132b';
        ctx.shadowBlur = 14;
        ctx.fillRect(haz.x, haz.y, haz.w, haz.h);
        ctx.fillStyle = '#ffd6dc';
        if (haz.w >= haz.h) {
          ctx.fillRect(haz.x, haz.y + haz.h * 0.3, haz.w, Math.max(2, haz.h * 0.4));
        } else {
          ctx.fillRect(haz.x + haz.w * 0.3, haz.y, Math.max(2, haz.w * 0.4), haz.h);
        }
      } else if (haz.warning) {
        ctx.strokeStyle = 'rgba(255, 61, 90, 0.55)';
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(haz.x, haz.y, haz.w, haz.h);
      }
      ctx.restore();
      return;
    }
    if (haz.type === 'blade') {
      ctx.translate(haz.x, haz.y);
      ctx.rotate(haz.angle);
      ctx.fillStyle = '#c8d6f0';
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 2;
      const teeth = 8;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const r = i % 2 === 0 ? haz.radius : haz.radius * 0.62;
        const a = (i / (teeth * 2)) * Math.PI * 2;
        if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Spikes
      const count = Math.max(2, Math.floor(haz.w / 14));
      const sw = haz.w / count;
      ctx.fillStyle = '#ff4d6d';
      for (let i = 0; i < count; i++) {
        ctx.beginPath();
        ctx.moveTo(haz.x + i * sw, haz.y + haz.h);
        ctx.lineTo(haz.x + i * sw + sw / 2, haz.y);
        ctx.lineTo(haz.x + (i + 1) * sw, haz.y + haz.h);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawEnemy(ctx, e) {
    ctx.save();
    const cx = e.x + e.w / 2;
    const cy = e.y + e.h / 2 + Math.sin(e.anim) * 3;
    ctx.fillStyle = '#221233';
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 18);
    ctx.lineTo(cx + 13, cy + 4);
    ctx.lineTo(cx + 8, cy + 18);
    ctx.lineTo(cx - 8, cy + 18);
    ctx.lineTo(cx - 13, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing eye + directional telegraph sweep
    ctx.fillStyle = e.pauseTimer > 0 ? '#ffd166' : '#ff3d5a';
    ctx.beginPath();
    ctx.arc(cx + e.dir * 4, cy - 4, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = e.pauseTimer > 0 ? 'rgba(255, 209, 102, 0.14)' : 'rgba(229, 19, 43, 0.1)';
    ctx.beginPath();
    ctx.moveTo(cx + e.dir * 6, cy - 4);
    ctx.lineTo(cx + e.dir * 52, cy - 16);
    ctx.lineTo(cx + e.dir * 52, cy + 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawConduits(ctx, level, time) {
    const sources = {};
    for (const p of level.plates) {
      sources[p.id] = { x: p.x + p.w / 2, y: p.y + 6, active: p.pressed };
    }
    for (const sw of level.switches) {
      sources[sw.id] = { x: sw.x + sw.w / 2, y: sw.y + sw.h / 2, active: sw.active };
    }

    const drawLink = (srcId, tx, ty) => {
      const src = sources[srcId];
      if (!src) return;
      ctx.save();
      ctx.strokeStyle = src.active ? 'rgba(155, 196, 226, 0.36)' : 'rgba(229, 19, 43, 0.18)';
      ctx.lineWidth = src.active ? 2 : 1.2;
      ctx.setLineDash([5, 7]);
      ctx.lineDashOffset = src.active ? -time * 24 : 0;
      ctx.beginPath();
      ctx.moveTo(src.x, src.y);
      ctx.lineTo(src.x, ty);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.restore();
    };

    for (const d of level.doors) {
      for (const tid of d.triggerIds) {
        drawLink(tid, d.x + d.w / 2, d.y + d.h / 2);
      }
    }
    for (const l of level.lights) {
      if (l.toggleById) {
        drawLink(l.toggleById, l.x, l.y);
      }
    }
  }

  drawPopups(ctx, popups) {
    ctx.save();
    ctx.font = '700 11px Inter, sans-serif';
    ctx.textAlign = 'center';
    for (const pop of popups) {
      const alpha = Math.max(0, Math.min(1, pop.life / pop.maxLife));
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pop.color || '#f4f1ec';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
      ctx.shadowBlur = 4;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  drawCrystal(ctx, c) {
    ctx.save();
    const cx = c.x + c.w / 2;
    const cy = c.y + c.h / 2 + Math.sin(c.bob) * 4;
    ctx.fillStyle = '#ffd166';
    ctx.shadowColor = '#ffd166';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 8, cy);
    ctx.lineTo(cx, cy + 11);
    ctx.lineTo(cx - 8, cy);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawEnergyOrb(ctx, orb) {
    ctx.save();
    const cx = orb.x + orb.w / 2;
    const cy = orb.y + orb.h / 2 + Math.sin(orb.bob) * 3.5;
    ctx.fillStyle = '#9bc4e2';
    ctx.shadowColor = '#9bc4e2';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  drawLightEmitter(ctx, light) {
    ctx.save();
    ctx.fillStyle = light.enabled ? '#9bc4e2' : '#2e3446';
    ctx.shadowColor = light.enabled ? '#9bc4e2' : 'transparent';
    ctx.shadowBlur = light.enabled ? 14 : 0;
    ctx.beginPath();
    ctx.arc(light.x, light.y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawGroundCastShadow(ctx, player, level) {
    if (!player.grounded) return;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.beginPath();
    ctx.ellipse(player.x + player.w / 2, player.y + player.h, 16, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawWorldHint(ctx, hint, time, inputMode = 'keyboard') {
    const label = inputMode === 'touch' && hint.touchText ? hint.touchText : hint.text;
    ctx.save();
    const alpha = 0.72 + 0.25 * Math.sin(time * 2.5);
    ctx.globalAlpha = alpha;
    ctx.font = '600 12px Inter, sans-serif';
    ctx.textAlign = 'center';
    const width = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(7, 9, 16, 0.84)';
    ctx.strokeStyle = 'rgba(155, 196, 226, 0.42)';
    ctx.beginPath();
    ctx.roundRect(hint.x - width / 2, hint.y - 16, width, 26, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f4f1ec';
    ctx.fillText(label, hint.x, hint.y + 1);
    ctx.restore();
  }
}

export function renderEndingCanvas(canvas, time) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Night sky backdrop
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#040509');
  grad.addColorStop(1, '#1a0910');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Drifting celestial embers
  for (let i = 0; i < 18; i++) {
    const ex = ((i * 53 + time * 12) % w + w) % w;
    const ey = ((h - 28) - ((i * 37 + time * (10 + (i % 4) * 3)) % (h - 28)));
    ctx.fillStyle = i % 2 === 0 ? 'rgba(155, 196, 226, 0.45)' : 'rgba(229, 19, 43, 0.45)';
    ctx.fillRect(ex, ey, 2, 2);
  }

  // Ground stone
  ctx.fillStyle = '#141620';
  ctx.fillRect(0, h - 24, w, 24);
  ctx.fillStyle = '#262b38';
  ctx.fillRect(0, h - 24, w, 4);

  // Glowing harmony aura
  const aura = ctx.createRadialGradient(w / 2, h - 46, 8, w / 2, h - 46, 105);
  aura.addColorStop(0, 'rgba(229, 19, 43, 0.32)');
  aura.addColorStop(0.55, 'rgba(155, 196, 226, 0.14)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);

  const bob = Math.sin(time * 2.4) * 2;
  // Player standing left of center with crimson scarf
  ctx.save();
  ctx.translate(w / 2 - 24, h - 24);
  const scarfWave = Math.sin(time * 5) * 3;
  ctx.fillStyle = '#e5132b';
  ctx.beginPath();
  ctx.moveTo(-4, -29 + bob);
  ctx.quadraticCurveTo(-16, -26 + bob + scarfWave, -22, -18 + bob + scarfWave);
  ctx.quadraticCurveTo(-12, -17 + bob, -4, -23 + bob);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#181a24';
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-7, -32 + bob);
  ctx.lineTo(7, -32 + bob);
  ctx.lineTo(9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(155, 196, 226, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = '#141620';
  ctx.beginPath();
  ctx.arc(0, -37 + bob, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9bc4e2';
  ctx.beginPath();
  ctx.arc(3, -37 + bob, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Shadow standing right of center
  ctx.save();
  ctx.translate(w / 2 + 24, h - 24);
  ctx.fillStyle = 'rgba(5, 6, 10, 0.94)';
  ctx.strokeStyle = '#e5132b';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(-7, -32 - bob);
  ctx.lineTo(7, -32 - bob);
  ctx.lineTo(9, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#9bc4e2';
  ctx.beginPath();
  ctx.arc(-3, -37 - bob, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
