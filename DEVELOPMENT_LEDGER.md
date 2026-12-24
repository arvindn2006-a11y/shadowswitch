# SHADOW SWITCH — Development Ledger

**Studio:** ZERO MERCY CREATION  
**Repository:** `https://github.com/arvindn2006-a11y/shadowswitch`  
**Live Deployment:** `https://shadowswitch.vercel.app/`

## Completed Systems & Phases
- **Branding & Loading (`924f2f7`):** Redesigned `ZERO MERCY CREATION` precision eclipse SVG emblem (`public/assets/zero-mercy-emblem.svg`, `src/opening/ZeroMercyLogo.tsx`) and cinematic studio reveal in `UniversalOpeningSequence.tsx`.
- **15 Worlds & 150 Playable Levels (`c6bbe0f`–`269235a`):** Preserved Levels 1–6 and built 144 unique deterministic levels (`src/game/WorldData.js`, `src/game/LevelGenerator.js`, `src/game/LevelData.js`) with pulsing/switchable laser hazards, sequential & world unlocking, and 15-world progress UI.
- **5 Shadow Abilities & Advanced Physics (`93ea033`):** Implemented `AbilitySystem.js` (Shadow Swap, Shadow Echo, Shadow Possession, Shadow Split, Shadow Rift) with HUD bar, SFX, energy/cooldowns, plus wall-slide, wall-jump, and double-jump.
- **5 Major Bosses, 10 Mini-Bosses & Diverse AI (`d0946bd`):** Added `BossSystem.js` (`The Hollow King`, `Crimson Sentinel`, `The Mirror Twin`, `Void Devourer`, `Eternal Shadow`, plus 10 World Guardians) with multi-phase combat, projectiles, Shadow Shield weakness, and Boss HUD bar, alongside `patrol`, `flyer`, `hunter`, `guardian`, and `teleporter` enemy archetypes.
- **5-Act Story, 3 Endings, Skill Tree, Cosmetics & Modes (`33e6ec8`):** Added `CampaignSystem.js` with 5 Acts, Lore Journal, 3 selectable Endings (`harmony`, `dominion`, `sacrifice`), XP & Skill Tree, 3 Cloak Cosmetics, Time Attack, Boss Rush, Daily Shadow Trial, Survival, and New Game Plus.
- **Controller, Accessibility & QA:** Added Gamepad API polling (`InputManager.js`), custom keybindings, high-contrast outlines, screen shake/haptics toggles, PWA manifest, and Vercel caching headers.

## Online Features Status
- Local persistence (`StorageManager.js` via `localStorage`) is fully functional and migrates legacy `v1` saves.
- Global cloud leaderboards / cross-device cloud save require external backend infrastructure & credentials (e.g. Supabase or Vercel KV), which are not provisioned in this repository.

## Automated Verification
- `npm test` (`node --test tests/*.test.mjs`): 18 / 18 passing
- `npx tsc --noEmit`: 0 errors
- `npm run build` (`vite build`): passing
