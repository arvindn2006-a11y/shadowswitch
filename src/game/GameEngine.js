import { StorageManager, ACHIEVEMENTS, DEFAULT_KEYBINDINGS } from '../engine/StorageManager.js';
import { AudioEngine } from '../engine/AudioEngine.js';
import { InputManager } from '../engine/InputManager.js';
import { ParticleSystem } from '../engine/ParticleSystem.js';
import { LightingSystem } from '../engine/LightingSystem.js';
import { Player } from './Player.js';
import { aabbOverlap, resolveDoorOverlap, isPositionSafeForEntity, resolveEntityPhysics } from './Physics.js';
import { createLevel, LEVEL_META, getLevelCount, getLevelMeta, isFinalLevel } from './LevelData.js';
import { WORLDS, LEVELS_PER_WORLD, getWorldForLevel, getWorldById } from './WorldData.js';
import { Renderer, renderEndingCanvas } from './Renderer.js';
import { AbilitySystem } from './AbilitySystem.js';
import { BossEntity, getBossConfigForLevel, MAJOR_BOSSES } from './BossSystem.js';
import { ACTS, SKILL_TREE, COSMETICS, ENDINGS, CHALLENGE_PRESETS, getActForWorld, getDailyTrialLevelId } from './CampaignSystem.js';

export class GameEngine {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');

    this.storage = new StorageManager();
    this.audio = new AudioEngine(this.storage.getSettings());
    this.input = new InputManager(this.canvas, this.storage.getSettings().keybindings);
    this.particles = new ParticleSystem();
    this.lighting = new LightingSystem();
    this.renderer = new Renderer(this.lighting);
    this.abilities = new AbilitySystem();
    this.boss = null;
    this.activeMode = 'story'; // 'story' | 'timeattack' | 'bossrush' | 'daily' | 'survival' | 'endless' | 'ngplus' | 'challenge'
    this.activeChallenge = null;
    this.bossRushQueue = [30, 60, 90, 120, 150];
    this.bossRushIndex = 0;
    this.endlessStreak = 0;

    this.state = 'INTRO'; // INTRO, MENU, LEVELS, HOWTO, SETTINGS, CREDITS, STORY, PLAYING, PAUSED, VICTORY, FAILURE, ENDING
    this.prevMenuState = 'MENU';
    this.currentLevelId = 1;
    this.level = null;
    this.player = null;
    this.selectedShadow = null;
    this.manualShadowTarget = null;

    this.camera = { x: 0, y: 0, zoom: 1, lookAheadX: 0, snapBoostTimer: 0 };
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.worldTime = 0;

    // Gameplay metrics
    this.energy = 100;
    this.cooldown = 0;
    this.score = 0;
    this.levelTime = 0;
    this.crystalsCollected = 0;
    this.switchAttempts = 0;
    this.switchSuccesses = 0;

    // Per-level campaign runs for accurate Ending totals (no duplicate replay inflation)
    this.campaignRuns = {};

    this.toastTimer = 0;
    this.lastInvalidFeedbackTime = 0;
    this.justUnlockedLevelId = null;
    this.selectedWorldId = getWorldForLevel(this.storage.data.unlockedLevel || 1).id;
    this.lockMsgTimer = null;
    this.popups = [];
    this.shakeTrauma = 0;
    this.hitStopTimer = 0;
    this.portalPullTimer = 0;
    this.lastFrameTime = performance.now();

    this.setupCallbacks();
    this.bindUI();
    this.applyTextSize(this.storage.getSettings().textSize);
    this.updateLevelSummaryUI();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.state === 'PLAYING') {
          this.pauseGame();
        }
        this.audio.suspend();
      } else {
        this.audio.resume();
      }
    });
    this.updateTouchVisibility();
    this.showScreen(null);
    window.addEventListener(
      'shadow-switch:intro-done',
      () => {
        if (this.state !== 'INTRO') return;
        this.audio.unlock();
        this.audio.playIntroChime();
        this.audio.startMusic('menu');
        this.state = 'MENU';
        this.showScreen('screen-menu');
      },
      { once: true }
    );
    requestAnimationFrame((t) => this.loop(t));
  }

  setupCallbacks() {
    this.input.onAnyInteraction = () => {
      this.audio.unlock();
    };

    this.input.onCanvasClick = (sx, sy) => {
      if (this.state !== 'PLAYING' || !this.level) return;
      const zoom = this.camera.zoom || 1;
      const wx = sx / zoom + this.camera.x;
      const wy = sy / zoom + this.camera.y;
      // Find clicked shadow target
      let clicked = null;
      let bestDist = 52 / Math.min(1, zoom);
      for (const s of this.level.shadows) {
        if (!s.visible) continue;
        const sc = s.getCenter();
        const d = Math.hypot(wx - sc.x, wy - sc.y);
        if (d < bestDist) {
          bestDist = d;
          clicked = s;
        }
      }
      if (clicked) {
        this.selectedShadow = clicked;
        this.attemptShadowSwitch();
      }
    };
  }

  computeCameraZoom() {
    return Math.max(0.48, Math.min(1.25, Math.min(this.viewW / 720, this.viewH / 540)));
  }

  handleResize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewW = window.innerWidth;
    this.viewH = window.innerHeight;
    this.camera.zoom = this.computeCameraZoom();
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.updateTouchVisibility();
  }

  updateTouchVisibility() {
    const el = document.getElementById('touch-controls');
    if (!el) return;
    const isTouchDevice =
      'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 900;
    const forceTouch = this.storage.getSettings().forceTouch;
    const show = this.state === 'PLAYING' && (isTouchDevice || forceTouch);
    el.classList.toggle('hidden', !show);
  }

  showScreen(screenId) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    if (screenId) {
      document.getElementById(screenId)?.classList.add('active');
    }
    const hud = document.getElementById('hud');
    if (hud) {
      hud.classList.toggle('hidden', this.state !== 'PLAYING');
    }
    if (screenId === 'screen-menu') {
      this.updateLevelSummaryUI();
    }
    this.updateTouchVisibility();
  }

  showToast(msg, duration = 2.4) {
    const el = document.getElementById('hud-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    this.toastTimer = duration;
  }

  bindUI() {
    const onClick = (id, fn) => {
      document.getElementById(id)?.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playUiClick();
        fn();
      });
    };

    onClick('btn-play', () => {
      this.activeMode = 'story';
      const nextUnlocked = this.storage.data.unlockedLevel || 1;
      this.startStoryForLevel(nextUnlocked);
    });

    onClick('btn-new-game', () => {
      this.activeMode = 'story';
      this.campaignRuns = {};
      this.startStoryForLevel(1);
    });

    onClick('btn-achievements', () => {
      this.renderAchievementsDashboard();
      this.state = 'ACHIEVEMENTS';
      this.showScreen('screen-achievements');
    });

    onClick('btn-results', () => {
      this.renderResultsDashboard();
      this.state = 'RESULTS';
      this.showScreen('screen-results');
    });

    onClick('btn-level-select', () => {
      this.renderLevelCards();
      this.state = 'LEVELS';
      this.showScreen('screen-levels');
    });

    onClick('btn-modes', () => {
      this.renderModesAndSkills();
      this.state = 'MODES';
      this.showScreen('screen-modes');
    });

    onClick('btn-mode-timeattack', () => {
      this.activeMode = 'timeattack';
      this.startLevel(this.storage.data.unlockedLevel || 1, true);
    });
    onClick('btn-mode-bossrush', () => {
      this.activeMode = 'bossrush';
      this.bossRushIndex = 0;
      this.startLevel(this.bossRushQueue[0], true);
    });
    onClick('btn-mode-daily', () => {
      this.activeMode = 'daily';
      this.startLevel(getDailyTrialLevelId(getLevelCount()), true);
    });
    onClick('btn-mode-survival', () => {
      this.activeMode = 'survival';
      this.startLevel(1, true);
    });
    onClick('btn-mode-endless', () => {
      this.activeMode = 'endless';
      this.endlessStreak = 0;
      this.startLevel(10, true);
    });
    onClick('btn-mode-ngplus', () => {
      if (!this.storage.data.newGamePlusUnlocked && !this.storage.isLevelUnlocked(150)) {
        this.showToast('Complete the Campaign to unlock New Game Plus!', 2.0);
        return;
      }
      this.activeMode = 'ngplus';
      this.startLevel(1, true);
    });

    document.querySelectorAll('.ending-choice-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.dataset.ending;
        if (key && ENDINGS[key]) {
          this.storage.data.endingChoice = key;
          this.storage.save();
          this.applyEndingText(key);
        }
      });
    });

    onClick('btn-how-to-play', () => {
      this.state = 'HOWTO';
      this.showScreen('screen-howto');
    });

    onClick('btn-settings', () => {
      this.prevMenuState = 'MENU';
      this.syncSettingsUI();
      this.state = 'SETTINGS';
      this.showScreen('screen-settings');
    });

    onClick('btn-credits', () => {
      this.state = 'CREDITS';
      this.showScreen('screen-credits');
    });

    document.querySelectorAll('[data-back="menu"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.state = 'MENU';
        this.showScreen('screen-menu');
      });
    });

    const closeSettings = () => {
      if (this.prevMenuState === 'PAUSED') {
        this.state = 'PAUSED';
        this.showScreen('screen-pause');
      } else {
        this.state = 'MENU';
        this.showScreen('screen-menu');
      }
    };
    onClick('btn-settings-close', closeSettings);
    onClick('btn-settings-back', closeSettings);

    // Settings inputs
    const musicSlider = document.getElementById('setting-music');
    const sfxSlider = document.getElementById('setting-sfx');
    const muteCheck = document.getElementById('setting-mute');
    const touchCheck = document.getElementById('setting-touch');

    musicSlider?.addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      document.getElementById('setting-music-val').textContent = `${e.target.value}%`;
      this.storage.updateSettings({ musicVolume: v });
      this.audio.updateSettings(this.storage.getSettings());
    });

    sfxSlider?.addEventListener('input', (e) => {
      const v = Number(e.target.value) / 100;
      document.getElementById('setting-sfx-val').textContent = `${e.target.value}%`;
      this.storage.updateSettings({ sfxVolume: v });
      this.audio.updateSettings(this.storage.getSettings());
    });

    muteCheck?.addEventListener('change', (e) => {
      this.storage.updateSettings({ muted: e.target.checked });
      this.audio.updateSettings(this.storage.getSettings());
    });

    touchCheck?.addEventListener('change', (e) => {
      this.storage.updateSettings({ forceTouch: e.target.checked });
      if (screenId === 'screen-menu') {
      this.updateLevelSummaryUI();
    }
    this.updateTouchVisibility();
    });

    document.getElementById('setting-speedrun')?.addEventListener('change', (e) => {
      this.storage.updateSettings({ speedrunMode: e.target.checked });
    });
    document.getElementById('setting-shake')?.addEventListener('change', (e) => {
      this.storage.updateSettings({ screenShake: e.target.checked });
    });
    document.getElementById('setting-haptics')?.addEventListener('change', (e) => {
      this.storage.updateSettings({ haptics: e.target.checked });
    });
    document.getElementById('setting-contrast')?.addEventListener('change', (e) => {
      this.storage.updateSettings({ highContrast: e.target.checked });
    });
    document.getElementById('setting-difficulty')?.addEventListener('change', (e) => {
      this.storage.updateSettings({ difficulty: e.target.value });
    });
    document.getElementById('setting-textsize')?.addEventListener('change', (e) => {
      this.storage.updateSettings({ textSize: e.target.value });
      this.applyTextSize(e.target.value);
    });
    onClick('btn-replay-tutorial', () => {
      this.storage.updateSettings({ tutorialSeen: false });
      this.activeMode = 'story';
      this.startLevel(1, true);
    });

    document.querySelectorAll('.keybind-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.bind;
        if (!action) return;
        btn.textContent = 'Press key...';
        this.input.onRebindKey = (code) => {
          const updated = { ...this.storage.getSettings().keybindings, [action]: code };
          this.storage.updateSettings({ keybindings: updated });
          this.input.setBindings(updated);
          this.syncSettingsUI();
        };
      });
    });

    onClick('btn-reset-progress', () => {
      this.storage.reset();
      this.justUnlockedLevelId = null;
      this.syncSettingsUI();
      this.updateLevelSummaryUI();
      this.showToast('Progress reset');
    });

    // Story continue
    onClick('btn-story-continue', () => {
      this.startLevel(this.currentLevelId);
    });

    // HUD & Pause buttons
    onClick('btn-hud-fullscreen', () => this.toggleFullscreen());
    onClick('btn-hud-pause', () => this.pauseGame());
    onClick('btn-hud-restart', () => this.startLevel(this.currentLevelId));
    onClick('btn-resume', () => this.resumeGame());
    onClick('btn-pause-restart', () => this.startLevel(this.currentLevelId));
    onClick('btn-pause-settings', () => {
      this.prevMenuState = 'PAUSED';
      this.syncSettingsUI();
      this.state = 'SETTINGS';
      this.showScreen('screen-settings');
    });
    onClick('btn-pause-menu', () => this.returnToMenu());

    // Victory buttons
    onClick('btn-next-level', () => {
      if (this.currentLevelId < getLevelCount()) {
        this.startStoryForLevel(this.currentLevelId + 1);
      }
    });
    onClick('btn-replay-level', () => this.startLevel(this.currentLevelId));
    onClick('btn-victory-menu', () => this.returnToMenu());

    // Failure buttons
    onClick('btn-retry-checkpoint', () => this.retryFromCheckpoint());
    onClick('btn-fail-restart', () => this.startLevel(this.currentLevelId));
    onClick('btn-fail-menu', () => this.returnToMenu());

    // Ending buttons
    onClick('btn-play-again', () => {
      this.campaignRuns = {};
      this.startStoryForLevel(1);
    });
    onClick('btn-ending-menu', () => this.returnToMenu());

    document.querySelectorAll('.ability-slot').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this.state !== 'PLAYING') return;
        this.audio.unlock();
        const ab = btn.dataset.ability;
        if (ab) this.abilities.trigger(ab, this);
      });
    });

    const fsBtn = document.getElementById('btn-hud-fullscreen');
    if (fsBtn) {
      const canFs = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
      if (!canFs) {
        fsBtn.classList.add('hidden');
      } else {
        document.addEventListener('fullscreenchange', () => {
          fsBtn.textContent = document.fullscreenElement ? '🗗' : '⛶';
        });
      }
    }
  }

  toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        const req =
          document.documentElement.requestFullscreen ||
          document.documentElement.webkitRequestFullscreen;
        if (req) {
          Promise.resolve(req.call(document.documentElement)).catch(() => {
            this.showToast('Fullscreen unavailable in this browser', 1.6);
          });
        }
      } else {
        const exit = document.exitFullscreen || document.webkitExitFullscreen;
        if (exit) {
          Promise.resolve(exit.call(document)).catch(() => {});
        }
      }
    } catch {
      this.showToast('Fullscreen unavailable', 1.5);
    }
  }

  applyTextSize(size = 'normal') {
    const root = document.documentElement;
    root.classList.remove('text-small', 'text-large');
    if (size === 'small') root.classList.add('text-small');
    else if (size === 'large') root.classList.add('text-large');
  }

  syncSettingsUI() {
    const s = this.storage.getSettings();
    const mVal = Math.round(s.musicVolume * 100);
    const sVal = Math.round(s.sfxVolume * 100);
    document.getElementById('setting-music').value = mVal;
    document.getElementById('setting-music-val').textContent = `${mVal}%`;
    document.getElementById('setting-sfx').value = sVal;
    document.getElementById('setting-sfx-val').textContent = `${sVal}%`;
    document.getElementById('setting-mute').checked = s.muted;
    document.getElementById('setting-touch').checked = s.forceTouch;
    const sr = document.getElementById('setting-speedrun');
    if (sr) sr.checked = !!s.speedrunMode;
    const sk = document.getElementById('setting-shake');
    if (sk) sk.checked = s.screenShake !== false;
    const hp = document.getElementById('setting-haptics');
    if (hp) hp.checked = s.haptics !== false;
    const hc = document.getElementById('setting-contrast');
    if (hc) hc.checked = !!s.highContrast;
    const df = document.getElementById('setting-difficulty');
    if (df) df.value = s.difficulty || 'normal';
    const ts = document.getElementById('setting-textsize');
    if (ts) ts.value = s.textSize || 'normal';
    const kb = s.keybindings || DEFAULT_KEYBINDINGS;
    document.querySelectorAll('.keybind-btn').forEach((btn) => {
      const action = btn.dataset.bind;
      if (action && kb[action]) btn.textContent = kb[action];
    });
  }

  renderResultsDashboard() {
    const grid = document.getElementById('results-stats-grid');
    if (!grid) return;
    const st = this.storage.getLifetimeStats();
    const cells = [
      ['LEVELS CLEARED', `${st.completedLevels}/${st.totalLevels} (${st.progressPercent}%)`],
      ['LIFETIME SCORE', `${st.totalScore}`],
      ['TOTAL BEST TIME', this.formatTime(st.totalTime)],
      ['CRYSTALS FOUND', `${st.totalCrystals}`],
      ['WORLD ARTIFACTS', `${st.worldRewardsCount}/15`],
      ['ACHIEVEMENTS', `${st.achievementsCount}/${ACHIEVEMENTS.length}`],
      ['SHADOW XP', `${st.xp}`],
      ['SKILLS UNLOCKED', `${st.skillsCount}/4`],
      ['ENDLESS BEST', `${st.endlessBest}`]
    ];
    grid.innerHTML = cells
      .map(([label, val]) => `<div class="stat-box"><span>${label}</span><strong class="mono">${val}</strong></div>`)
      .join('');
  }

  renderAchievementsDashboard() {
    const achList = document.getElementById('achievements-list');
    if (achList) {
      achList.innerHTML = '';
      for (const a of ACHIEVEMENTS) {
        const unlocked = !!this.storage.data.achievements?.[a.id];
        const row = document.createElement('div');
        row.style.opacity = unlocked ? '1' : '0.5';
        row.innerHTML = `${unlocked ? '✓' : '🔒'} <strong>${a.name}</strong> — ${a.desc}`;
        achList.appendChild(row);
      }
    }
    const artList = document.getElementById('artifacts-inventory-list');
    if (artList) {
      artList.innerHTML = '';
      for (const w of WORLDS) {
        const wp = this.storage.getWorldProgress(w.id);
        const row = document.createElement('div');
        row.style.opacity = wp.rewardUnlocked ? '1' : '0.5';
        row.innerHTML = wp.rewardUnlocked
          ? `★ <strong>${w.rewardTitle}</strong> (World ${w.id})`
          : `🔒 World ${w.id} Artifact — Clear Levels ${wp.startId}–${wp.endId}`;
        artList.appendChild(row);
      }
    }
  }

  applyEndingText(choice = 'harmony') {
    const e = ENDINGS[choice] || ENDINGS.harmony;
    const cEl = document.getElementById('ending-crown-text');
    const tEl = document.getElementById('ending-title-text');
    const sEl = document.getElementById('ending-sub-text');
    if (cEl) cEl.textContent = e.crown;
    if (tEl) tEl.textContent = e.title;
    if (sEl) sEl.textContent = e.sub;
  }

  renderModesAndSkills() {
    const xp = this.storage.data.xp || 0;
    const sp = this.storage.data.skillPoints || 0;
    const xpBadge = document.getElementById('modes-xp-badge');
    if (xpBadge) xpBadge.textContent = `XP: ${xp} • SP: ${sp}`;

    const presetList = document.getElementById('challenge-presets-list');
    if (presetList) {
      presetList.innerHTML = '';
      for (const ch of CHALLENGE_PRESETS) {
        const btn = document.createElement('button');
        btn.className = 'btn btn-sm btn-secondary';
        btn.textContent = `${ch.name} — ${ch.desc}`;
        btn.addEventListener('click', () => {
          this.audio.unlock();
          this.activeMode = 'challenge';
          this.activeChallenge = ch;
          this.startLevel(this.storage.data.unlockedLevel || 1, true);
        });
        presetList.appendChild(btn);
      }
    }

    const skillList = document.getElementById('skill-tree-list');
    if (skillList) {
      skillList.innerHTML = '';
      for (const sk of SKILL_TREE) {
        const owned = !!this.storage.data.skills?.[sk.id];
        const btn = document.createElement('button');
        btn.className = `btn btn-sm ${owned ? 'btn-primary' : 'btn-secondary'}`;
        btn.textContent = owned ? `✓ ${sk.name}` : `${sk.name} (${sk.cost} SP) — ${sk.desc}`;
        btn.disabled = owned || sp < sk.cost;
        btn.addEventListener('click', () => {
          if (this.storage.buySkill(sk.id, sk.cost)) {
            this.audio.playCheckpoint();
            if (Object.keys(this.storage.data.skills || {}).length >= SKILL_TREE.length) {
              this.storage.unlockAchievement('skill_master');
            }
            this.renderModesAndSkills();
          }
        });
        skillList.appendChild(btn);
      }
    }

    const cosList = document.getElementById('cosmetics-list');
    if (cosList) {
      cosList.innerHTML = '';
      for (const cos of COSMETICS) {
        const unlocked = xp >= cos.unlockXp;
        const equipped = (this.storage.data.cosmetic || 'crimson') === cos.id;
        const btn = document.createElement('button');
        btn.className = `btn btn-sm ${equipped ? 'btn-primary' : 'btn-secondary'}`;
        btn.textContent = !unlocked
          ? `🔒 ${cos.name} (${cos.unlockXp} XP)`
          : equipped
          ? `✓ Equipped: ${cos.name}`
          : `Equip ${cos.name}`;
        btn.disabled = !unlocked;
        btn.addEventListener('click', () => {
          this.storage.data.cosmetic = cos.id;
          this.storage.save();
          this.renderModesAndSkills();
        });
        cosList.appendChild(btn);
      }
    }

    const loreList = document.getElementById('lore-journal-list');
    if (loreList) {
      const unlockedWorld = getWorldForLevel(this.storage.data.unlockedLevel || 1).id;
      loreList.innerHTML = '';
      for (const act of ACTS) {
        const isUnlocked = unlockedWorld >= act.worlds[0];
        const p = document.createElement('p');
        p.innerHTML = isUnlocked
          ? `<strong>${act.name}:</strong> ${act.lore}`
          : `<strong>${act.name}:</strong> 🔒 Reach World ${act.worlds[0]} to unlock.`;
        loreList.appendChild(p);
      }
    }
  }

  updateLevelSummaryUI() {
    const total = getLevelCount();
    const completed = this.storage.getCompletedCount();
    const pct = this.storage.getOverallProgressPercent();
    const currentUnlocked = this.storage.data.unlockedLevel || 1;

    const menuEl = document.getElementById('menu-level-count');
    if (menuEl) {
      menuEl.textContent = `TOTAL LEVELS: ${total}  •  ${completed}/${total} (${pct}%)`;
    }
    const badgeEl = document.getElementById('levels-total-badge');
    if (badgeEl) {
      badgeEl.textContent = `TOTAL LEVELS: ${total}`;
    }
    const progText = document.getElementById('levels-progress-text');
    if (progText) {
      progText.textContent = `${completed}/${total} Completed (${pct}%)`;
    }
    const curText = document.getElementById('levels-current-text');
    if (curText) {
      curText.textContent = `Current Unlocked: Level ${currentUnlocked}`;
    }
    const fillEl = document.getElementById('levels-overall-fill');
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
    }
  }

  showLockedLevelMessage(msg = 'Complete the previous level to unlock this level.') {
    const el = document.getElementById('levels-lock-msg');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(this.lockMsgTimer);
    this.lockMsgTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 2600);
  }

  renderLevelCards() {
    this.updateLevelSummaryUI();
    document.getElementById('levels-lock-msg')?.classList.add('hidden');

    const worldGrid = document.getElementById('world-selector-grid');
    if (worldGrid) {
      worldGrid.innerHTML = '';
      for (const w of WORLDS) {
        const wp = this.storage.getWorldProgress(w.id);
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = `world-tab ${wp.unlocked ? 'unlocked' : 'locked'} ${
          w.id === this.selectedWorldId ? 'active' : ''
        }`;
        tab.innerHTML = `
          <div class="world-tab-top">
            <span>WORLD ${w.id}</span>
            <span>${!wp.unlocked ? '🔒' : wp.rewardUnlocked ? '★' : ''}</span>
          </div>
          <div class="world-tab-name">${w.name}</div>
          <div class="world-tab-pct">${wp.completed}/${wp.total} • ${wp.percent}%</div>
        `;
        tab.addEventListener('click', () => {
          this.audio.unlock();
          if (!wp.unlocked) {
            this.audio.playSwitchInvalid();
            this.showLockedLevelMessage(
              `Complete all levels in World ${w.id - 1} to unlock World ${w.id}.`
            );
            return;
          }
          this.audio.playUiClick();
          this.selectedWorldId = w.id;
          this.renderLevelCards();
        });
        worldGrid.appendChild(tab);
      }
    }

    const grid = document.getElementById('level-cards-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const currentFrontier = this.storage.data.unlockedLevel || 1;
    const worldStart = (this.selectedWorldId - 1) * LEVELS_PER_WORLD + 1;
    const worldEnd = Math.min(getLevelCount(), this.selectedWorldId * LEVELS_PER_WORLD);
    const worldLevels = LEVEL_META.filter((m) => m.id >= worldStart && m.id <= worldEnd);

    for (const meta of worldLevels) {
      const unlocked = this.storage.isLevelUnlocked(meta.id);
      const rec = this.storage.getLevelRecord(meta.id);
      const isCurrent = unlocked && meta.id === currentFrontier && !rec.completed;
      const isJustUnlocked = unlocked && meta.id === this.justUnlockedLevelId;

      const card = document.createElement('div');
      const classes = ['level-card', unlocked ? 'unlocked' : 'locked'];
      if (rec.completed) classes.push('completed');
      if (isCurrent) classes.push('current');
      if (isJustUnlocked) classes.push('just-unlocked');
      card.className = classes.join(' ');

      const badgeHtml = !unlocked
        ? '<span class="level-art-badge badge-locked">🔒 LOCKED</span>'
        : rec.completed
        ? '<span class="level-art-badge badge-done">✓ CLEARED</span>'
        : isCurrent
        ? '<span class="level-art-badge badge-current">▶ PLAYABLE</span>'
        : '<span class="level-art-badge">UNLOCKED</span>';

      card.innerHTML = `
        <div class="level-art" style="background: ${meta.cardGradient}">
          <span>LEVEL ${meta.id}</span>
          ${badgeHtml}
        </div>
        <div class="level-card-body">
          <div class="level-card-title">${meta.name}</div>
          <div class="level-card-meta">
            <span>${meta.difficulty}</span>
            <span>${rec.bestScore ? `Best: ${rec.bestScore}` : '—'}</span>
          </div>
          <div class="level-card-status">${
            !unlocked
              ? '🔒 Locked'
              : rec.completed
              ? `✓ Completed (${rec.rating || 'A'}) • ◈ ${rec.bestCrystals || 0}/${rec.totalCrystals || '?'}`
              : isCurrent
              ? '▶ Current Trial'
              : 'Available'
          }</div>
          <button class="btn btn-sm ${unlocked ? 'btn-primary' : 'btn-secondary'}" ${unlocked ? '' : 'aria-disabled="true"'}>
            ${!unlocked ? '🔒 LOCKED' : rec.completed ? 'REPLAY' : 'PLAY'}
          </button>
        </div>
      `;

      if (unlocked) {
        card.querySelector('button').addEventListener('click', () => {
          this.audio.unlock();
          this.justUnlockedLevelId = null;
          this.startStoryForLevel(meta.id);
        });
      } else {
        const handleLockedClick = () => {
          this.audio.unlock();
          this.audio.playSwitchInvalid();
          this.showLockedLevelMessage('Complete the previous level to unlock this level.');
          card.classList.remove('shake');
          void card.offsetWidth;
          card.classList.add('shake');
        };
        card.addEventListener('click', handleLockedClick);
      }
      grid.appendChild(card);
    }
  }

  startStoryForLevel(levelId) {
    if (!this.storage.isLevelUnlocked(levelId)) {
      this.audio.playSwitchInvalid();
      this.showLockedLevelMessage('Complete the previous level to unlock this level.');
      return;
    }
    this.currentLevelId = levelId;
    if (this.storage.getSettings().speedrunMode) {
      this.startLevel(levelId);
      return;
    }
    const meta = getLevelMeta(levelId);
    document.getElementById('story-chapter').textContent = meta.chapter;
    document.getElementById('story-title').textContent = meta.storyTitle;
    document.getElementById('story-text').textContent = meta.storyText;
    this.state = 'STORY';
    this.showScreen('screen-story');
  }

  startLevel(levelId, bypassLock = false) {
    if (!bypassLock && !this.storage.isLevelUnlocked(levelId)) {
      this.audio.playSwitchInvalid();
      this.showLockedLevelMessage('Complete the previous level to unlock this level.');
      return;
    }
    this.currentLevelId = levelId;
    this.level = createLevel(levelId);
    const diff = this.storage.getSettings().difficulty || 'normal';
    const diffHpBonus = diff === 'easy' ? 1 : 0;
    const diffCostMult = diff === 'easy' ? 0.75 : diff === 'master' ? 1.2 : 1;
    this.level.maxEnergy += this.storage.getBonusMaxEnergy();
    this.level.switchCooldown *= this.storage.getCooldownMultiplier();
    this.level.switchCost = Math.round(this.level.switchCost * this.storage.getSkillCostMultiplier() * diffCostMult);

    const ch = this.activeMode === 'challenge' ? this.activeChallenge : null;
    if (ch?.energyMult) this.level.maxEnergy = Math.max(40, Math.round(this.level.maxEnergy * ch.energyMult));
    if (ch?.cooldownMult) this.level.switchCooldown *= ch.cooldownMult;
    if (ch?.noCheckpoints) this.level.checkpoints = [];
    if (ch?.enemySpeedMult) {
      for (const e of this.level.enemies) e.speed *= ch.enemySpeedMult;
    }

    const cos = COSMETICS.find((c) => c.id === (this.storage.data.cosmetic || 'crimson')) || COSMETICS[0];
    const maxHp =
      this.activeMode === 'survival' || ch?.hp === 1
        ? 1
        : 3 + diffHpBonus + this.storage.getBonusHealth();
    this.player = new Player(this.level.spawn.x, this.level.spawn.y, {
      maxHealth: maxHp,
      scarfColor: cos.scarf,
      trimColor: cos.trim
    });
    this.selectedShadow = this.level.shadows[0] || null;
    this.manualShadowTarget = null;
    this.particles.clear();
    this.abilities.reset();
    this.popups.length = 0;

    // Spawn Major Boss or Mini-Boss on world finale levels (10, 20, ..., 150)
    const bossCfg = getBossConfigForLevel(levelId);
    const introBanner = document.getElementById('boss-intro-banner');
    if (bossCfg && this.level.platforms.length > 1) {
      const arenaPlat = this.level.platforms[this.level.platforms.length - 1];
      this.boss = new BossEntity(bossCfg, arenaPlat);
      if (introBanner) {
        document.getElementById('boss-intro-tier').textContent = bossCfg.isMajor ? '◈ MAJOR BOSS ◈' : '◈ WORLD GUARDIAN ◈';
        document.getElementById('boss-intro-name').textContent = bossCfg.name.toUpperCase();
        document.getElementById('boss-intro-title').textContent = bossCfg.title;
        introBanner.classList.remove('hidden');
        clearTimeout(this.bossIntroTimer);
        this.bossIntroTimer = setTimeout(() => introBanner.classList.add('hidden'), 2200);
      }
    } else {
      this.boss = null;
      introBanner?.classList.add('hidden');
    }
    this.shakeTrauma = 0;
    this.hitStopTimer = 0;
    this.portalPullTimer = 0;
    this.triggerCurtain();

    this.camera.zoom = this.computeCameraZoom();
    this.camera.lookAheadX = 0;
    this.camera.snapBoostTimer = 0;
    const worldViewW = this.viewW / this.camera.zoom;
    const worldViewH = this.viewH / this.camera.zoom;
    this.camera.x =
      worldViewW >= this.level.width
        ? (this.level.width - worldViewW) * 0.5
        : Math.max(0, Math.min(this.level.width - worldViewW, this.player.x - worldViewW * 0.35));
    this.camera.y =
      worldViewH >= this.level.height
        ? (this.level.height - worldViewH) * 0.5
        : Math.max(0, Math.min(this.level.height - worldViewH, this.player.y - worldViewH * 0.55));

    this.energy = this.level.maxEnergy;
    this.cooldown = 0;
    this.score = 0;
    this.levelTime = 0;
    this.crystalsCollected = 0;
    this.switchAttempts = 0;
    this.switchSuccesses = 0;

    this.state = 'PLAYING';
    this.audio.startMusic(this.level.theme);
    this.showScreen(null);
    this.updateHUD();
  }

  retryFromCheckpoint() {
    if (!this.level || !this.player) {
      this.startLevel(this.currentLevelId);
      return;
    }
    this.player.health = this.player.maxHealth;
    this.player.respawn();
    this.player.damageAnimTimer = 0;
    this.player.switchAnimTimer = 0;
    this.player.landTimer = 0;
    this.particles.clear();

    // Sync plates, switches, lights, doors, and exit cleanly
    const triggerStates = {};
    for (const plate of this.level.plates) {
      plate.update(this.player, this.level.shadows);
      triggerStates[plate.id] = plate.pressed;
    }
    for (const sw of this.level.switches) {
      sw.resetInteractionState();
      triggerStates[sw.id] = sw.active;
    }
    for (const light of this.level.lights) {
      light.update(0, triggerStates);
    }
    for (const door of this.level.doors) {
      if (door.timedDuration > 0) {
        door.openTimer = 0;
      }
      door.update(0, triggerStates, [this.player, ...this.level.shadows]);
    }
    this.level.exit.update(0, triggerStates);
    resolveDoorOverlap(this.player, this.level);
    this.recoverAllInvalidAnchors();

    this.energy = Math.max(this.energy, Math.ceil(this.level.maxEnergy * 0.6));
    this.cooldown = 0;
    this.state = 'PLAYING';
    this.showScreen(null);
    this.updateHUD();
  }

  recoverAllInvalidAnchors() {
    if (!this.level) return;
    for (const s of this.level.shadows) {
      if (s.mode !== 'lightCast' && (!s.valid || s.y > this.level.height)) {
        s.recoverToSafeAnchor(this.level);
      }
    }
  }

  triggerCurtain() {
    const curtain = document.getElementById('transition-curtain');
    if (!curtain) return;
    curtain.classList.add('active');
    requestAnimationFrame(() => {
      setTimeout(() => curtain.classList.remove('active'), 90);
    });
  }

  addShake(amount) {
    if (this.storage.getSettings().screenShake === false) return;
    this.shakeTrauma = Math.min(1, this.shakeTrauma + amount);
  }

  vibrate(ms) {
    if (this.storage.getSettings().haptics === false) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // Ignore unsupported environments
    }
  }

  applyPlayerDamage(dir, failReason) {
    if (!this.player.triggerDamage(dir)) return false;
    this.audio.playDamage();
    this.addShake(0.55);
    this.hitStopTimer = 0.045;
    this.vibrate(35);
    this.particles.emit({ x: this.player.x + 14, y: this.player.y + 22, count: 16, color: '#ff4d6d' });
    if (this.player.health <= 0) {
      this.triggerFailure(failReason);
      return true;
    }
    return false;
  }

  notifyInvalidSwitch(msg, duration = 1.5) {
    const now = performance.now();
    if (now - this.lastInvalidFeedbackTime < 450) return;
    this.lastInvalidFeedbackTime = now;
    this.audio.playSwitchInvalid();
    this.showToast(msg, duration);
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.showScreen('screen-pause');
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.showScreen(null);
  }

  returnToMenu() {
    this.audio.startMusic('menu');
    this.state = 'MENU';
    this.showScreen('screen-menu');
  }

  attemptShadowSwitch() {
    if (!this.level || !this.player) return;
    this.switchAttempts++;

    // Pick hovered or nearest visible shadow
    let target = this.selectedShadow;
    if (!target || !target.visible) {
      target = this.findBestShadowTarget();
    }
    if (!target || !target.visible) {
      this.notifyInvalidSwitch('No visible shadow target!', 1.6);
      return;
    }

    if (this.cooldown > 0) {
      this.notifyInvalidSwitch('Shadow Switch recharging...', 1.2);
      return;
    }

    if (this.energy < this.level.switchCost) {
      this.notifyInvalidSwitch('Not enough Shadow Energy!', 1.5);
      return;
    }

    const pc = this.player.getCenter();
    const sc = target.getCenter();
    const dist = Math.hypot(sc.x - pc.x, sc.y - pc.y);
    if (dist > this.level.switchRange) {
      this.notifyInvalidSwitch('Target out of range!', 1.4);
      return;
    }

    if (!target.valid) {
      this.notifyInvalidSwitch(target.invalidReason || 'Invalid switch target!', 1.6);
      return;
    }

    // Execute instant position exchange!
    const oldPX = this.player.x;
    const oldPY = this.player.y;
    const newPX = target.x;
    const newPY = target.y;
    const wasAirborne = !this.player.grounded;
    const wasWarningPlatform =
      this.player.grounded &&
      this.player.standingPlatform &&
      this.player.standingPlatform.type === 'disappearing' &&
      this.player.standingPlatform.warning;

    for (let i = 0; i < 4; i++) {
      const t = i / 4;
      this.player.emitAfterimage(
        oldPX + (newPX - oldPX) * t,
        oldPY + (newPY - oldPY) * t,
        this.player.facing
      );
    }

    this.player.x = newPX;
    this.player.y = newPY;
    this.player.vx *= 0.25;
    this.player.vy = wasAirborne ? -110 : 0;
    this.player.grounded = false;
    this.player.standingPlatform = null;
    this.player.triggerSwitchAnim();

    target.x = oldPX;
    target.y = oldPY;
    target.vx = 0;
    target.vy = 0;
    target.grounded = false;
    target.standingPlatform = null;
    if (target.mode !== 'lightCast') {
      const safety = isPositionSafeForEntity(target.x, target.y, target.w, target.h, this.level);
      target.valid = safety.safe;
      target.invalidReason = safety.reason;
    }

    this.energy = Math.max(0, this.energy - this.level.switchCost);
    if (wasWarningPlatform) {
      this.energy = Math.min(this.level.maxEnergy, this.energy + 5);
      this.score += 25;
      this.showToast('Phase Mastery +5 Energy', 1.2);
    }
    this.cooldown = this.level.switchCooldown;
    this.camera.snapBoostTimer = 0.35;
    this.switchSuccesses++;
    this.score += 50;

    this.audio.playSwitch();
    this.addShake(0.22);
    this.vibrate(15);
    if (!this.storage.getSettings().tutorialSeen) {
      this.storage.updateSettings({ tutorialSeen: true });
      document.getElementById('touch-btn-switch')?.classList.remove('btn-glow');
    }
    if (this.storage.unlockAchievement('first_switch')) {
      this.showToast('Achievement: Shadow Walker!', 2.2);
    }
    this.particles.emitSwitchBurst(pc.x, pc.y, sc.x, sc.y);
    this.spawnPopup(sc.x, sc.y - 26, '+50 SWITCH', '#9bc4e2');

    if (this.boss && !this.boss.defeated && this.boss.onPlayerShadowSwitch(pc, sc)) {
      this.addShake(0.42);
      this.audio.playDamage();
      this.spawnPopup(this.boss.x + this.boss.w / 2, this.boss.y - 12, 'SHIELD SHATTERED!', '#ff9eb0');
      if (this.boss.defeated) {
        this.score += 500;
        this.storage.unlockAchievement('boss_slayer');
        this.showToast(`${this.boss.name} Defeated! +500`, 2.6);
      }
    }
  }

  spawnPopup(x, y, text, color = '#f4f1ec') {
    this.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  cycleShadowTarget() {
    if (!this.level) return;
    const visible = this.level.shadows.filter((s) => s.visible);
    if (visible.length === 0) return;
    const idx = visible.indexOf(this.selectedShadow);
    const next = visible[(idx + 1) % visible.length];
    this.manualShadowTarget = next;
    this.selectedShadow = next;
  }

  findBestShadowTarget() {
    if (!this.level || !this.player) return null;
    if (this.manualShadowTarget && this.manualShadowTarget.visible) {
      return this.manualShadowTarget;
    }
    this.manualShadowTarget = null;
    const pc = this.player.getCenter();
    let best = null;
    let bestScore = Infinity;

    // If mouse pointer is active, prefer shadow near pointer
    const zoom = this.camera.zoom || 1;
    const wx = this.input.pointer.x / zoom + this.camera.x;
    const wy = this.input.pointer.y / zoom + this.camera.y;

    for (const s of this.level.shadows) {
      if (!s.visible) continue;
      const sc = s.getCenter();
      const distPlayer = Math.hypot(sc.x - pc.x, sc.y - pc.y);
      const distMouse = this.input.pointer.active ? Math.hypot(sc.x - wx, sc.y - wy) : 9999;
      const score = distMouse < 90 ? distMouse : distPlayer + (s.valid ? 0 : 400);
      if (score < bestScore) {
        bestScore = score;
        best = s;
      }
    }
    return best;
  }

  triggerFailure(reason) {
    this.audio.playFailure();
    document.getElementById('failure-reason').textContent = reason;
    this.state = 'FAILURE';
    this.showScreen('screen-failure');
  }

  completeLevel() {
    this.audio.playVictory();
    const timeBonus = Math.max(0, Math.round((140 - this.levelTime) * 8));
    const energyBonus = Math.round(this.energy * 3);
    const rawScore = this.score + timeBonus + energyBonus + 300;
    const chMult = this.activeMode === 'challenge' && this.activeChallenge?.scoreMult ? this.activeChallenge.scoreMult : 1;
    const finalScore = Math.round(rawScore * chMult);
    const accuracy =
      this.switchAttempts > 0 ? Math.round((this.switchSuccesses / this.switchAttempts) * 100) : 100;

    let rating = 'B';
    if (finalScore >= 1200 && accuracy >= 80) rating = 'S+';
    else if (finalScore >= 950) rating = 'S';
    else if (finalScore >= 700) rating = 'A';

    this.storage.addXp(100 + this.crystalsCollected * 25 + (this.boss?.defeated ? 150 : 0));

    if (this.activeMode === 'endless') {
      this.endlessStreak++;
      if (this.endlessStreak >= 5) {
        this.storage.unlockAchievement('endless_survivor');
      }
      if (this.endlessStreak > (this.storage.data.endlessBest || 0)) {
        this.storage.data.endlessBest = this.endlessStreak;
        this.storage.save();
      }
      const nextEndless = 10 + ((this.endlessStreak * 7) % (getLevelCount() - 10));
      this.showToast(`Endless Streak: ${this.endlessStreak}!`, 1.8);
      this.startLevel(nextEndless, true);
      return;
    }

    if (this.activeMode === 'bossrush') {
      this.bossRushIndex++;
      if (this.bossRushIndex < this.bossRushQueue.length) {
        this.showToast('Next Major Boss!', 1.8);
        this.startLevel(this.bossRushQueue[this.bossRushIndex], true);
        return;
      }
      this.activeMode = 'story';
    }

    if (isFinalLevel(this.currentLevelId)) {
      this.storage.data.newGamePlusUnlocked = true;
      this.storage.save();
      this.applyEndingText(this.storage.data.endingChoice || 'harmony');
    }

    const prevUnlocked = this.storage.data.unlockedLevel;
    const completionInfo = this.storage.recordLevelCompletion(
      this.currentLevelId,
      finalScore,
      this.levelTime,
      rating,
      this.crystalsCollected,
      this.level.crystals.length,
      accuracy
    );
    if (this.storage.data.unlockedLevel > prevUnlocked) {
      this.justUnlockedLevelId = this.storage.data.unlockedLevel;
      this.selectedWorldId = getWorldForLevel(this.justUnlockedLevelId).id;
    }
    this.updateLevelSummaryUI();

    if (this.crystalsCollected >= this.level.crystals.length && this.level.crystals.length > 0) {
      if (this.storage.unlockAchievement('crystal_hunter')) {
        this.showToast('Achievement: Crystal Seeker!', 2.4);
      }
    }
    if (this.player.health >= this.player.maxHealth) {
      this.storage.unlockAchievement('untouchable');
    }
    if (this.levelTime < 45) {
      this.storage.unlockAchievement('speedrunner');
    }
    if (isFinalLevel(this.currentLevelId)) {
      this.storage.unlockAchievement('fortress_conqueror');
    }
    if (completionInfo?.worldJustCompleted) {
      this.storage.unlockAchievement('world_conqueror');
    }
    if (this.activeMode === 'challenge') {
      this.storage.unlockAchievement('challenge_victor');
    }

    this.campaignRuns[this.currentLevelId] = {
      score: finalScore,
      time: this.levelTime,
      crystals: this.crystalsCollected,
      possibleCrystals: this.level.crystals.length,
      switches: this.switchSuccesses,
      attempts: this.switchAttempts
    };

    if (isFinalLevel(this.currentLevelId)) {
      let totalScore = 0;
      let totalTime = 0;
      let totalCrystals = 0;
      let possibleCrystals = 0;
      let switches = 0;
      let attempts = 0;
      const count = getLevelCount();
      for (let id = 1; id <= count; id++) {
        const run = this.campaignRuns[id];
        if (run) {
          totalScore += run.score;
          totalTime += run.time;
          totalCrystals += run.crystals;
          possibleCrystals += run.possibleCrystals;
          switches += run.switches;
          attempts += run.attempts;
        } else {
          const rec = this.storage.getLevelRecord(id);
          if (rec.completed) {
            totalScore += rec.bestScore || 0;
            totalTime += rec.bestTime || 0;
          }
        }
      }

      // Show Final Ending
      const totalAcc = attempts > 0 ? Math.round((switches / attempts) * 100) : 100;
      document.getElementById('end-score').textContent = totalScore;
      document.getElementById('end-time').textContent = this.formatTime(totalTime);
      document.getElementById('end-crystals').textContent = `${totalCrystals}/${possibleCrystals}`;
      document.getElementById('end-switches').textContent = switches;
      document.getElementById('end-accuracy').textContent = `${totalAcc}%`;
      document.getElementById('end-rating').textContent = rating;
      this.state = 'ENDING';
      this.showScreen('screen-ending');
    } else {
      document.getElementById('victory-level-name').textContent = `Level ${this.currentLevelId}: ${this.level.name}`;
      document.getElementById('vic-score').textContent = finalScore;
      document.getElementById('vic-time').textContent = this.formatTime(this.levelTime);
      document.getElementById('vic-energy').textContent = Math.round(this.energy);
      document.getElementById('vic-rating').textContent = rating;

      const rewardEl = document.getElementById('victory-world-reward');
      if (rewardEl) {
        if (completionInfo?.worldJustCompleted || this.currentLevelId % LEVELS_PER_WORLD === 0) {
          const world = getWorldById(completionInfo?.worldId || getWorldForLevel(this.currentLevelId).id);
          document.getElementById('victory-reward-title').textContent = world.rewardTitle;
          document.getElementById('victory-reward-desc').textContent = world.rewardDesc;
          rewardEl.classList.remove('hidden');
        } else {
          rewardEl.classList.add('hidden');
        }
      }

      this.state = 'VICTORY';
      this.showScreen('screen-victory');
    }
  }

  formatTime(sec, showMs = false) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    if (showMs) {
      const cs = Math.floor((sec % 1) * 100);
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  updateHUD() {
    if (!this.level || !this.player) return;
    document.getElementById('hud-level').textContent = `${this.level.id} - ${this.level.name}`;
    document.getElementById('hud-health-fill').style.width = `${(this.player.health / this.player.maxHealth) * 100}%`;
    document.getElementById('hud-health-text').textContent = `${this.player.health}/${this.player.maxHealth}`;
    document.getElementById('hud-energy-fill').style.width = `${(this.energy / this.level.maxEnergy) * 100}%`;
    document.getElementById('hud-energy-text').textContent = `${Math.round(this.energy)}/${this.level.maxEnergy}`;

    const cdRatio = this.cooldown <= 0 ? 1 : 1 - this.cooldown / this.level.switchCooldown;
    document.getElementById('hud-cooldown-fill').style.width = `${cdRatio * 100}%`;
    document.getElementById('hud-cooldown-text').textContent = this.cooldown <= 0 ? 'READY' : `${this.cooldown.toFixed(1)}s`;

    document.getElementById('hud-objective').textContent = this.level.objective;
    document.getElementById('hud-timer').textContent = this.formatTime(
      this.levelTime,
      !!this.storage.getSettings().speedrunMode
    );
    document.getElementById('hud-score').textContent = this.score;
    document.getElementById('hud-crystals').textContent = `${this.crystalsCollected}/${this.level.crystals.length}`;
    document.querySelectorAll('.ability-slot').forEach((btn) => {
      const ab = btn.dataset.ability;
      if (ab) btn.classList.toggle('cooling', (this.abilities.cooldowns[ab] || 0) > 0);
    });
    const bossHud = document.getElementById('boss-hud');
    if (bossHud) {
      if (this.boss && !this.boss.defeated && this.state === 'PLAYING') {
        bossHud.classList.remove('hidden');
        document.getElementById('boss-hud-name').textContent = `${this.boss.name} (${this.boss.hp}/${this.boss.maxHp})`;
        document.getElementById('boss-hp-fill').style.width = `${(this.boss.hp / this.boss.maxHp) * 100}%`;
      } else {
        bossHud.classList.add('hidden');
      }
    }
  }

  updatePlaying(dt) {
    if (this.input.isPausePressed()) {
      this.pauseGame();
      return;
    }
    if (this.input.isRestartPressed()) {
      this.startLevel(this.currentLevelId);
      return;
    }

    this.levelTime += dt;
    if (this.activeMode === 'timeattack' && this.levelTime >= 45) {
      this.triggerFailure('Time Attack expired (45s limit).');
      return;
    }
    if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

    // Energy soft-lock protection: slow passive recovery up to switchCost
    if (this.energy < this.level.switchCost) {
      this.energy = Math.min(this.level.switchCost, this.energy + 4.5 * dt);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        document.getElementById('hud-toast')?.classList.add('hidden');
      }
    }

    // Update platforms
    for (const p of this.level.platforms) p.update(dt);

    // Update player
    this.player.update(dt, this.input, this.level, this.audio, this.particles);

    // Update shadows
    for (const s of this.level.shadows) {
      s.update(dt, this.level, this.player);
    }
    if (this.input.isCyclePressed()) {
      this.cycleShadowTarget();
    }
    if (this.input.isPinPressed() && this.selectedShadow && this.selectedShadow.mode !== 'lightCast') {
      this.selectedShadow.pinned = !this.selectedShadow.pinned;
      this.showToast(this.selectedShadow.pinned ? 'Shadow Pinned' : 'Shadow Unpinned', 1.1);
    }
    this.selectedShadow = this.findBestShadowTarget();

    // Handle Shadow Switch key / touch button
    if (this.input.isSwitchPressed()) {
      this.attemptShadowSwitch();
    }

    // Update push blocks (player can push horizontally, blocks obey gravity)
    if (this.level.blocks) {
      for (const blk of this.level.blocks) {
        blk.vx = 0;
        if (Math.abs(this.player.vx) > 10 && Math.abs(this.player.y + this.player.h - (blk.y + blk.h)) < 18) {
          const touchRight = Math.abs(this.player.x + this.player.w - blk.x) < 4 && this.player.vx > 0;
          const touchLeft = Math.abs(this.player.x - (blk.x + blk.w)) < 4 && this.player.vx < 0;
          if (touchRight) blk.vx = 115;
          else if (touchLeft) blk.vx = -115;
        }
        resolveEntityPhysics(blk, this.level, dt, { role: 'block' });
      }
    }

    // Update active Shadow Abilities & check ability hotkeys
    this.abilities.update(dt, this);
    const abilityPressed = this.input.getAbilityPressed();
    if (abilityPressed) {
      this.abilities.trigger(abilityPressed, this);
    }

    // Update plates, switches, lights, doors
    const allShadowsAndEchoes = [...this.level.shadows, ...this.abilities.getHelperShadows()];
    const triggerStates = {};
    for (const plate of this.level.plates) {
      const justPressed = plate.update(this.player, allShadowsAndEchoes, this.level.blocks || []);
      if (justPressed) this.audio.playDoor();
      else if (!plate.pressed && plate.wasPressed) this.audio.playPlateRelease();
      triggerStates[plate.id] = plate.pressed;
    }
    for (const sw of this.level.switches) {
      const toggled = sw.update(dt, this.player, allShadowsAndEchoes);
      if (toggled) {
        this.audio.playDoor();
        this.particles.emitWave(sw.x + sw.w / 2, sw.y + sw.h / 2, '#56e0ff', 65, 0.35);
      }
      triggerStates[sw.id] = sw.active;
    }
    for (const light of this.level.lights) {
      light.update(dt, triggerStates);
    }
    const doorBlockers = [this.player, ...this.level.shadows];
    for (const door of this.level.doors) {
      door.update(dt, triggerStates, doorBlockers);
    }
    this.level.exit.update(dt, triggerStates);

    // Hazards & Enemies
    for (const haz of this.level.hazards) {
      haz.update(dt, triggerStates);
      const hb = haz.getHitbox ? haz.getHitbox() : haz;
      if (hb && aabbOverlap(this.player, hb)) {
        const dir = Math.sign(this.player.x - haz.x) || -1;
        if (this.applyPlayerDamage(dir, 'Struck by an ancient trap.')) return;
      }
    }

    for (const enemy of this.level.enemies) {
      enemy.update(dt, this.player);
      if (!enemy.possessed && aabbOverlap(this.player, enemy)) {
        const dir = Math.sign(this.player.x - enemy.x) || -1;
        if (this.applyPlayerDamage(dir, 'Defeated by a Shadow Sentinel.')) return;
      }
    }

    if (this.boss && !this.boss.defeated) {
      this.boss.update(dt, this.player, this);
    }

    // Collectibles
    for (const c of this.level.crystals) {
      c.update(dt);
      if (!c.collected && aabbOverlap(this.player, c)) {
        c.collected = true;
        this.crystalsCollected++;
        this.score += 150;
        this.audio.playCrystal(this.crystalsCollected);
        this.particles.emit({ x: c.x + 10, y: c.y + 12, count: 14, color: '#ffd166' });
        this.spawnPopup(c.x + 10, c.y, '+150', '#ffd166');
      }
    }

    for (const orb of this.level.energyOrbs) {
      orb.update(dt);
      if (orb.available && aabbOverlap(this.player, orb)) {
        orb.consume();
        this.energy = Math.min(this.level.maxEnergy, this.energy + orb.amount);
        this.audio.playEnergyRecharge();
        this.particles.emit({ x: orb.x + 11, y: orb.y + 11, count: 14, color: '#9bc4e2' });
        this.spawnPopup(orb.x + 11, orb.y, `+${orb.amount} ENERGY`, '#9bc4e2');
      }
    }

    // Checkpoints
    for (const cp of this.level.checkpoints) {
      if (!cp.activated && aabbOverlap(this.player, cp)) {
        cp.activated = true;
        this.player.setSpawn(cp.x, cp.y - 6);
        this.audio.playCheckpoint();
        this.showToast('Checkpoint Activated', 1.5);
        this.spawnPopup(cp.x + 13, cp.y - 10, 'CHECKPOINT', '#70f8ba');
      }
    }

    // Fall into abyss
    if (this.player.y > this.level.height + 40) {
      this.player.health -= 1;
      this.audio.playDamage();
      this.addShake(0.6);
      this.vibrate(40);
      if (this.player.health <= 0) {
        this.triggerFailure('You fell into the shadow abyss.');
        return;
      }
      this.player.respawn();
      resolveDoorOverlap(this.player, this.level);
      this.recoverAllInvalidAnchors();
      for (const sw of this.level.switches) {
        sw.resetInteractionState();
      }
      this.energy = Math.max(this.energy, this.level.switchCost);
    }

    // Exit Portal (with smooth swirl-in pull animation)
    if (this.portalPullTimer > 0) {
      this.portalPullTimer -= dt;
      const ex = this.level.exit.x + this.level.exit.w / 2 - this.player.w / 2;
      const ey = this.level.exit.y + this.level.exit.h / 2 - this.player.h / 2;
      this.player.x += (ex - this.player.x) * Math.min(1, dt * 14);
      this.player.y += (ey - this.player.y) * Math.min(1, dt * 14);
      this.player.vx = 0;
      this.player.vy = 0;
      if (this.portalPullTimer <= 0) {
        this.completeLevel();
      }
      return;
    }
    if (this.level.exit.unlocked && aabbOverlap(this.player, this.level.exit)) {
      this.portalPullTimer = 0.32;
      this.particles.emitWave(
        this.level.exit.x + this.level.exit.w / 2,
        this.level.exit.y + this.level.exit.h / 2,
        '#9bc4e2',
        90,
        0.35
      );
      return;
    }

    // Camera smooth follow with look-ahead & switch snap
    const zoom = this.camera.zoom || 1;
    const worldViewW = this.viewW / zoom;
    const worldViewH = this.viewH / zoom;

    const targetLookAhead = this.player.facing * 65;
    this.camera.lookAheadX += (targetLookAhead - this.camera.lookAheadX) * Math.min(1, dt * 3.5);
    if (this.camera.snapBoostTimer > 0) {
      this.camera.snapBoostTimer = Math.max(0, this.camera.snapBoostTimer - dt);
    }

    const focusX = this.player.x + this.player.w / 2 + this.camera.lookAheadX;
    const focusY = this.player.y + this.player.h / 2;

    const targetCamX =
      worldViewW >= this.level.width
        ? (this.level.width - worldViewW) * 0.5
        : Math.max(0, Math.min(this.level.width - worldViewW, focusX - worldViewW * 0.45));
    const targetCamY =
      worldViewH >= this.level.height
        ? (this.level.height - worldViewH) * 0.5
        : Math.max(0, Math.min(this.level.height - worldViewH, focusY - worldViewH * 0.55));

    const camSpeed = this.camera.snapBoostTimer > 0 ? 15 : 7;
    this.camera.x += (targetCamX - this.camera.x) * Math.min(1, dt * camSpeed);
    this.camera.y += (targetCamY - this.camera.y) * Math.min(1, dt * camSpeed);

    // Ambient motes
    if (Math.random() < 0.25) {
      this.particles.emitAmbientMote(this.level.width, this.level.height);
    }
    this.particles.update(dt);
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life -= dt;
      pop.y -= 28 * dt;
      if (pop.life <= 0) this.popups.splice(i, 1);
    }
    this.updateHUD();
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;
    this.worldTime += dt;
    this.input.pollGamepad();

    if (this.state === 'PLAYING') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      } else {
        this.updatePlaying(dt);
      }
      if (this.shakeTrauma > 0) {
        this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.8);
      }
      if (this.state === 'PLAYING' && this.level) {
        const shakeMag = this.shakeTrauma * this.shakeTrauma * 10;
        const renderCam =
          shakeMag > 0.1
            ? {
                ...this.camera,
                x: this.camera.x + (Math.random() * 2 - 1) * shakeMag,
                y: this.camera.y + (Math.random() * 2 - 1) * shakeMag
              }
            : this.camera;
        this.renderer.renderWorld(
          this.ctx,
          {
            level: this.level,
            camera: renderCam,
            player: this.player,
            shadows: this.level.shadows,
            selectedShadow: this.selectedShadow,
            particles: this.particles,
            switchRange: this.level.switchRange,
            energy: this.energy,
            switchCost: this.level.switchCost,
            cooldown: this.cooldown,
            switchCooldown: this.level.switchCooldown,
            popups: this.popups,
            abilities: this.abilities,
            boss: this.boss,
            inputMode: this.input.lastInputMode,
            highContrast: !!this.storage.getSettings().highContrast
          },
          this.viewW,
          this.viewH,
          this.worldTime
        );
      }
    } else {
      // Animated ambient backdrop for menus
      this.renderer.drawBackground(this.ctx, 'ruins', { x: this.worldTime * 18, y: 0 }, this.viewW, this.viewH, this.worldTime);
      if (this.state === 'ENDING') {
        renderEndingCanvas(document.getElementById('ending-canvas'), this.worldTime);
      }
    }

    this.input.endFrame();
    requestAnimationFrame((t) => this.loop(t));
  }
}
