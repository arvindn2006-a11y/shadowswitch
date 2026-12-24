export function aabbOverlap(a, b) {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function getSolidRects(level, role = 'player') {
  const solids = [];
  for (const p of level.platforms) {
    if ((p.type === 'disappearing' || p.type === 'crumbling') && !p.active) continue;
    solids.push(p);
  }
  if (level.barriers) {
    for (const b of level.barriers) {
      if ((role === 'player' && b.kind === 'shadow') || (role === 'shadow' && b.kind === 'light')) {
        solids.push(b);
      }
    }
  }
  if (level.blocks && role !== 'block') {
    for (const blk of level.blocks) {
      solids.push(blk);
    }
  }
  for (const d of level.doors) {
    const rect = d.getCollisionRect
      ? d.getCollisionRect()
      : !d.open
      ? { x: d.x, y: d.y, w: d.w, h: d.h, isDoor: true }
      : null;
    if (rect) {
      solids.push(rect);
    }
  }
  return solids;
}

export function resolveDoorOverlap(entity, level) {
  if (!level.doors || level.doors.length === 0) return false;
  let adjusted = false;

  for (let i = 0; i < level.doors.length; i++) {
    const d = level.doors[i];
    const dr = d.getCollisionRect
      ? d.getCollisionRect()
      : !d.open
      ? { x: d.x, y: d.y, w: d.w, h: d.h, isDoor: true }
      : null;
    if (!dr || !aabbOverlap(entity, dr)) continue;

    const leftX = dr.x - entity.w;
    const rightX = dr.x + dr.w;

    const isFreeAt = (testX, testY) => {
      if (testX < 0 || testX + entity.w > level.width) return false;
      const box = { x: testX + 1, y: testY + 1, w: entity.w - 2, h: entity.h - 2 };
      for (let j = 0; j < level.platforms.length; j++) {
        const p = level.platforms[j];
        if (p.type === 'disappearing' && !p.active) continue;
        if (aabbOverlap(box, p)) return false;
      }
      for (let j = 0; j < level.doors.length; j++) {
        if (j === i) continue;
        const od = level.doors[j];
        const odr = od.getCollisionRect ? od.getCollisionRect() : null;
        if (odr && aabbOverlap(box, odr)) return false;
      }
      return true;
    };

    const leftFree = isFreeAt(leftX, entity.y);
    const rightFree = isFreeAt(rightX, entity.y);
    const distLeft = Math.abs(entity.x - leftX);
    const distRight = Math.abs(entity.x - rightX);

    if (leftFree && rightFree) {
      const targetX = distLeft <= distRight ? leftX : rightX;
      if (targetX < entity.x && entity.vx > 0) entity.vx = 0;
      if (targetX > entity.x && entity.vx < 0) entity.vx = 0;
      entity.x = targetX;
      adjusted = true;
    } else if (leftFree) {
      if (entity.vx > 0) entity.vx = 0;
      entity.x = leftX;
      adjusted = true;
    } else if (rightFree) {
      if (entity.vx < 0) entity.vx = 0;
      entity.x = rightX;
      adjusted = true;
    } else {
      // Wedged between door and wall: recover upward onto safe clearance
      const upY = dr.y - entity.h;
      if (upY >= 0 && isFreeAt(entity.x, upY)) {
        entity.y = upY;
        entity.vy = 0;
        entity.grounded = true;
        adjusted = true;
      }
    }
  }

  return adjusted;
}

export function resolveEntityPhysics(entity, level, dt, options = {}) {
  const gravity = options.gravity ?? 1550;
  const maxFall = options.maxFall ?? 820;

  entity.vy = Math.min(maxFall, entity.vy + gravity * dt);

  // Horizontal move + collision
  const role = options.role ?? 'player';
  const moveX = entity.vx * dt + (options.carryDx ?? 0);
  entity.x += moveX;
  const solids = getSolidRects(level, role);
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
      // Ledge corner-correction: nudge around tiny <= 6px overhead corner clips during jumps
      const cornerTol = 6;
      const overlapLeft = entity.x + entity.w - sweptHit.x;
      const overlapRight = sweptHit.x + sweptHit.w - entity.x;
      let nudged = false;
      const testBox = { x: entity.x, y: prevY + dy, w: entity.w, h: entity.h };

      if (overlapLeft > 0 && overlapLeft <= cornerTol && sweptHit.x - entity.w >= 0) {
        testBox.x = sweptHit.x - entity.w - 0.5;
        if (!solids.some((s) => aabbOverlap(testBox, s))) {
          entity.x = testBox.x;
          sweptHit = null;
          nudged = true;
        }
      } else if (overlapRight > 0 && overlapRight <= cornerTol && sweptHit.x + sweptHit.w + entity.w <= level.width) {
        testBox.x = sweptHit.x + sweptHit.w + 0.5;
        if (!solids.some((s) => aabbOverlap(testBox, s))) {
          entity.x = testBox.x;
          sweptHit = null;
          nudged = true;
        }
      }

      if (!nudged && sweptHit) {
        entity.y = sweptHit.y + sweptHit.h;
        entity.vy = 0;
      }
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

  resolveDoorOverlap(entity, level);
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
    const hb = haz.getHitbox ? haz.getHitbox() : haz;
    if (hb && aabbOverlap(box, hb)) {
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
