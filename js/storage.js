const Storage = (() => {
  const KEY_BEST = 'ares_circuit_breaker_best_v1';
  const KEY_SETTINGS = 'ares_circuit_breaker_settings_v1';

  function loadBestScores() {
    try {
      const raw = localStorage.getItem(KEY_BEST);
      return raw ? JSON.parse(raw) : { 1: 0, 2: 0, 3: 0 };
    } catch {
      return { 1: 0, 2: 0, 3: 0 };
    }
  }

  function saveBestScore(levelId, score) {
    const data = loadBestScores();
    const prev = data[levelId] || 0;
    const isNewBest = score > prev;
    if (isNewBest) {
      data[levelId] = score;
      try {
        localStorage.setItem(KEY_BEST, JSON.stringify(data));
      } catch {}
    }
    return isNewBest;
  }

  function getOverallBest() {
    const data = loadBestScores();
    return Math.max(data[1] || 0, data[2] || 0, data[3] || 0);
  }

  function getClearedCount() {
    const data = loadBestScores();
    return [1, 2, 3].filter(id => (data[id] || 0) > 0).length;
  }

  function loadSettings() {
    try {
      const raw = localStorage.getItem(KEY_SETTINGS);
      return raw ? JSON.parse(raw) : { sound: true };
    } catch {
      return { sound: true };
    }
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(KEY_SETTINGS, JSON.stringify(settings));
    } catch {}
  }

  return {
    loadBestScores,
    saveBestScore,
    getOverallBest,
    getClearedCount,
    loadSettings,
    saveSettings
  };
})();