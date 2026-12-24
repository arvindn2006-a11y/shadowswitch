import {
  Platform,
  PressurePlate,
  LightSwitch,
  MechanicalDoor,
  LightSource,
  Hazard,
  Enemy,
  Crystal,
  EnergyOrb,
  Checkpoint,
  ExitPortal,
  PhaseBarrier,
  PushBlock,
  GravityZone
} from './Entities.js';
import { ShadowTarget } from './ShadowEntity.js';
import { getWorldForLevel, LEVELS_PER_WORLD } from './WorldData.js';

const STAGE_PREFIXES = [
  'Silent', 'Shattered', 'Crimson', 'Silver', 'Hollow',
  'Gilded', 'Obsidian', 'Astral', 'Sunken', 'Twin'
];

const STAGE_NOUNS = [
  'Threshold', 'Archway', 'Vault', 'Bridge', 'Sanctum',
  'Spire', 'Conduit', 'Bastion', 'Chamber', 'Apex'
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTrialMeta(levelId) {
  const world = getWorldForLevel(levelId);
  const indexInWorld = ((levelId - 1) % LEVELS_PER_WORLD) + 1;
  const prefix = STAGE_PREFIXES[(world.id + indexInWorld * 3) % STAGE_PREFIXES.length];
  const noun = STAGE_NOUNS[(indexInWorld - 1) % STAGE_NOUNS.length];
  return {
    id: levelId,
    worldId: world.id,
    worldLevel: indexInWorld,
    name: `${prefix} ${noun} ${indexInWorld}`,
    subtitle: `${world.name} • Stage ${indexInWorld}/${LEVELS_PER_WORLD}`,
    difficulty: world.difficulty,
    theme: world.theme,
    chapter: `WORLD ${world.id} — TRIAL ${indexInWorld}`,
    storyTitle: `${world.name}: ${prefix} ${noun}`,
    storyText: world.storyText,
    cardGradient: world.cardGradient
  };
}

export function buildGeneratedLevel(levelId, meta) {
  const world = getWorldForLevel(levelId);
  const indexInWorld = ((levelId - 1) % LEVELS_PER_WORLD) + 1;
  const rng = mulberry32(levelId * 7919 + world.id * 104729);

  const height = 740 + (world.id >= 6 ? 60 : 0);
  const baseFloorY = height - 170;
  const stageCount = 4 + Math.min(2, Math.floor((world.id + indexInWorld) / 6)); // 4..6 stages

  const platforms = [];
  const doors = [];
  const plates = [];
  const switches = [];
  const lights = [];
  const shadows = [];
  const hazards = [];
  const enemies = [];
  const crystals = [];
  const energyOrbs = [];
  const checkpoints = [];
  const barriers = [];
  const blocks = [];
  const gravityZones = [];
  const hints = [];

  const switchRange = 500 + Math.min(60, world.id * 4);
  const maxEnergy = world.id === 13 ? 75 : 95 + Math.min(25, world.id * 2);
  const switchCost = world.id === 13 ? 25 : 20;

  let curX = 0;
  let curY = baseFloorY;
  const startW = 330 + Math.floor(rng() * 50);
  const startPlat = new Platform({ x: curX, y: curY, w: startW, h: height - curY });
  platforms.push(startPlat);

  const spawn = { x: 64, y: curY - 46 };
  lights.push(
    new LightSource({
      id: `l_${levelId}_start`,
      x: 190,
      y: curY - 170,
      radius: 280,
      type: 'ambient'
    })
  );

  // Choose world-appropriate mechanics
  const useLightCast = world.id === 3 || world.id === 10 || world.id >= 14;
  const useMirror = world.id === 5 || world.id === 10;
  const useBarriers = world.id === 6 || world.id === 14 || world.id === 15;
  const useMonolith = world.id === 7 || world.id === 14;
  const useLasers = world.id === 8 || world.id === 14 || world.id === 15;
  const useCrumbling = world.id === 5 || world.id === 9 || world.id >= 12;
  const useMoving = world.id >= 4;
  const useTimedDoors = world.id === 4 || world.id === 12 || world.id >= 14;
  const useSentinels = world.id >= 3 && (world.id === 11 || indexInWorld % 2 === 0);

  let prevPlat = startPlat;
  let exitTriggers = [];
  let hasPrimaryShadow = false;
  let stagePlatforms = [startPlat];

  for (let s = 1; s <= stageCount; s++) {
    const isFinalStage = s === stageCount;
    const isSwitchChasm = s === 1 || (s % 2 === 1 && world.id >= 2) || (world.id === 10 && s === 2);

    // Optional stepping stone (moving / crumbling / disappearing)
    const addSteppingStone = !isSwitchChasm && (useMoving || useCrumbling || world.id >= 3);
    const stepW = 105;

    let gap = isSwitchChasm ? 225 + Math.floor(rng() * 55) : 90 + Math.floor(rng() * 35);
    if (addSteppingStone) {
      const stepX = prevPlat.x + prevPlat.w + 70;
      const stepY = Math.max(240, Math.min(height - 150, prevPlat.y - 25 + Math.floor((rng() - 0.5) * 40)));
      if (useCrumbling && s % 2 === 0) {
        platforms.push(
          new Platform({
            type: 'crumbling',
            x: stepX,
            y: stepY,
            w: stepW,
            h: 22,
            crumbleDelay: Math.max(0.55, 0.85 - world.id * 0.015)
          })
        );
      } else if (useMoving) {
        const endY = Math.max(220, stepY - 55 - Math.floor(rng() * 35));
        platforms.push(
          new Platform({
            type: 'moving',
            x: stepX,
            y: stepY,
            endX: stepX + 55,
            endY,
            w: stepW,
            h: 22,
            speed: 1.15 + Math.min(0.65, world.id * 0.04)
          })
        );
      } else {
        platforms.push(
          new Platform({
            type: 'disappearing',
            x: stepX,
            y: stepY,
            w: stepW,
            h: 22,
            cycleOn: 2.8,
            cycleOff: 1.5
          })
        );
      }
      crystals.push(new Crystal({ x: stepX + stepW / 2 - 10, y: stepY - 48 }));
      gap = 70 + stepW + 75;
    }

    const nextX = prevPlat.x + prevPlat.w + gap;
    const deltaY = Math.floor((rng() - 0.55) * 75);
    const nextY = Math.max(230, Math.min(height - 140, prevPlat.y + deltaY));
    const nextW = isFinalStage ? 330 : 280 + Math.floor(rng() * 70);
    const nextPlat = new Platform({ x: nextX, y: nextY, w: nextW, h: height - nextY });
    platforms.push(nextPlat);
    stagePlatforms.push(nextPlat);

    // Guarantee EnergyOrb on previous platform before any switch chasm
    if (isSwitchChasm) {
      energyOrbs.push(
        new EnergyOrb({
          x: prevPlat.x + prevPlat.w - 46,
          y: prevPlat.y - 42,
          amount: 45
        })
      );

      // Place a valid shadow target on nextPlat
      const sx = nextPlat.x + 56;
      const sy = nextPlat.y - 44;
      const primary = !hasPrimaryShadow;
      hasPrimaryShadow = true;

      if (useLightCast && s === 1) {
        const lightId = `l_cast_${levelId}_${s}`;
        lights.push(
          new LightSource({
            id: lightId,
            x: nextPlat.x + 68,
            y: Math.max(70, nextPlat.y - 250),
            radius: 360,
            type: rng() > 0.5 ? 'sweeping' : 'spotlight',
            moveRangeX: 55,
            speed: 1.1,
            angle: Math.PI * 0.5,
            spread: 0.38,
            shadowLandingPoints: [{ x: sx + 14, y: nextPlat.y }]
          })
        );
        shadows.push(
          new ShadowTarget(sx, sy, {
            id: `s_${levelId}_${s}`,
            isPrimary: primary,
            mode: 'lightCast',
            lightSourceId: lightId
          })
        );
      } else if (useMirror && s === 1) {
        shadows.push(
          new ShadowTarget(sx, sy, {
            id: `s_${levelId}_${s}`,
            isPrimary: primary,
            mode: 'mirror'
          })
        );
      } else {
        shadows.push(
          new ShadowTarget(sx, sy, {
            id: `s_${levelId}_${s}`,
            isPrimary: primary,
            mode: 'anchor'
          })
        );
      }
    }

    // Place stage-specific puzzle mechanisms on safe flat areas
    if (s === 1 && useMonolith && prevPlat.w >= 300) {
      const plateId = `p_mono_${levelId}`;
      const doorId = `d_mono_${levelId}`;
      blocks.push(new PushBlock({ x: prevPlat.x + 135, y: prevPlat.y - 34, w: 34, h: 34 }));
      plates.push(new PressurePlate({ id: plateId, x: prevPlat.x + 215, y: prevPlat.y - 10, w: 48 }));
      doors.push(
        new MechanicalDoor({
          id: doorId,
          x: nextPlat.x + 18,
          y: nextPlat.y - 96,
          w: 26,
          h: 96,
          triggerIds: [plateId],
          requireAll: true
        })
      );
    } else if (s === 2 && useBarriers && nextPlat.w >= 260) {
      barriers.push(
        new PhaseBarrier({
          x: nextPlat.x + 115,
          y: nextPlat.y - 96,
          w: 18,
          h: 96,
          kind: 'shadow'
        })
      );
      shadows.push(
        new ShadowTarget(nextPlat.x + 165, nextPlat.y - 44, {
          id: `s_bar_${levelId}`,
          isPrimary: !hasPrimaryShadow,
          mode: 'anchor'
        })
      );
      hasPrimaryShadow = true;
    } else if (s === 2 && useLasers && nextPlat.w >= 260) {
      const laserSwId = `sw_las_${levelId}`;
      switches.push(new LightSwitch({ id: laserSwId, x: prevPlat.x + prevPlat.w - 88, y: prevPlat.y - 34 }));
      hazards.push(
        new Hazard({
          type: 'laser',
          x: nextPlat.x + 135,
          y: nextPlat.y - 96,
          w: 14,
          h: 96,
          cycleOn: 1.5,
          cycleOff: 1.7,
          toggleById: laserSwId
        })
      );
    } else if (!isFinalStage && s === 2) {
      // Timed or switch-gated door on nextPlat, triggered by switch on prevPlat
      const swId = `sw_${levelId}_${s}`;
      switches.push(new LightSwitch({ id: swId, x: prevPlat.x + prevPlat.w - 92, y: prevPlat.y - 34 }));
      doors.push(
        new MechanicalDoor({
          id: `d_${levelId}_${s}`,
          x: nextPlat.x + 22,
          y: nextPlat.y - 96,
          w: 26,
          h: 96,
          triggerIds: [swId],
          timedDuration: useTimedDoors ? 8.5 : 0
        })
      );
    }

    if (s === 2 && world.id >= 13 && nextPlat.w >= 260) {
      gravityZones.push(
        new GravityZone({
          x: nextPlat.x + 120,
          y: nextPlat.y - 160,
          w: 110,
          h: 160,
          gravityScale: -0.45
        })
      );
    }

    // Add checkpoint midway through longer levels
    if (s === 2 && !useBarriers) {
      checkpoints.push(new Checkpoint({ x: nextPlat.x + 32, y: nextPlat.y - 42 }));
    } else if (s === 3) {
      checkpoints.push(new Checkpoint({ x: nextPlat.x + 28, y: nextPlat.y - 42 }));
    }

    // Add crystal & safe hazard/sentinel on wide platforms (never overlapping shadow at x+56)
    if (!isFinalStage && nextPlat.w >= 290) {
      crystals.push(new Crystal({ x: nextPlat.x + nextPlat.w - 52, y: nextPlat.y - 44 }));
      if (useSentinels) {
        const archetypes = ['patrol', 'flyer', 'hunter', 'guardian', 'teleporter'];
        const archetype = archetypes[(world.id + indexInWorld + s) % archetypes.length];
        enemies.push(
          new Enemy({
            x: nextPlat.x + 145,
            y: archetype === 'flyer' ? nextPlat.y - 72 : nextPlat.y - 38,
            minX: nextPlat.x + 115,
            maxX: nextPlat.x + nextPlat.w - 25,
            speed: 80 + Math.min(45, world.id * 3),
            archetype
          })
        );
      } else if (world.id >= 2 && s !== 2) {
        hazards.push(
          new Hazard({
            type: 'spikes',
            x: nextPlat.x + 150,
            y: nextPlat.y - 18,
            w: 44,
            h: 18
          })
        );
      }
    }

    // Final stage exit switch placed on prevPlat so player must activate before reaching exit
    if (isFinalStage) {
      const finalSwId = `sw_exit_${levelId}`;
      switches.push(new LightSwitch({ id: finalSwId, x: prevPlat.x + prevPlat.w - 92, y: prevPlat.y - 34 }));
      exitTriggers.push(finalSwId);
      crystals.push(new Crystal({ x: nextPlat.x + 110, y: nextPlat.y - 46 }));
      lights.push(
        new LightSource({
          id: `l_${levelId}_exit`,
          x: nextPlat.x + nextPlat.w - 85,
          y: nextPlat.y - 130,
          radius: 260,
          type: 'ambient'
        })
      );
    }

    prevPlat = nextPlat;
  }

  // Ensure at least one shadow exists
  if (shadows.length === 0) {
    shadows.push(
      new ShadowTarget(stagePlatforms[1].x + 56, stagePlatforms[1].y - 44, {
        id: `s_${levelId}_fallback`,
        isPrimary: true,
        mode: 'anchor'
      })
    );
  }

  const finalPlat = stagePlatforms[stagePlatforms.length - 1];
  const exit = new ExitPortal({
    x: finalPlat.x + finalPlat.w - 92,
    y: finalPlat.y - 68,
    requiredTriggers: exitTriggers
  });

  if (indexInWorld === 1) {
    hints.push({
      x: 200,
      y: baseFloorY - 90,
      text: `${world.name}: ${world.subtitle}`,
      touchText: `${world.name}: ${world.subtitle}`
    });
  }

  return {
    ...meta,
    width: finalPlat.x + finalPlat.w + 40,
    height,
    ambientDarkness: world.ambientDarkness,
    maxEnergy,
    switchCost,
    switchRange,
    switchCooldown: Math.max(0.5, 0.68 - world.id * 0.01),
    objective: `Unlock the Exit Portal and complete ${meta.name}`,
    spawn,
    platforms,
    doors,
    plates,
    switches,
    lights,
    shadows,
    hazards,
    enemies,
    crystals,
    energyOrbs,
    checkpoints,
    barriers,
    blocks,
    gravityZones,
    exit,
    hints
  };
}
