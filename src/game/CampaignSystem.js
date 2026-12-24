export const ACTS = [
  {
    id: 1,
    name: 'ACT 1 — AWAKENING',
    worlds: [1, 2, 3],
    lore: 'You awaken in the outer ruins with a living shadow bound to your footsteps. At first it obeys—yet every exchange deepens its autonomy.'
  },
  {
    id: 2,
    name: 'ACT 2 — CORRUPTION',
    worlds: [4, 5, 6],
    lore: 'Inside the clockwork sanctums, your shadow begins moving in mirror defiance, shattering phase barriers that block your mortal form.'
  },
  {
    id: 3,
    name: 'ACT 3 — THE HUNT',
    worlds: [7, 8, 9],
    lore: 'Laser grids and crumbling abysses test your bond. The Mirror Twin whispers that only one half can survive the ascent.'
  },
  {
    id: 4,
    name: 'ACT 4 — ECLIPSE',
    worlds: [10, 11, 12],
    lore: 'Sentinels hunt both body and shadow across fleeting chrono gates as the crimson moon eclipses the sky.'
  },
  {
    id: 5,
    name: 'ACT 5 — ASCENSION',
    worlds: [13, 14, 15],
    lore: 'At the Celestial Apex, your shadow stands fully awakened as the Eternal Shadow. Your final choice decides the fate of both realms.'
  }
];

export const SKILL_TREE = [
  { id: 'energy_efficiency', name: 'Shadow Efficiency', desc: '-15% Switch & Ability energy cost', cost: 1 },
  { id: 'max_energy', name: 'Deep Reservoir', desc: '+25 Maximum Shadow Energy', cost: 1 },
  { id: 'swift_cooldown', name: 'Phase Haste', desc: '-20% Shadow Switch cooldown', cost: 1 },
  { id: 'vital_cloak', name: 'Woven Vitality', desc: '+1 Maximum Health', cost: 2 }
];

export const COSMETICS = [
  { id: 'crimson', name: 'Obsidian & Crimson', scarf: '#e5132b', trim: 'rgba(155, 196, 226, 0.58)', unlockXp: 0 },
  { id: 'astral', name: 'Astral Silver', scarf: '#9bc4e2', trim: 'rgba(244, 241, 236, 0.8)', unlockXp: 400 },
  { id: 'eclipse', name: 'Eclipse Sovereign', scarf: '#ffd166', trim: 'rgba(229, 19, 43, 0.85)', unlockXp: 1200 }
];

export const ENDINGS = {
  harmony: {
    crown: '◈ ENDING I — HARMONY OF LIGHT & SHADOW ◈',
    title: 'TWO HALVES AS ONE',
    sub: 'You embraced your shadow rather than destroying it, restoring balance across all fifteen worlds.'
  },
  dominion: {
    crown: '◈ ENDING II — SOVEREIGN OF DARKNESS ◈',
    title: 'THE SHADOW CROWNED',
    sub: 'You claimed the Eternal Shadow’s power as your own, becoming the undisputed ruler of the Fortress.'
  },
  sacrifice: {
    crown: '◈ ENDING III — DAWN WITHOUT SHADOW ◈',
    title: 'THE SEVERED ECLIPSE',
    sub: 'You shattered the final rift to free the realm from shadow—walking into the dawn alone.'
  }
};

export const CHALLENGE_PRESETS = [
  { id: 'low_energy', name: 'Energy Famine', desc: '50% Max Energy • 1.25x Score', energyMult: 0.5, scoreMult: 1.25 },
  { id: 'ironman', name: 'Ironman', desc: 'No Checkpoints • 1.35x Score', noCheckpoints: true, scoreMult: 1.35 },
  { id: 'hyper_sentinels', name: 'Hyper Sentinels', desc: '1.45x Enemy Speed • 1.3x Score', enemySpeedMult: 1.45, scoreMult: 1.3 },
  { id: 'glass_cannon', name: 'Glass Cannon', desc: '1 HP & Faster Switch • 1.5x Score', hp: 1, cooldownMult: 0.7, scoreMult: 1.5 }
];

export function getActForWorld(worldId) {
  return ACTS.find((a) => a.worlds.includes(worldId)) || ACTS[0];
}

export function getDailyTrialLevelId(totalLevels = 150) {
  const today = new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < today.length; i++) {
    hash = (hash * 31 + today.charCodeAt(i)) >>> 0;
  }
  return (hash % totalLevels) + 1;
}
