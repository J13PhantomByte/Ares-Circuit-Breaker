(() => {
  // Background Ambient Particles & Circuit Pattern Canvas
  const canvas = document.getElementById('bg-canvas');
  const ctx = canvas ? canvas.getContext('2d') : null;
  let particles = [];
  let width = 0, height = 0;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resizeCanvas() {
    if (!canvas || !ctx) return;
    width = canvas.width = window.innerWidth * window.devicePixelRatio;
    height = canvas.height = window.innerHeight * window.devicePixelRatio;
    canvas.style.width = `${window.innerWidth}px`;
    canvas.style.height = `${window.innerHeight}px`;
  }

  function initParticles() {
    const count = prefersReducedMotion ? 15 : 45;
    particles = Array.from({ length: count }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: (Math.random() * 2 + 0.8) * window.devicePixelRatio,
      vx: (Math.random() - 0.5) * 0.35 * window.devicePixelRatio,
      vy: (Math.random() - 0.5) * 0.35 * window.devicePixelRatio,
      alpha: Math.random() * 0.5 + 0.15,
      color: Math.random() > 0.45 ? '#FF922E' : '#45B8FF'
    }));
  }

  function drawBackground() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, width, height);

    const grad = ctx.createRadialGradient(
      width * 0.5, height * 0.45, 20,
      width * 0.5, height * 0.45, Math.max(width, height) * 0.7
    );
    grad.addColorStop(0, 'rgba(20, 34, 68, 0.55)');
    grad.addColorStop(0.55, 'rgba(8, 11, 25, 0.92)');
    grad.addColorStop(1, '#080B19');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    const step = 64 * window.devicePixelRatio;
    ctx.strokeStyle = 'rgba(69, 184, 255, 0.045)';
    ctx.lineWidth = 1 * window.devicePixelRatio;
    ctx.beginPath();
    for (let x = 0; x < width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let y = 0; y < height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    for (const p of particles) {
      if (!prefersReducedMotion) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.shadowBlur = 10 * window.devicePixelRatio;
      ctx.shadowColor = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    requestAnimationFrame(drawBackground);
  }

  /* ================= CENTRALIZED STATE MACHINE ================= */
  const STATES = {
    MENU: 'MENU',
    TUTORIAL: 'TUTORIAL',
    LEVEL_SELECT: 'LEVEL_SELECT',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    VICTORY: 'VICTORY',
    GAME_OVER: 'GAME_OVER'
  };

  let currentState = STATES.MENU;
  let transitionLock = false;
  let pendingConfirmAction = null;

  function byId(id) {
    return document.getElementById(id);
  }

  function safeBind(id, event, handler) {
    const el = byId(id);
    if (!el) {
      console.warn(`[ARES] Missing element #${id} for event ${event}`);
      return;
    }
    el.addEventListener(event, handler);
  }

  const screens = {
    menu: byId('screen-menu'),
    howto: byId('screen-howto'),
    levels: byId('screen-levels'),
    game: byId('screen-game')
  };

  const overlays = {
    pause: byId('overlay-pause'),
    victory: byId('overlay-victory'),
    gameover: byId('overlay-gameover'),
    confirm: byId('overlay-confirm'),
    leaderboard: byId('overlay-leaderboard')
  };

  function hideOverlays() {
    Object.values(overlays).forEach(o => {
      if (o) o.classList.add('hidden');
    });
  }

  function openOverlay(name) {
    hideOverlays();
    const target = overlays[name];
    if (target) {
      target.classList.remove('hidden');
    }
    // Focus first interactive button inside overlay for keyboard accessibility
    if (target) {
      const firstBtn = target.querySelector('button:not(:disabled)');
      if (firstBtn && typeof firstBtn.focus === 'function') {
        setTimeout(() => firstBtn.focus({ preventScroll: true }), 30);
      }
    }
  }

  function openConfirm(title, desc, onConfirm) {
    pendingConfirmAction = onConfirm;
    const titleEl = byId('confirm-title');
    const descEl = byId('confirm-desc');
    if (titleEl) titleEl.textContent = title;
    if (descEl) descEl.textContent = desc;
    openOverlay('confirm');
  }

  function refreshMenuStats() {
    const best = Storage.getOverallBest();
    const cleared = Storage.getClearedCount();
    const bestEl = byId('menu-best-score');
    const clearedEl = byId('menu-cleared-count');
    if (bestEl) bestEl.textContent = `${best} pts`;
    if (clearedEl) clearedEl.textContent = `${cleared} / 3`;
  }

  function renderLeaderboard() {
    const list = byId('leaderboard-list');
    if (!list) return;
    const scores = Storage.loadBestScores();
    list.innerHTML = '';

    [1, 2, 3].forEach(id => {
      const cfg = Puzzle.LEVEL_CONFIGS[id];
      const val = scores[id] || 0;
      const row = document.createElement('div');
      row.className = 'score-row';
      row.innerHTML = `
        <span>Level ${id} — ${cfg.name}</span>
        <strong class="${val > 0 ? 'orange' : ''}">${val > 0 ? `${val} pts` : 'Not Cleared'}</strong>
      `;
      list.appendChild(row);
    });

    const totalRow = document.createElement('div');
    totalRow.className = 'score-row total';
    totalRow.innerHTML = `
      <span>TOTAL BEST SCORE</span>
      <strong class="green">${Storage.getOverallBest()} pts</strong>
    `;
    list.appendChild(totalRow);
  }

  function renderLevelCards() {
    const container = byId('level-cards');
    if (!container) return;
    const bestScores = Storage.loadBestScores();
    container.innerHTML = '';

    [1, 2, 3].forEach(id => {
      const cfg = Puzzle.LEVEL_CONFIGS[id];
      const best = bestScores[id] || 0;

      const card = document.createElement('article');
      card.className = `level-card tier-${id}`;
      card.setAttribute('tabindex', '0');
      card.setAttribute('role', 'button');
      card.innerHTML = `
        <span class="level-tier-tag">${cfg.tier}</span>
        <h3>${cfg.name}</h3>
        <div class="level-specs">
          <span class="spec-chip">${cfg.size}×${cfg.size} Grid</span>
          <span class="spec-chip">${cfg.devices} Device${cfg.devices > 1 ? 's' : ''}</span>
          <span class="spec-chip">${cfg.time}s Limit</span>
        </div>
        <p class="subtitle" style="margin-bottom:14px;">${cfg.desc}</p>
        <div class="level-card-footer">
          <span class="level-best">${best > 0 ? `★ Best: ${best}` : 'Not Cleared'}</span>
          <span class="level-play-hint">DEPLOY →</span>
        </div>
      `;

      const launch = (e) => {
        if (e) e.preventDefault();
        if (transitionLock) return;
        SoundEngine.playButton();
        startMission(id);
      };

      card.addEventListener('click', launch);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          launch();
        }
      });

      container.appendChild(card);
    });
  }

  /**
   * Centralized State Transition
   */
  function setState(nextState) {
    currentState = nextState;

    if (nextState === STATES.MENU) {
      GameController.cleanupSession();
      hideOverlays();
      showScreenOnly('menu');
      refreshMenuStats();
    } else if (nextState === STATES.TUTORIAL) {
      GameController.cleanupSession();
      hideOverlays();
      showScreenOnly('howto');
    } else if (nextState === STATES.LEVEL_SELECT) {
      GameController.cleanupSession();
      hideOverlays();
      showScreenOnly('levels');
      renderLevelCards();
    } else if (nextState === STATES.PLAYING) {
      hideOverlays();
      showScreenOnly('game');
    } else if (nextState === STATES.PAUSED) {
      openOverlay('pause');
    } else if (nextState === STATES.VICTORY) {
      openOverlay('victory');
    } else if (nextState === STATES.GAME_OVER) {
      openOverlay('gameover');
    }
  }

  function showScreenOnly(name) {
    Object.values(screens).forEach(s => {
      if (s) s.classList.remove('active');
    });
    if (screens[name]) screens[name].classList.add('active');
  }

  function startMission(levelId) {
    setState(STATES.PLAYING);
    GameController.startLevel(levelId);
  }

  function restartCurrentMission() {
    const lv = GameController.getCurrentLevelId();
    setState(STATES.PLAYING);
    GameController.startLevel(lv);
  }

  function requestResetCurrentMission() {
    if (GameController.hasProgress()) {
      openConfirm(
        'RESET MISSION?',
        'Current circuit progress on this mission will be lost.',
        () => {
          restartCurrentMission();
        }
      );
    } else {
      restartCurrentMission();
    }
  }

  function requestExitToMenu() {
    if (GameController.hasProgress()) {
      openConfirm(
        'RETURN TO MAIN MENU?',
        'Current mission progress will be lost.',
        () => {
          setState(STATES.MENU);
        }
      );
    } else {
      setState(STATES.MENU);
    }
  }

  /* ================= EVENT BINDINGS ================= */
  let eventsBound = false;

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    // ----- Main Menu -----
    safeBind('btn-sound-menu', 'click', () => {
      SoundEngine.toggle();
      SoundEngine.playButton();
    });

    safeBind('btn-fullscreen', 'click', () => {
      SoundEngine.playButton();
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    });

    safeBind('btn-play', 'click', () => {
      if (transitionLock) return;
      SoundEngine.playButton();
      setState(STATES.LEVEL_SELECT);
    });

    safeBind('btn-howto', 'click', () => {
      if (transitionLock) return;
      SoundEngine.playButton();
      setState(STATES.TUTORIAL);
    });

    safeBind('best-score-strip', 'click', () => {
      SoundEngine.playButton();
      renderLeaderboard();
      openOverlay('leaderboard');
    });

    safeBind('btn-leaderboard-close', 'click', () => {
      SoundEngine.playButton();
      hideOverlays();
    });

    document.querySelectorAll('[data-back="menu"]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (transitionLock) return;
        SoundEngine.playButton();
        setState(STATES.MENU);
      });
    });

    safeBind('btn-howto-start', 'click', () => {
      if (transitionLock) return;
      SoundEngine.playButton();
      setState(STATES.LEVEL_SELECT);
    });

    // ----- Gameplay Controls -----
    safeBind('btn-hint', 'click', () => {
      GameController.useHint();
    });

    safeBind('btn-restart', 'click', () => {
      SoundEngine.playButton();
      requestResetCurrentMission();
    });

    safeBind('btn-pause', 'click', () => {
      SoundEngine.playButton();
      GameController.setPaused(true);
      if (currentState === STATES.PLAYING) currentState = STATES.PAUSED;
    });

    safeBind('btn-pause-bottom', 'click', () => {
      SoundEngine.playButton();
      GameController.setPaused(true);
      if (currentState === STATES.PLAYING) currentState = STATES.PAUSED;
    });

    safeBind('btn-game-menu', 'click', () => {
      SoundEngine.playButton();
      requestExitToMenu();
    });

    // ----- Pause Overlay -----
    safeBind('btn-resume', 'click', () => {
      SoundEngine.playButton();
      GameController.setPaused(false);
    });

    safeBind('btn-pause-restart', 'click', () => {
      SoundEngine.playButton();
      restartCurrentMission();
    });

    safeBind('btn-pause-exit', 'click', () => {
      SoundEngine.playButton();
      setState(STATES.MENU);
    });

    // ----- Victory / Mission Complete Overlay -----
    safeBind('btn-vic-next', 'click', (e) => {
      e.preventDefault();
      if (transitionLock) return;
      const cur = GameController.getCurrentLevelId();
      if (cur >= 3) {
        setState(STATES.LEVEL_SELECT);
        return;
      }
      SoundEngine.playButton();
      transitionLock = true;
      setTimeout(() => { transitionLock = false; }, 120);
      startMission(cur + 1);
    });

    safeBind('btn-vic-replay', 'click', (e) => {
      e.preventDefault();
      if (transitionLock) return;
      SoundEngine.playButton();
      transitionLock = true;
      setTimeout(() => { transitionLock = false; }, 120);
      restartCurrentMission();
    });

    safeBind('btn-vic-menu', 'click', (e) => {
      e.preventDefault();
      if (transitionLock) return;
      SoundEngine.playButton();
      transitionLock = true;
      setTimeout(() => { transitionLock = false; }, 120);
      setState(STATES.MENU);
    });

    // ----- Game Over Overlay -----
    safeBind('btn-go-retry', 'click', (e) => {
      e.preventDefault();
      if (transitionLock) return;
      SoundEngine.playButton();
      transitionLock = true;
      setTimeout(() => { transitionLock = false; }, 120);
      restartCurrentMission();
    });

    safeBind('btn-go-menu', 'click', (e) => {
      e.preventDefault();
      if (transitionLock) return;
      SoundEngine.playButton();
      transitionLock = true;
      setTimeout(() => { transitionLock = false; }, 120);
      setState(STATES.MENU);
    });

    // ----- Confirm Overlay -----
    safeBind('btn-confirm-yes', 'click', () => {
      SoundEngine.playButton();
      const action = pendingConfirmAction;
      pendingConfirmAction = null;
      hideOverlays();
      if (typeof action === 'function') action();
    });

    safeBind('btn-confirm-no', 'click', () => {
      SoundEngine.playButton();
      pendingConfirmAction = null;
      hideOverlays();
      if (currentState === STATES.PAUSED) {
        openOverlay('pause');
      }
    });

    // ----- Keyboard Shortcuts (Escape) -----
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!overlays.confirm?.classList.contains('hidden')) {
          byId('btn-confirm-no')?.click();
          return;
        }
        if (!overlays.leaderboard?.classList.contains('hidden')) {
          byId('btn-leaderboard-close')?.click();
          return;
        }
        if (currentState === STATES.PLAYING) {
          GameController.setPaused(true);
          currentState = STATES.PAUSED;
        } else if (currentState === STATES.PAUSED) {
          GameController.setPaused(false);
        }
      }
    });

    window.addEventListener('resize', () => {
      resizeCanvas();
      initParticles();
    });
  }

  /* ================= BOOT ================= */
  function init() {
    SoundEngine.init();
    resizeCanvas();
    initParticles();
    drawBackground();
    bindEvents();
    refreshMenuStats();
  }

  window.App = {
    STATES,
    setState,
    openOverlay,
    hideOverlays,
    getState: () => currentState
  };

  document.addEventListener('DOMContentLoaded', init);
})();