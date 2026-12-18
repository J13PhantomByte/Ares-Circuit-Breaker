const SoundEngine = (() => {
  let ctx = null;
  let enabled = true;

  function init() {
    const settings = Storage.loadSettings();
    enabled = settings.sound !== false;
    updateUI();
  }

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function setEnabled(val) {
    enabled = val;
    Storage.saveSettings({ sound: enabled });
    updateUI();
  }

  function toggle() {
    setEnabled(!enabled);
    if (enabled) playButton();
  }

  function isEnabled() {
    return enabled;
  }

  function updateUI() {
    const icon = document.querySelector('#btn-sound-menu .sound-icon');
    if (icon) icon.textContent = enabled ? '🔊' : '🔇';
  }

  function tone(freq, dur, type = 'sine', gainVal = 0.12, delay = 0, slideTo = null) {
    const c = ensureContext();
    if (!c) return;

    const osc = c.createOscillator();
    const gain = c.createGain();
    const now = c.currentTime + delay;

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    osc.connect(gain);
    gain.connect(c.destination);

    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function playRotate() {
    tone(420, 0.065, 'triangle', 0.14, 0, 620);
    tone(820, 0.04, 'sine', 0.06, 0.01);
  }

  function playConnect() {
    tone(523.25, 0.11, 'sine', 0.13, 0, 783.99);
    tone(659.25, 0.12, 'triangle', 0.09, 0.04, 1046.5);
  }

  function playDeviceActivate() {
    tone(587.33, 0.12, 'triangle', 0.14, 0);
    tone(880, 0.16, 'sine', 0.14, 0.08);
    tone(1174.66, 0.22, 'sine', 0.12, 0.16);
  }

  function playButton() {
    tone(540, 0.05, 'sine', 0.08, 0, 660);
  }

  function playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => {
      tone(n, 0.28, 'triangle', 0.14, i * 0.09);
      tone(n * 1.5, 0.22, 'sine', 0.07, i * 0.09 + 0.03);
    });
  }

  function playGameOver() {
    tone(330, 0.25, 'sawtooth', 0.1, 0, 220);
    tone(220, 0.35, 'triangle', 0.12, 0.18, 130);
  }

  return {
    init,
    toggle,
    isEnabled,
    setEnabled,
    playRotate,
    playConnect,
    playDeviceActivate,
    playButton,
    playVictory,
    playGameOver
  };
})();