const GameController = (() => {
  let currentPuzzle = null;
  let currentLevelId = 1;
  let timeLeftMs = 0;
  let totalTime = 0;
  let score = 0;
  let timerInterval = null;
  let lastTickTimestamp = 0;
  let isPaused = false;
  let isGameActive = false;
  let isCompleting = false;
  let toastTimeout = null;
  let completionTimeouts = [];

  // Spark Particle FX Canvas
  let fxCanvas = null;
  let fxCtx = null;
  let fxParticles = [];
  let fxRaf = null;

  // DOM Elements
  const elBoard = document.getElementById('board-grid');
  const elBoardFrame = document.getElementById('board-frame');
  const elTimer = document.getElementById('hud-timer');
  const elScore = document.getElementById('hud-score');
  const elMoves = document.getElementById('hud-moves');
  const elDevices = document.getElementById('hud-devices');
  const elLevelBadge = document.getElementById('hud-level-badge');
  const elObjective = document.getElementById('hud-objective');
  const elTimerPill = document.getElementById('timer-pill');
  const elToast = document.getElementById('game-toast');
  const elSuccessBanner = document.getElementById('success-banner');

  function showToast(msg, duration = 1800) {
    if (!elToast) return;
    elToast.textContent = msg;
    elToast.classList.add('show');
    clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => elToast.classList.remove('show'), duration);
  }

  function clearCompletionTimeouts() {
    completionTimeouts.forEach(id => clearTimeout(id));
    completionTimeouts = [];
  }

  /* ================= PARTICLE / SPARK FX ================= */
  function initFxCanvas() {
    fxCanvas = document.getElementById('board-fx');
    if (!fxCanvas) return;
    fxCtx = fxCanvas.getContext('2d');
    resizeFxCanvas();
  }

  function resizeFxCanvas() {
    if (!fxCanvas || !elBoardFrame) return;
    const rect = elBoardFrame.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    fxCanvas.width = rect.width * dpr;
    fxCanvas.height = rect.height * dpr;
    if (fxCtx) fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function spawnSparksAtTile(x, y, color = '#FFB04A', count = 8) {
    if (!fxCanvas || !currentPuzzle || !fxCtx) return;
    const rect = elBoardFrame.getBoundingClientRect();
    const padding = 14;
    const innerSize = Math.min(rect.width, rect.height) - padding * 2;
    const cellSize = innerSize / currentPuzzle.size;

    const cx = padding + (x + 0.5) * cellSize;
    const cy = padding + (y + 0.5) * cellSize;

    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 1.2 + Math.random() * 2.4;
      fxParticles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 2 + Math.random() * 2.2,
        life: 1,
        decay: 0.035 + Math.random() * 0.025,
        color
      });
    }
    startFxLoop();
  }

  function startFxLoop() {
    if (fxRaf || !fxCtx || !fxCanvas) return;

    function step() {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
      for (let i = fxParticles.length - 1; i >= 0; i--) {
        const p = fxParticles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= p.decay;

        if (p.life <= 0) {
          fxParticles.splice(i, 1);
          continue;
        }

        fxCtx.save();
        fxCtx.globalAlpha = Math.max(0, p.life);
        fxCtx.fillStyle = p.color;
        fxCtx.shadowBlur = 10;
        fxCtx.shadowColor = p.color;
        fxCtx.beginPath();
        fxCtx.arc(p.x, p.y, p.radius * p.life, 0, Math.PI * 2);
        fxCtx.fill();
        fxCtx.restore();
      }

      if (fxParticles.length > 0) {
        fxRaf = requestAnimationFrame(step);
      } else {
        fxRaf = null;
      }
    }

    fxRaf = requestAnimationFrame(step);
  }

  function clearFx() {
    fxParticles = [];
    if (fxRaf) {
      cancelAnimationFrame(fxRaf);
      fxRaf = null;
    }
    if (fxCtx && fxCanvas) {
      fxCtx.clearRect(0, 0, fxCanvas.width, fxCanvas.height);
    }
  }

  /* ================= SVG TILE RENDERING ================= */
  function buildTileSVG(cell) {
    const mask = cell.baseMask;
    const edgeDefs = [
      { dir: 0, x1: 50, y1: 50, x2: 50, y2: 0 },
      { dir: 1, x1: 50, y1: 50, x2: 100, y2: 50 },
      { dir: 2, x1: 50, y1: 50, x2: 50, y2: 100 },
      { dir: 3, x1: 50, y1: 50, x2: 0, y2: 50 }
    ];

    let edgesHTML = '';
    for (const e of edgeDefs) {
      if (mask & (1 << e.dir)) {
        const d = `M${e.x1} ${e.y1} L${e.x2} ${e.y2}`;
        const capX = e.x1 + (e.x2 - e.x1) * 0.82;
        const capY = e.y1 + (e.y2 - e.y1) * 0.82;
        const capX2 = e.x1 + (e.x2 - e.x1) * 0.96;
        const capY2 = e.y1 + (e.y2 - e.y1) * 0.96;

        edgesHTML += `
          <g class="edge-group" data-dir="${e.dir}">
            <path class="track-trench" d="${d}" />
            <path class="track-idle" d="${d}" />
            <path class="track-active" d="${d}" />
            <path class="track-flow" d="${d}" />
            <path class="invalid-cap" d="M${capX} ${capY} L${capX2} ${capY2}" />
          </g>
        `;
      }
    }

    let centerHTML = '';
    if (cell.isSource) {
      centerHTML = `<div class="center-core" title="Power Source"><span>⚡</span></div>`;
    } else if (cell.isDevice) {
      centerHTML = `
        <div class="center-core" title="Computer Device">
          <span class="device-icon">🖥️</span>
          <span class="device-status">OFF</span>
        </div>
      `;
    } else {
      centerHTML = `<div class="center-core"><span>●</span></div>`;
    }

    return `
      <div class="tile-plate"></div>
      <div class="tile-rotor" style="transform: rotate(${cell.rot * 90}deg)">
        <svg class="tile-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          ${edgesHTML}
        </svg>
      </div>
      <div class="tile-center">
        ${centerHTML}
      </div>
    `;
  }

  function renderBoard(puzzle) {
    clearFx();
    if (elSuccessBanner) elSuccessBanner.classList.add('hidden');
    resizeFxCanvas();

    elBoard.innerHTML = '';
    elBoard.style.gridTemplateColumns = `repeat(${puzzle.size}, 1fr)`;
    elBoard.style.gridTemplateRows = `repeat(${puzzle.size}, 1fr)`;

    for (let y = 0; y < puzzle.size; y++) {
      for (let x = 0; x < puzzle.size; x++) {
        const cell = puzzle.grid[y][x];
        const tileEl = document.createElement('div');
        tileEl.className = 'tile';
        tileEl.dataset.x = x;
        tileEl.dataset.y = y;

        if (cell.isBlocker) tileEl.classList.add('blocker');
        if (cell.isSource) tileEl.classList.add('source-tile');
        if (cell.isDevice) tileEl.classList.add('device-tile');

        tileEl.setAttribute('role', 'button');
        tileEl.setAttribute('tabindex', cell.rotatable ? '0' : '-1');
        tileEl.setAttribute('aria-label',
          cell.isBlocker ? `Blocker at ${x + 1}, ${y + 1}` :
          cell.isSource ? `Power Source at ${x + 1}, ${y + 1}` :
          cell.isDevice ? `Computer Device at ${x + 1}, ${y + 1}` :
          `Rotatable circuit tile at ${x + 1}, ${y + 1}`
        );

        tileEl.innerHTML = buildTileSVG(cell);

        tileEl.addEventListener('click', (e) => {
          handleTileRotate(x, y, e.shiftKey);
        });

        tileEl.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          handleTileRotate(x, y, true);
        });

        tileEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            handleTileRotate(x, y, e.shiftKey);
          }
        });

        elBoard.appendChild(tileEl);
      }
    }

    updateTileVisuals();
  }

  function updateTileVisuals() {
    if (!currentPuzzle) return { poweredDevices: 0, totalDevices: 0, allPowered: false, poweredCount: 0 };
    const state = Puzzle.evaluate(currentPuzzle);

    for (let y = 0; y < currentPuzzle.size; y++) {
      for (let x = 0; x < currentPuzzle.size; x++) {
        const cell = currentPuzzle.grid[y][x];
        const tileEl = elBoard.querySelector(`.tile[data-x="${x}"][data-y="${y}"]`);
        if (!tileEl) continue;

        const rotor = tileEl.querySelector('.tile-rotor');
        if (rotor) {
          rotor.style.transform = `rotate(${cell.rot * 90}deg)`;
        }

        tileEl.classList.toggle('powered', cell.powered);

        const edgeGroups = tileEl.querySelectorAll('.edge-group');
        edgeGroups.forEach(group => {
          const dir = Number(group.dataset.dir);
          const bit = 1 << dir;
          const isActive = cell.powered && (cell.activeMask & bit);
          const isInvalid = cell.powered && (cell.invalidMask & bit);

          group.classList.toggle('edge-active', Boolean(isActive));
          group.classList.toggle('edge-invalid', Boolean(isInvalid));

          group.style.setProperty('--flow-delay', String(cell.powered ? Math.min(cell.dist, 12) : 0));
        });

        if (cell.isDevice) {
          const statusEl = tileEl.querySelector('.device-status');
          if (statusEl) {
            statusEl.textContent = cell.powered ? 'ONLINE' : 'OFF';
          }
        }
      }
    }

    if (elDevices) elDevices.textContent = `${state.poweredDevices}/${state.totalDevices}`;
    return state;
  }

  function handleTileRotate(x, y, ccw = false) {
    if (!isGameActive || isPaused || isCompleting || !currentPuzzle) return;
    if (window.App && window.App.getState() !== 'PLAYING') return;

    const cell = currentPuzzle.grid[y][x];
    if (!cell.rotatable || cell.isBlocker) {
      SoundEngine.playButton();
      return;
    }

    const before = Puzzle.evaluate(currentPuzzle);

    cell.rot = ccw ? (cell.rot + 3) % 4 : (cell.rot + 1) % 4;
    currentPuzzle.moves++;
    if (elMoves) elMoves.textContent = currentPuzzle.moves;

    const tileEl = elBoard.querySelector(`.tile[data-x="${x}"][data-y="${y}"]`);
    if (tileEl) {
      tileEl.classList.remove('clicked');
      void tileEl.offsetWidth;
      tileEl.classList.add('clicked');
    }

    SoundEngine.playRotate();

    const after = updateTileVisuals();

    if (after.poweredCount > before.poweredCount) {
      SoundEngine.playConnect();
      spawnSparksAtTile(x, y, '#FFB04A', 7);
    }

    if (after.poweredDevices > before.poweredDevices) {
      SoundEngine.playDeviceActivate();
      spawnSparksAtTile(x, y, '#5BE3A0', 12);
      showToast(`⚡ Device Online (${after.poweredDevices}/${after.totalDevices})`);
    }

    const breakdown = Scoring.calculate({
      levelId: currentLevelId,
      timeLeft: Math.ceil(timeLeftMs / 1000),
      totalTime,
      moves: currentPuzzle.moves,
      hintsUsed: currentPuzzle.hintsUsed
    });
    score = breakdown.total;
    if (elScore) elScore.textContent = score;

    if (after.allPowered) {
      runCompletionSequence();
    }
  }

  /* ================= SEQUENTIAL COMPLETION ANIMATION ================= */
  function runCompletionSequence() {
    if (isCompleting) return;
    isCompleting = true;
    isGameActive = false;
    stopTimer();
    clearCompletionTimeouts();

    if (elSuccessBanner) elSuccessBanner.classList.remove('hidden');

    const sortedDevices = [...currentPuzzle.devices].sort((a, b) => {
      const da = currentPuzzle.grid[a.y][a.x].dist;
      const db = currentPuzzle.grid[b.y][b.x].dist;
      return da - db;
    });

    sortedDevices.forEach((dev, idx) => {
      const id = setTimeout(() => {
        spawnSparksAtTile(dev.x, dev.y, '#5BE3A0', 16);
        SoundEngine.playDeviceActivate();
      }, idx * 160);
      completionTimeouts.push(id);
    });

    spawnSparksAtTile(currentPuzzle.source.x, currentPuzzle.source.y, '#FFB04A', 16);

    // Show Mission Complete overlay promptly; buttons remain immediately clickable
    // while FX animation runs behind with pointer-events: none
    const showId = setTimeout(() => {
      if (!isGameActive && currentPuzzle) {
        SoundEngine.playVictory();
        showVictoryModal();
        isCompleting = false;
      }
    }, 650);
    completionTimeouts.push(showId);
  }

  function showVictoryModal() {
    const breakdown = Scoring.calculate({
      levelId: currentLevelId,
      timeLeft: Math.ceil(timeLeftMs / 1000),
      totalTime,
      moves: currentPuzzle.moves,
      hintsUsed: currentPuzzle.hintsUsed
    });

    const isNewBest = Storage.saveBestScore(currentLevelId, breakdown.total);

    document.getElementById('vic-rating').textContent = breakdown.rating;
    document.getElementById('vic-base').textContent = breakdown.base;
    document.getElementById('vic-time-bonus').textContent = `+${breakdown.timeBonus}`;
    document.getElementById('vic-eff-bonus').textContent = `+${breakdown.efficiencyBonus}`;
    document.getElementById('vic-total').textContent = breakdown.total;
    document.getElementById('vic-time').textContent = Scoring.formatTime(Math.ceil(timeLeftMs / 1000));
    document.getElementById('vic-moves').textContent = currentPuzzle.moves;

    const bestTag = document.getElementById('vic-best-tag');
    bestTag.classList.toggle('hidden', !isNewBest);

    const nextBtn = document.getElementById('btn-vic-next');
    const vicSubtitle = document.getElementById('vic-subtitle');

    if (currentLevelId < 3) {
      nextBtn.style.display = 'inline-flex';
      nextBtn.disabled = false;
      nextBtn.textContent = `NEXT MISSION (LV ${currentLevelId + 1})`;
      vicSubtitle.textContent = 'All laboratory devices powered online.';
    } else {
      // Final mission completed: show appropriate completion message instead of nonexistent level
      nextBtn.style.display = 'inline-flex';
      nextBtn.disabled = true;
      nextBtn.textContent = 'ALL 3 MISSIONS COMPLETE ✓';
      vicSubtitle.textContent = 'System Overload cleared! You restored the entire ARES laboratory network.';
    }

    window.App.openOverlay('victory');
  }

  /* ================= LEVEL LIFECYCLE & TIMER ================= */
  function startLevel(levelId) {
    cleanupSession();
    currentLevelId = Number(levelId) || 1;
    currentPuzzle = Puzzle.generate(currentLevelId);
    totalTime = currentPuzzle.config.time;
    timeLeftMs = totalTime * 1000;
    score = 0;
    isPaused = false;
    isGameActive = true;
    isCompleting = false;

    if (elLevelBadge) elLevelBadge.textContent = `LEVEL ${currentLevelId}`;
    if (elObjective) elObjective.textContent = `Power all ${currentPuzzle.devices.length} device(s)`;
    if (elTimer) elTimer.textContent = Scoring.formatTime(totalTime);
    if (elTimerPill) elTimerPill.classList.remove('warning');
    if (elScore) elScore.textContent = '0';
    if (elMoves) elMoves.textContent = '0';

    renderBoard(currentPuzzle);
    startTimer();
  }

  function startTimer() {
    stopTimer();
    lastTickTimestamp = Date.now();

    timerInterval = setInterval(() => {
      if (!isGameActive || isCompleting) return;
      if (window.App && window.App.getState() !== 'PLAYING') return;

      const now = Date.now();
      const delta = now - lastTickTimestamp;
      lastTickTimestamp = now;

      if (isPaused) return;

      timeLeftMs = Math.max(0, timeLeftMs - delta);
      const secondsLeft = Math.ceil(timeLeftMs / 1000);

      if (elTimer) elTimer.textContent = Scoring.formatTime(secondsLeft);
      if (elTimerPill) elTimerPill.classList.toggle('warning', secondsLeft <= 15);

      if (currentPuzzle) {
        const res = Scoring.calculate({
          levelId: currentLevelId,
          timeLeft: secondsLeft,
          totalTime,
          moves: currentPuzzle.moves,
          hintsUsed: currentPuzzle.hintsUsed
        });
        score = res.total;
        if (elScore) elScore.textContent = score;
      }

      if (timeLeftMs <= 0) {
        handleGameOver();
      }
    }, 120);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function cleanupSession() {
    stopTimer();
    clearCompletionTimeouts();
    clearFx();
    if (elSuccessBanner) elSuccessBanner.classList.add('hidden');
    if (elToast) elToast.classList.remove('show');
    isPaused = false;
    isGameActive = false;
    isCompleting = false;
  }

  function useHint() {
    if (!isGameActive || isPaused || isCompleting || !currentPuzzle) return;
    if (window.App && window.App.getState() !== 'PLAYING') return;

    const target = Puzzle.applyHint(currentPuzzle);
    if (!target) {
      showToast('All circuit paths aligned!');
      return;
    }

    currentPuzzle.hintsUsed++;
    currentPuzzle.moves++;
    if (elMoves) elMoves.textContent = currentPuzzle.moves;

    SoundEngine.playRotate();
    const tileEl = elBoard.querySelector(`.tile[data-x="${target.x}"][data-y="${target.y}"]`);
    if (tileEl) {
      tileEl.classList.add('hint-highlight');
      setTimeout(() => tileEl.classList.remove('hint-highlight'), 1600);
    }

    const after = updateTileVisuals();
    showToast('💡 Hint applied (-50 pts)');

    if (after.allPowered) {
      runCompletionSequence();
    }
  }

  function handleGameOver() {
    if (!isGameActive || isCompleting) return;
    isGameActive = false;
    stopTimer();
    SoundEngine.playGameOver();

    const ev = Puzzle.evaluate(currentPuzzle);
    const goScore = document.getElementById('go-score');
    const goDevices = document.getElementById('go-devices');
    if (goScore) goScore.textContent = score;
    if (goDevices) goDevices.textContent = `${ev.poweredDevices}/${ev.totalDevices}`;

    window.App.openOverlay('gameover');
  }

  function setPaused(paused) {
    if (!isGameActive || isCompleting) return;
    if (window.App && window.App.getState() !== 'PLAYING' && window.App.getState() !== 'PAUSED') return;

    isPaused = Boolean(paused);
    if (isPaused) {
      if (window.App) window.App.openOverlay('pause');
    } else {
      lastTickTimestamp = Date.now();
      if (window.App) {
        window.App.hideOverlays();
        window.App.setState('PLAYING');
      }
    }
  }

  function handleResize() {
    resizeFxCanvas();
  }

  window.addEventListener('resize', handleResize);
  document.addEventListener('DOMContentLoaded', initFxCanvas);

  return {
    startLevel,
    useHint,
    setPaused,
    stopTimer,
    cleanupSession,
    getCurrentLevelId: () => currentLevelId,
    isPaused: () => isPaused,
    hasProgress: () => Boolean(currentPuzzle && currentPuzzle.moves > 0 && isGameActive && !isCompleting)
  };
})();