const Scoring = (() => {
  const BASE_SCORES = { 1: 500, 2: 1000, 3: 1500 };

  function calculate({ levelId, timeLeft, totalTime, moves, hintsUsed }) {
    const base = BASE_SCORES[levelId] || 500;

    // Time bonus: up to 10 pts per remaining second
    const timeBonus = Math.max(0, Math.floor(timeLeft * 10));

    // Efficiency bonus: rewards par/smart moves
    const parMoves = levelId === 1 ? 8 : levelId === 2 ? 14 : 22;
    const effRaw = Math.max(0, (parMoves - moves) * 25 + 200);
    const hintPenalty = hintsUsed * 50;
    const efficiencyBonus = Math.max(0, effRaw - hintPenalty);

    const total = base + timeBonus + efficiencyBonus;

    // Rating calculation
    const maxPossible = base + Math.floor(totalTime * 10) + 200;
    const ratio = total / maxPossible;
    let rating = 'C';
    if (ratio >= 0.82) rating = 'S';
    else if (ratio >= 0.65) rating = 'A';
    else if (ratio >= 0.45) rating = 'B';

    return {
      base,
      timeBonus,
      efficiencyBonus,
      total,
      rating
    };
  }

  function formatTime(seconds) {
    const s = Math.max(0, Math.floor(seconds));
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  return {
    calculate,
    formatTime
  };
})();