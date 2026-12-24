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
  PushBlock
} from './Entities.js';
import { ShadowTarget } from './ShadowEntity.js';
import { WORLDS, LEVELS_PER_WORLD } from './WorldData.js';
import { buildTrialMeta, buildGeneratedLevel } from './LevelGenerator.js';

const HANDCRAFTED_META = [
  {
    id: 1,
    name: 'The First Shadow',
    subtitle: 'Ancient Moonlit Ruins',
    difficulty: 'Easy-Medium',
    theme: 'ruins',
    chapter: 'CHAPTER I',
    storyTitle: 'Discover the Shadow',
    storyText:
      'You awaken inside an ancient moonlit laboratory where light and shadow obey forgotten laws. Your own shadow stirs across an impassable chasm—learn to exchange places with it and escape the outer ruins.',
    cardGradient: 'linear-gradient(135deg, #080a10 0%, #1d2c3f 100%)'
  },
  {
    id: 2,
    name: 'The Dual Switch Temple',
    subtitle: 'Ancient Mechanical Temple',
    difficulty: 'Medium',
    theme: 'temple',
    chapter: 'CHAPTER II',
    storyTitle: 'Control the Shadows',
    storyText:
      'Deeper within the mechanical temple, ancient stone gates respond only to dual weights—one for flesh, one for shadow. Conserve your shadow energy and orchestrate every switch with precision.',
    cardGradient: 'linear-gradient(135deg, #0c070a 0%, #3f141d 100%)'
  },
  {
    id: 3,
    name: 'The Forgotten Shadow Temple',
    subtitle: 'Dark Underground Shadow Kingdom',
    difficulty: 'Medium-Hard',
    theme: 'underground',
    chapter: 'CHAPTER III',
    storyTitle: 'The Forgotten Shadow Temple',
    storyText:
      'Beneath the earth, sweeping spotlights bend shadow paths in real time while sentinels patrol the dark. Redirect the ancient beams to reveal hidden ledges.',
    cardGradient: 'linear-gradient(135deg, #06090f 0%, #192634 100%)'
  },
  {
    id: 4,
    name: 'The Final Shadow Trial',
    subtitle: 'Ancient Celestial Shadow Fortress',
    difficulty: 'Hard',
    theme: 'fortress',
    chapter: 'CHAPTER IV',
    storyTitle: 'The Final Shadow Trial',
    storyText:
      'At the summit of the Celestial Fortress awaits the final trial. Awaken the ancient light mechanisms, cross the central abyss, and unite light and shadow to claim your freedom.',
    cardGradient: 'linear-gradient(135deg, #0a0508 0%, #52101d 100%)'
  },
  {
    id: 5,
    name: 'The Mirror Sanctum',
    subtitle: 'Symmetry Chamber of Echoes',
    difficulty: 'Hard',
    theme: 'temple',
    chapter: 'CHAPTER V',
    storyTitle: 'The Mirror Sanctum',
    storyText:
      'Deep beneath the temple lies the Mirror Sanctum, where shadows move in reverse symmetry and ancient monoliths must hold crumbling stone gates.',
    cardGradient: 'linear-gradient(135deg, #0c070d 0%, #2a1836 100%)'
  },
  {
    id: 6,
    name: 'The Eclipse Spire',
    subtitle: 'Ascent of the Crimson Moon',
    difficulty: 'Master',
    theme: 'fortress',
    chapter: 'CHAPTER VI',
    storyTitle: 'The Eclipse Spire',
    storyText:
      'At the highest spire of the Eclipse, phase barriers sever flesh from shadow. Ascend the moving monoliths and unite both halves to master the spire.',
    cardGradient: 'linear-gradient(135deg, #060409 0%, #681022 100%)'
  }
];

export const TOTAL_LEVELS = WORLDS.length * LEVELS_PER_WORLD;

export const LEVEL_META = [
  ...HANDCRAFTED_META.map((m) => ({ ...m, worldId: 1, worldLevel: m.id })),
  ...Array.from({ length: TOTAL_LEVELS - HANDCRAFTED_META.length }, (_, idx) =>
    buildTrialMeta(HANDCRAFTED_META.length + 1 + idx)
  )
];

export function getLevelCount() {
  return LEVEL_META.length;
}

export function getLevelMeta(levelId) {
  return LEVEL_META.find((m) => m.id === levelId) || LEVEL_META[0];
}

export function isFinalLevel(levelId) {
  return levelId >= LEVEL_META.length;
}

export function createLevel(levelId) {
  const meta = getLevelMeta(levelId);

  if (levelId === 1) {
    return {
      ...meta,
      width: 1620,
      height: 620,
      ambientDarkness: 0.48,
      maxEnergy: 100,
      switchCost: 20,
      switchRange: 470,
      switchCooldown: 0.65,
      objective: 'Cross the chasm using Shadow Switch and reach the Exit Portal',
      spawn: { x: 70, y: 450 },
      platforms: [
        new Platform({ x: 0, y: 500, w: 410, h: 120 }),
        new Platform({ x: 500, y: 460, w: 220, h: 160 }),
        // 300px wide chasm between 720 and 1020
        new Platform({ x: 1020, y: 450, w: 260, h: 170 }),
        new Platform({ x: 1330, y: 370, w: 290, h: 250 })
      ],
      doors: [],
      plates: [],
      switches: [],
      lights: [
        new LightSource({ id: 'l1', x: 220, y: 320, radius: 260, type: 'ambient' }),
        new LightSource({
          id: 'l2',
          x: 1040,
          y: 220,
          radius: 300,
          type: 'spotlight',
          angle: Math.PI * 0.45,
          spread: 0.42
        }),
        new LightSource({ id: 'l3', x: 1480, y: 260, radius: 260, type: 'ambient' })
      ],
      shadows: [
        new ShadowTarget(1090, 406, { id: 's1', isPrimary: true, mode: 'anchor' }),
        new ShadowTarget(1390, 326, { id: 's2', isPrimary: false, mode: 'anchor' })
      ],
      hazards: [
        new Hazard({ type: 'spikes', x: 585, y: 442, w: 54, h: 18 }),
        new Hazard({ type: 'spikes', x: 1185, y: 432, w: 54, h: 18 })
      ],
      enemies: [],
      crystals: [
        new Crystal({ x: 260, y: 455 }),
        new Crystal({ x: 600, y: 390 }),
        new Crystal({ x: 1130, y: 405 }),
        new Crystal({ x: 1410, y: 325 })
      ],
      energyOrbs: [
        new EnergyOrb({ x: 1045, y: 410, amount: 40 })
      ],
      checkpoints: [
        new Checkpoint({ x: 1035, y: 408 })
      ],
      exit: new ExitPortal({ x: 1525, y: 302 }),
      hints: [
        {
          x: 180,
          y: 420,
          text: 'A / D to Move  •  Space / W to Jump',
          touchText: 'Use ◀ ▶ to Move  •  ▲ to Jump'
        },
        {
          x: 760,
          y: 380,
          text: 'Chasm too wide! Press E or Click your Shadow to SWITCH',
          touchText: 'Chasm too wide! Tap your Shadow or SWITCH'
        },
        {
          x: 1360,
          y: 295,
          text: 'Switch again to reach the high ledge & Portal',
          touchText: 'Tap Shadow or SWITCH again to reach the Portal'
        }
      ]
    };
  }

  if (levelId === 2) {
    return {
      ...meta,
      width: 1820,
      height: 660,
      ambientDarkness: 0.54,
      maxEnergy: 80,
      switchCost: 20,
      switchRange: 470,
      switchCooldown: 0.7,
      objective: 'Use both Pressure Plates to open the Mechanical Gate',
      spawn: { x: 60, y: 460 },
      platforms: [
        new Platform({ x: 0, y: 520, w: 460, h: 140 }),
        new Platform({ x: 520, y: 460, w: 280, h: 200 }),
        new Platform({ x: 820, y: 500, w: 130, h: 160 }),
        new Platform({
          type: 'moving',
          x: 990,
          y: 480,
          endX: 1150,
          endY: 410,
          w: 110,
          h: 22,
          speed: 1.35
        }),
        new Platform({ x: 1290, y: 380, w: 240, h: 280 }),
        new Platform({ x: 1560, y: 440, w: 260, h: 220 }),
        // Upper switch alcove
        new Platform({ x: 1250, y: 250, w: 170, h: 24 })
      ],
      doors: [
        new MechanicalDoor({
          id: 'd1',
          x: 845,
          y: 404,
          w: 26,
          h: 96,
          triggerIds: ['p1', 'p2'],
          requireAll: true
        }),
        new MechanicalDoor({
          id: 'd2',
          x: 1575,
          y: 344,
          w: 26,
          h: 96,
          triggerIds: ['sw1'],
          requireAll: true
        })
      ],
      plates: [
        new PressurePlate({ id: 'p1', x: 375, y: 510, w: 50 }),
        new PressurePlate({ id: 'p2', x: 650, y: 450, w: 50 })
      ],
      switches: [
        new LightSwitch({ id: 'sw1', x: 1320, y: 216, targetIds: ['d2'] })
      ],
      lights: [
        new LightSource({ id: 'l1', x: 240, y: 340, radius: 260, type: 'ambient' }),
        new LightSource({
          id: 'l_rot',
          x: 1360,
          y: 120,
          radius: 310,
          type: 'rotating',
          angle: Math.PI * 0.5,
          spread: 0.38,
          speed: 1.1,
          sweepRange: 0.45,
          shadowLandingPoints: [
            { x: 1335, y: 250 },
            { x: 1410, y: 380 }
          ]
        })
      ],
      shadows: [
        new ShadowTarget(660, 406, { id: 's_main', isPrimary: true, mode: 'anchor' }),
        new ShadowTarget(1330, 206, {
          id: 's_light',
          isPrimary: false,
          mode: 'lightCast',
          lightSourceId: 'l_rot'
        })
      ],
      hazards: [
        new Hazard({ type: 'spikes', x: 540, y: 442, w: 56, h: 18 }),
        new Hazard({ type: 'spikes', x: 1430, y: 362, w: 56, h: 18 })
      ],
      enemies: [],
      crystals: [
        new Crystal({ x: 200, y: 475 }),
        new Crystal({ x: 740, y: 415 }),
        new Crystal({ x: 1060, y: 380 }),
        new Crystal({ x: 1380, y: 205 })
      ],
      energyOrbs: [
        new EnergyOrb({ x: 420, y: 475, amount: 40 }),
        new EnergyOrb({ x: 1310, y: 335, amount: 40 })
      ],
      checkpoints: [
        new Checkpoint({ x: 895, y: 458 })
      ],
      exit: new ExitPortal({ x: 1710, y: 372, requiredTriggers: ['sw1'] }),
      hints: [
        { x: 400, y: 445, text: 'Stand on Plate 1 while your Shadow holds Plate 2!' },
        { x: 1350, y: 175, text: 'Time your switch with the rotating light to hit the Crystal Switch' }
      ]
    };
  }

  if (levelId === 3) {
    return {
      ...meta,
      width: 1960,
      height: 700,
      ambientDarkness: 0.62,
      maxEnergy: 85,
      switchCost: 20,
      switchRange: 480,
      switchCooldown: 0.65,
      objective: 'Redirect the Underground Spotlight to reach the Exit',
      spawn: { x: 60, y: 500 },
      platforms: [
        new Platform({ x: 0, y: 560, w: 300, h: 140 }),
        new Platform({
          type: 'disappearing',
          x: 350,
          y: 520,
          w: 110,
          h: 22,
          cycleOn: 2.8,
          cycleOff: 1.6,
          offset: 0
        }),
        new Platform({ x: 510, y: 490, w: 320, h: 210 }),
        new Platform({ x: 880, y: 510, w: 280, h: 190 }),
        new Platform({
          type: 'moving',
          x: 1200,
          y: 490,
          endX: 1380,
          endY: 490,
          w: 110,
          h: 22,
          speed: 1.4
        }),
        // Hidden upper platform revealed by light redirection
        new Platform({ x: 1310, y: 290, w: 220, h: 26 }),
        new Platform({ x: 1550, y: 420, w: 410, h: 280 })
      ],
      doors: [
        new MechanicalDoor({
          id: 'd_timed',
          x: 1005,
          y: 414,
          w: 24,
          h: 96,
          triggerIds: ['p_timed'],
          timedDuration: 5.5
        }),
        new MechanicalDoor({
          id: 'd_exit',
          x: 1700,
          y: 324,
          w: 26,
          h: 96,
          triggerIds: ['sw_exit']
        })
      ],
      plates: [
        new PressurePlate({ id: 'p_timed', x: 750, y: 480, w: 48 })
      ],
      switches: [
        new LightSwitch({ id: 'sw_redirect', x: 1090, y: 476, targetIds: ['spot_redirect'] }),
        new LightSwitch({ id: 'sw_exit', x: 1475, y: 256, targetIds: ['d_exit'] })
      ],
      lights: [
        new LightSource({
          id: 'spot_sweep',
          x: 650,
          y: 190,
          radius: 360,
          type: 'sweeping',
          moveRangeX: 110,
          speed: 1.15,
          angle: Math.PI * 0.5,
          spread: 0.36
        }),
        new LightSource({
          id: 'spot_redirect',
          x: 1210,
          y: 130,
          radius: 360,
          type: 'spotlight',
          angle: Math.PI * 0.62,
          altAngle: Math.PI * 0.28,
          toggleById: 'sw_redirect',
          spread: 0.36,
          shadowLandingPoints: [
            { x: 1090, y: 510 },
            { x: 1390, y: 290 }
          ]
        })
      ],
      shadows: [
        new ShadowTarget(560, 446, { id: 's_main', isPrimary: true, mode: 'anchor' }),
        new ShadowTarget(1090, 466, {
          id: 's_redirect',
          isPrimary: false,
          mode: 'lightCast',
          lightSourceId: 'spot_redirect'
        })
      ],
      hazards: [
        new Hazard({ type: 'spikes', x: 520, y: 472, w: 42, h: 18 }),
        new Hazard({ type: 'blade', x: 1280, y: 425, moveX: 0, moveY: 55, speed: 2.2, radius: 19 }),
        new Hazard({ type: 'spikes', x: 1600, y: 402, w: 56, h: 18 })
      ],
      enemies: [
        new Enemy({ x: 640, y: 452, minX: 590, maxX: 740, speed: 85 }),
        new Enemy({ x: 1680, y: 382, minX: 1735, maxX: 1880, speed: 95 })
      ],
      crystals: [
        new Crystal({ x: 395, y: 465 }),
        new Crystal({ x: 675, y: 435 }),
        new Crystal({ x: 1370, y: 245 }),
        new Crystal({ x: 1620, y: 345 })
      ],
      energyOrbs: [
        new EnergyOrb({ x: 910, y: 465, amount: 45 }),
        new EnergyOrb({ x: 1330, y: 250, amount: 45 })
      ],
      checkpoints: [
        new Checkpoint({ x: 900, y: 468 })
      ],
      exit: new ExitPortal({ x: 1875, y: 352, requiredTriggers: ['sw_exit'] }),
      hints: [
        { x: 1085, y: 435, text: 'Activate the Light Switch to redirect the beam onto the upper ledge!' }
      ]
    };
  }

  if (levelId === 4) {
    // LEVEL 4 — THE FINAL SHADOW TRIAL
    return {
      ...meta,
      width: 2220,
      height: 740,
    ambientDarkness: 0.58,
    maxEnergy: 90,
    switchCost: 20,
    switchRange: 490,
    switchCooldown: 0.6,
    objective: 'Complete all 6 stages and escape the Celestial Fortress',
    spawn: { x: 65, y: 520 },
    platforms: [
      // Stage 1: Light mechanism platform
      new Platform({ x: 0, y: 580, w: 420, h: 160 }),
      // Stage 2: Guardian ledge
      new Platform({ x: 500, y: 500, w: 260, h: 240 }),
      // Stage 3: Disappearing bridge + traps
      new Platform({
        type: 'disappearing',
        x: 820,
        y: 470,
        w: 105,
        h: 22,
        cycleOn: 2.6,
        cycleOff: 1.5,
        offset: 0
      }),
      new Platform({ x: 970, y: 450, w: 200, h: 290 }),
      // Stage 4: Central Abyss (1170..1490 = 320px wide!)
      new Platform({ x: 1490, y: 430, w: 280, h: 310 }),
      // Stage 5: Final dual lock & moving ascent
      new Platform({
        type: 'moving',
        x: 1810,
        y: 420,
        endX: 1810,
        endY: 310,
        w: 110,
        h: 22,
        speed: 1.5
      }),
      // Stage 6: Celestial Summit
      new Platform({ x: 1960, y: 310, w: 260, h: 430 })
    ],
    doors: [
      new MechanicalDoor({
        id: 'd_final',
        x: 1985,
        y: 214,
        w: 26,
        h: 96,
        triggerIds: ['p_final', 'sw_final'],
        requireAll: true,
        timedDuration: 8.5
      })
    ],
    plates: [
      new PressurePlate({ id: 'p_final', x: 1550, y: 420, w: 50 })
    ],
    switches: [
      new LightSwitch({ id: 'sw_stage1', x: 350, y: 546, targetIds: ['spot_stage1'] }),
      new LightSwitch({ id: 'sw_final', x: 1715, y: 396, targetIds: ['d_final'] })
    ],
    lights: [
      new LightSource({
        id: 'spot_stage1',
        x: 470,
        y: 210,
        radius: 350,
        type: 'spotlight',
        angle: Math.PI * 0.45,
        enabled: false,
        toggleById: 'sw_stage1',
        spread: 0.4,
        shadowLandingPoints: [{ x: 580, y: 500 }]
      }),
      new LightSource({
        id: 'spot_abyss',
        x: 1360,
        y: 160,
        radius: 360,
        type: 'sweeping',
        moveRangeX: 90,
        speed: 1.2,
        angle: Math.PI * 0.42,
        spread: 0.38,
        shadowLandingPoints: [{ x: 1540, y: 430 }]
      }),
      new LightSource({ id: 'l_summit', x: 2090, y: 220, radius: 260, type: 'ambient' })
    ],
    shadows: [
      new ShadowTarget(580, 456, {
        id: 's_stage2',
        isPrimary: false,
        mode: 'lightCast',
        lightSourceId: 'spot_stage1'
      }),
      new ShadowTarget(1540, 386, {
        id: 's_abyss',
        isPrimary: true,
        mode: 'lightCast',
        lightSourceId: 'spot_abyss'
      })
    ],
    hazards: [
      new Hazard({ type: 'spikes', x: 650, y: 482, w: 48, h: 18 }),
      new Hazard({ type: 'blade', x: 920, y: 400, moveX: 0, moveY: 50, speed: 2.4, radius: 20 }),
      new Hazard({ type: 'blade', x: 1330, y: 360, moveX: 70, moveY: 0, speed: 2.1, radius: 20 }),
      new Hazard({ type: 'spikes', x: 1630, y: 412, w: 48, h: 18 })
    ],
    enemies: [
      new Enemy({ x: 530, y: 462, minX: 505, maxX: 640, speed: 90 }),
      new Enemy({ x: 1020, y: 412, minX: 980, maxX: 1150, speed: 105 })
    ],
    crystals: [
      new Crystal({ x: 240, y: 535 }),
      new Crystal({ x: 610, y: 435 }),
      new Crystal({ x: 1060, y: 400 }),
      new Crystal({ x: 1600, y: 375 }),
      new Crystal({ x: 1855, y: 265 })
    ],
    energyOrbs: [
      new EnergyOrb({ x: 300, y: 535, amount: 45 }),
      new EnergyOrb({ x: 1120, y: 405, amount: 50 }),
      new EnergyOrb({ x: 1510, y: 385, amount: 50 })
    ],
    checkpoints: [
      new Checkpoint({ x: 985, y: 408 }),
      new Checkpoint({ x: 1505, y: 388 })
    ],
    exit: new ExitPortal({ x: 2095, y: 242, requiredTriggers: ['sw_final'] }),
    hints: [
      { x: 340, y: 495, text: 'Stage 1: Awaken the Light Mechanism' },
      { x: 1330, y: 310, text: 'Stage 4: Shadow Switch across the Central Abyss!' }
    ]
  };
  }

  if (levelId === 5) {
    // LEVEL 5 — THE MIRROR SANCTUM
    return {
      ...meta,
      width: 2040,
      height: 700,
      ambientDarkness: 0.56,
      maxEnergy: 100,
      switchCost: 20,
      switchRange: 500,
      switchCooldown: 0.6,
      objective: 'Use the Mirror Shadow and Monolith Block to unseal the Sanctum Exit',
      spawn: { x: 65, y: 480 },
      platforms: [
        new Platform({ x: 0, y: 540, w: 460, h: 160 }),
        new Platform({ type: 'crumbling', x: 510, y: 500, w: 110, h: 22 }),
        new Platform({ x: 670, y: 480, w: 340, h: 220 }),
        new Platform({
          type: 'moving',
          x: 1060,
          y: 460,
          endX: 1220,
          endY: 390,
          w: 110,
          h: 22,
          speed: 1.35
        }),
        new Platform({ x: 1360, y: 390, w: 300, h: 310 }),
        new Platform({ x: 1710, y: 350, w: 330, h: 350 })
      ],
      doors: [
        new MechanicalDoor({
          id: 'd_sanctum',
          x: 1735,
          y: 254,
          w: 26,
          h: 96,
          triggerIds: ['p_monolith', 'sw_mirror'],
          requireAll: true
        })
      ],
      plates: [
        new PressurePlate({ id: 'p_monolith', x: 330, y: 530, w: 50 }),
        new PressurePlate({ id: 'p_mid', x: 880, y: 470, w: 50 })
      ],
      switches: [
        new LightSwitch({ id: 'sw_mirror', x: 1560, y: 356, targetIds: ['d_sanctum'] })
      ],
      lights: [
        new LightSource({ id: 'l5_1', x: 240, y: 340, radius: 280, type: 'ambient' }),
        new LightSource({
          id: 'l5_spot',
          x: 1480,
          y: 160,
          radius: 340,
          type: 'spotlight',
          angle: Math.PI * 0.48,
          spread: 0.4
        }),
        new LightSource({ id: 'l5_exit', x: 1920, y: 260, radius: 260, type: 'ambient' })
      ],
      shadows: [
        new ShadowTarget(755, 436, { id: 's_mirror', isPrimary: true, mode: 'mirror' }),
        new ShadowTarget(1410, 346, { id: 's_sanctum', isPrimary: false, mode: 'anchor' })
      ],
      blocks: [
        new PushBlock({ x: 220, y: 506, w: 34, h: 34 })
      ],
      barriers: [],
      hazards: [
        new Hazard({ type: 'spikes', x: 700, y: 462, w: 52, h: 18 }),
        new Hazard({ type: 'blade', x: 1140, y: 375, moveX: 0, moveY: 50, speed: 2.1, radius: 19 }),
        new Hazard({ type: 'spikes', x: 1460, y: 372, w: 50, h: 18 })
      ],
      enemies: [
        new Enemy({ x: 810, y: 442, minX: 795, maxX: 960, speed: 92 })
      ],
      crystals: [
        new Crystal({ x: 180, y: 495 }),
        new Crystal({ x: 555, y: 445 }),
        new Crystal({ x: 1135, y: 340 }),
        new Crystal({ x: 1520, y: 340 })
      ],
      energyOrbs: [
        new EnergyOrb({ x: 400, y: 495, amount: 45 }),
        new EnergyOrb({ x: 960, y: 435, amount: 45 }),
        new EnergyOrb({ x: 1400, y: 345, amount: 45 })
      ],
      checkpoints: [
        new Checkpoint({ x: 690, y: 438 }),
        new Checkpoint({ x: 1380, y: 348 })
      ],
      exit: new ExitPortal({ x: 1930, y: 282, requiredTriggers: ['sw_mirror'] }),
      hints: [
        {
          x: 240,
          y: 445,
          text: 'Push the Monolith onto the Plate  •  Mirror Shadow moves opposite you!',
          touchText: 'Push the Monolith onto the Plate  •  Press ⇄ to Cycle Shadows'
        }
      ]
    };
  }

  if (levelId === 7) {
    // LEVEL 7 — HANDCRAFTED SIGNATURE: THE MONOLITH BRIDGE
    return {
      ...meta,
      width: 1920,
      height: 700,
      ambientDarkness: 0.48,
      maxEnergy: 100,
      switchCost: 20,
      switchRange: 500,
      switchCooldown: 0.6,
      objective: 'Push the Monolith onto the Plate and Shadow Switch across the Bridge',
      spawn: { x: 65, y: 470 },
      platforms: [
        new Platform({ x: 0, y: 530, w: 460, h: 170 }),
        new Platform({ type: 'crumbling', x: 520, y: 490, w: 110, h: 22 }),
        new Platform({ x: 690, y: 470, w: 340, h: 230 }),
        new Platform({ x: 1270, y: 430, w: 320, h: 270 }),
        new Platform({ x: 1640, y: 370, w: 280, h: 330 })
      ],
      doors: [
        new MechanicalDoor({ id: 'd7_gate', x: 1300, y: 334, w: 26, h: 96, triggerIds: ['p7_mono'], requireAll: true })
      ],
      plates: [
        new PressurePlate({ id: 'p7_mono', x: 350, y: 520, w: 50 })
      ],
      switches: [
        new LightSwitch({ id: 'sw7_exit', x: 1520, y: 396, targetIds: [] })
      ],
      lights: [
        new LightSource({ id: 'l7_1', x: 240, y: 330, radius: 280, type: 'ambient' }),
        new LightSource({ id: 'l7_2', x: 1450, y: 260, radius: 300, type: 'ambient' })
      ],
      shadows: [
        new ShadowTarget(1365, 386, { id: 's7_bridge', isPrimary: true, mode: 'anchor' }),
        new ShadowTarget(1690, 326, { id: 's7_summit', isPrimary: false, mode: 'anchor' })
      ],
      blocks: [
        new PushBlock({ x: 220, y: 496, w: 34, h: 34 })
      ],
      barriers: [],
      hazards: [
        new Hazard({ type: 'spikes', x: 820, y: 452, w: 50, h: 18 })
      ],
      enemies: [],
      crystals: [
        new Crystal({ x: 170, y: 485 }),
        new Crystal({ x: 565, y: 440 }),
        new Crystal({ x: 1430, y: 385 })
      ],
      energyOrbs: [
        new EnergyOrb({ x: 960, y: 425, amount: 45 }),
        new EnergyOrb({ x: 1380, y: 385, amount: 45 })
      ],
      checkpoints: [
        new Checkpoint({ x: 710, y: 428 })
      ],
      exit: new ExitPortal({ x: 1805, y: 302, requiredTriggers: ['sw7_exit'] }),
      hints: [
        { x: 260, y: 440, text: 'Push the Monolith right onto the Pressure Plate!', touchText: 'Push Monolith onto the Plate!' }
      ]
    };
  }

  if (levelId === 8) {
    // LEVEL 8 — HANDCRAFTED SIGNATURE: THE TWIN CONDUIT
    return {
      ...meta,
      width: 1960,
      height: 700,
      ambientDarkness: 0.5,
      maxEnergy: 100,
      switchCost: 20,
      switchRange: 500,
      switchCooldown: 0.6,
      objective: 'Disable the Crimson Laser Grid and unite Twin Shadows',
      spawn: { x: 65, y: 480 },
      platforms: [
        new Platform({ x: 0, y: 540, w: 390, h: 160 }),
        new Platform({ x: 470, y: 500, w: 340, h: 200 }),
        new Platform({ type: 'moving', x: 860, y: 480, endX: 1030, endY: 430, w: 110, h: 22, speed: 1.3 }),
        new Platform({ x: 1180, y: 430, w: 360, h: 270 }),
        new Platform({ x: 1600, y: 390, w: 360, h: 310 })
      ],
      doors: [],
      plates: [],
      switches: [
        new LightSwitch({ id: 'sw8_laser', x: 310, y: 506, targetIds: [] }),
        new LightSwitch({ id: 'sw8_exit', x: 1470, y: 396, targetIds: [] })
      ],
      lights: [
        new LightSource({ id: 'l8_1', x: 220, y: 350, radius: 280, type: 'ambient' }),
        new LightSource({ id: 'l8_2', x: 1360, y: 240, radius: 320, type: 'ambient' })
      ],
      shadows: [
        new ShadowTarget(530, 456, { id: 's8_1', isPrimary: true, mode: 'anchor' }),
        new ShadowTarget(1250, 386, { id: 's8_2', isPrimary: false, mode: 'anchor' })
      ],
      blocks: [],
      barriers: [],
      hazards: [
        new Hazard({ type: 'laser', x: 650, y: 404, w: 14, h: 96, cycleOn: 1.5, cycleOff: 1.6, toggleById: 'sw8_laser' }),
        new Hazard({ type: 'spikes', x: 1360, y: 412, w: 48, h: 18 })
      ],
      enemies: [
        new Enemy({ x: 1680, y: 352, minX: 1630, maxX: 1790, speed: 88, archetype: 'patrol' })
      ],
      crystals: [
        new Crystal({ x: 200, y: 495 }),
        new Crystal({ x: 740, y: 455 }),
        new Crystal({ x: 940, y: 380 }),
        new Crystal({ x: 1660, y: 345 })
      ],
      energyOrbs: [
        new EnergyOrb({ x: 490, y: 455, amount: 45 }),
        new EnergyOrb({ x: 1210, y: 385, amount: 45 })
      ],
      checkpoints: [
        new Checkpoint({ x: 1200, y: 388 })
      ],
      exit: new ExitPortal({ x: 1845, y: 322, requiredTriggers: ['sw8_exit'] }),
      hints: [
        { x: 310, y: 450, text: 'Toggle the Switch to disable the Laser Grid!', touchText: 'Hit the Switch to disable the Laser!' }
      ]
    };
  }

  if (levelId >= 9) {
    return buildGeneratedLevel(levelId, meta);
  }

  // LEVEL 6 — THE ECLIPSE SPIRE
  return {
    ...meta,
    width: 1760,
    height: 820,
    ambientDarkness: 0.6,
    maxEnergy: 100,
    switchCost: 20,
    switchRange: 500,
    switchCooldown: 0.58,
    objective: 'Bypass the Phase Barrier and ascend the Eclipse Spire',
    spawn: { x: 65, y: 620 },
    platforms: [
      new Platform({ x: 0, y: 680, w: 420, h: 140 }),
      new Platform({ x: 470, y: 640, w: 320, h: 180 }),
      new Platform({ type: 'crumbling', x: 840, y: 580, w: 110, h: 22 }),
      new Platform({
        type: 'moving',
        x: 990,
        y: 540,
        endX: 990,
        endY: 410,
        w: 115,
        h: 22,
        speed: 1.45
      }),
      new Platform({ x: 1140, y: 410, w: 260, h: 410 }),
      new Platform({ x: 1440, y: 320, w: 320, h: 500 })
    ],
    doors: [
      new MechanicalDoor({
        id: 'd_spire',
        x: 1475,
        y: 224,
        w: 26,
        h: 96,
        triggerIds: ['sw_spire'],
        requireAll: true
      })
    ],
    plates: [],
    switches: [
      new LightSwitch({ id: 'sw_spire', x: 1340, y: 376, targetIds: ['d_spire'] })
    ],
    lights: [
      new LightSource({ id: 'l6_1', x: 220, y: 500, radius: 280, type: 'ambient' }),
      new LightSource({
        id: 'l6_sweep',
        x: 1380,
        y: 120,
        radius: 360,
        type: 'sweeping',
        moveRangeX: 85,
        speed: 1.25,
        angle: Math.PI * 0.44,
        spread: 0.38,
        shadowLandingPoints: [{ x: 1520, y: 320 }]
      }),
      new LightSource({ id: 'l6_exit', x: 1640, y: 230, radius: 260, type: 'ambient' })
    ],
    shadows: [
      new ShadowTarget(620, 596, { id: 's_barrier', isPrimary: false, mode: 'anchor' }),
      new ShadowTarget(1520, 276, {
        id: 's_spire',
        isPrimary: true,
        mode: 'lightCast',
        lightSourceId: 'l6_sweep'
      })
    ],
    blocks: [],
    barriers: [
      new PhaseBarrier({ x: 540, y: 544, w: 18, h: 96, kind: 'shadow' })
    ],
    hazards: [
      new Hazard({ type: 'spikes', x: 670, y: 622, w: 50, h: 18 }),
      new Hazard({ type: 'blade', x: 1045, y: 455, moveX: 55, moveY: 0, speed: 2.1, radius: 19 }),
      new Hazard({ type: 'spikes', x: 1220, y: 392, w: 48, h: 18 })
    ],
    enemies: [
      new Enemy({ x: 580, y: 602, minX: 565, maxX: 660, speed: 88 }),
      new Enemy({ x: 1260, y: 372, minX: 1275, maxX: 1385, speed: 95 })
    ],
    crystals: [
      new Crystal({ x: 300, y: 635 }),
      new Crystal({ x: 740, y: 595 }),
      new Crystal({ x: 1040, y: 360 }),
      new Crystal({ x: 1560, y: 265 })
    ],
    energyOrbs: [
      new EnergyOrb({ x: 370, y: 635, amount: 45 }),
      new EnergyOrb({ x: 1170, y: 365, amount: 50 })
    ],
    checkpoints: [
      new Checkpoint({ x: 1160, y: 368 })
    ],
    exit: new ExitPortal({ x: 1640, y: 252, requiredTriggers: ['sw_spire'] }),
    hints: [
      {
        x: 540,
        y: 515,
        text: 'Crimson Barrier blocks flesh — Shadow Switch across!',
        touchText: 'Crimson Barrier blocks you — Tap Shadow to SWITCH!'
      }
    ]
  };
}
