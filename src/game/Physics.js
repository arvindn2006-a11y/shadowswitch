export function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function getSolidRects(level) {
  const solids = [];
  for (const p of level.platforms) {
    if (p.type === 'disappearing' && !p.active) continue;
    solids.push(p);
  }
  for (const d of level.doors) {
    if (!d.open) {
      solids.push({ x: d.x, y: d.y, w: d.w, h: d.h, isDoor: true });
    }
  }
  return solids;
}

export function resolveEntityPhysics(entity, level, dt, options = {}) {
  const gravity = options.gravity ?? 1550;
  const maxFall = options.maxFall ?? 820;

  entity.vy = Math.min(maxFall, entity.vy + gravity * dt);

  // Horizontal move + collision
  const moveX = entity.vx * dt + (options.carryDx ?? 0);
  entity.x += moveX;
  const solids = getSolidRects(level);
  for (const s of solids) {
    if (aabbOverlap(entity, s)) {
      if (moveX > 0) {
        entity.x = s.x - entity.w;
        entity.vx = 0;
        entity.onWall = 1;
      } else if (moveX < 0) {
        entity.x = s.x + s.w;
        entity.vx = 0;
        entity.onWall = -1;
      }
    }
  }

  // Clamp within world horizontal bounds
  if (entity.x < 0) {
    entity.x = 0;
    entity.vx = 0;
  } else if (entity.x + entity.w > level.width) {
    entity.x = level.width - entity.w;
    entity.vx = 0;
  }

  // Vertical move + swept collision (prevents tunneling through thin platforms at high vy / low FPS)
  const wasGrounded = entity.grounded;
  entity.grounded = false;
  entity.standingPlatform = null;

  const prevY = entity.y;
  const dy = entity.vy * dt;
  let sweptHit = null;
  let bestT = 1;

  if (dy > 0) {
    const prevBottom = prevY + entity.h;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (entity.x >= s.x + s.w || entity.x + entity.w <= s.x) continue;
      if (prevBottom <= s.y + 0.001 && prevBottom + dy > s.y) {
        const t = Math.max(0, (s.y - prevBottom) / dy);
        if (t < bestT) {
          bestT = t;
          sweptHit = s;
        }
      }
    }
    if (sweptHit) {
      entity.y = sweptHit.y - entity.h;
      entity.vy = 0;
      entity.grounded = true;
      entity.standingPlatform = sweptHit;
    }
  } else if (dy < 0) {
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (entity.x >= s.x + s.w || entity.x + entity.w <= s.x) continue;
      const solidBottom = s.y + s.h;
      if (prevY >= solidBottom - 0.001 && prevY + dy < solidBottom) {
        const t = Math.max(0, (solidBottom - prevY) / dy);
        if (t < bestT) {
          bestT = t;
          sweptHit = s;
        }
      }
    }
    if (sweptHit) {
      entity.y = sweptHit.y + sweptHit.h;
      entity.vy = 0;
    }
  }

  if (!sweptHit) {
    entity.y = prevY + dy;
    for (let i = 0; i < solids.length; i++) {
      const s = solids[i];
      if (aabbOverlap(entity, s)) {
        if (entity.vy > 0) {
          entity.y = s.y - entity.h;
          entity.vy = 0;
          entity.grounded = true;
          entity.standingPlatform = s;
        } else if (entity.vy < 0) {
          entity.y = s.y + s.h;
          entity.vy = 0;
        }
      }
    }
  }

  entity.justLanded = !wasGrounded && entity.grounded;
}

export function isPositionSafeForEntity(x, y, w, h, level) {
  if (x < 4 || x + w > level.width - 4 || y < 4 || y + h > level.height - 8) {
    return { safe: false, reason: 'Out of bounds' };
  }

  const box = { x: x + 2, y: y + 2, w: w - 4, h: h - 4 };

  for (const s of getSolidRects(level)) {
    if (aabbOverlap(box, s)) {
      return { safe: false, reason: s.isDoor ? 'Blocked by locked door' : 'Blocked by solid wall' };
    }
  }

  for (const haz of level.hazards) {
    if (aabbOverlap(box, haz.getHitbox ? haz.getHitbox() : haz)) {
      return { safe: false, reason: 'Blocked by deadly hazard' };
    }
  }

  for (const enemy of level.enemies) {
    if (aabbOverlap(box, enemy)) {
      return { safe: false, reason: 'Blocked by sentinel' };
    }
  }

  // Check if there is solid ground below within reasonable fall distance (avoid instant void switch)
  let hasFloorBelow = false;
  const probe = { x: x + 4, y: y + h, w: w - 8, h: 220 };
  for (const s of getSolidRects(level)) {
    if (aabbOverlap(probe, s)) {
      hasFloorBelow = true;
      break;
    }
  }
  if (!hasFloorBelow) {
    return { safe: false, reason: 'No safe landing below' };
  }

  return { safe: true, reason: '' };
}
