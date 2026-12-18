/**
 * ARES Circuit Puzzle Engine
 * - Exact directional bitmask (N=1, E=2, S=4, W=8)
 * - Guaranteed solvable spanning-tree generation from Power Source to all Devices
 * - Full BFS network traversal validating actual opposing edges (no fake connections)
 * - Detects exact active edges, invalid open edges, BFS distance for cascading energy flow
 */

const Puzzle = (() => {
  // 0 = North, 1 = East, 2 = South, 3 = West
  const DX = [0, 1, 0, -1];
  const DY = [-1, 0, 1, 0];

  const LEVEL_CONFIGS = {
    1: {
      id: 1,
      name: 'Basic Connection',
      tier: 'LEVEL 1',
      desc: 'Small grid, single target device, simple circuit paths.',
      size: 5,
      devices: 1,
      time: 90,
      blockerChance: 0.16
    },
    2: {
      id: 2,
      name: 'Network Challenge',
      tier: 'LEVEL 2',
      desc: 'Medium grid, multiple target devices, branching paths.',
      size: 6,
      devices: 2,
      time: 120,
      blockerChance: 0.2
    },
    3: {
      id: 3,
      name: 'System Overload',
      tier: 'LEVEL 3',
      desc: 'Larger grid, three devices, complex overload network.',
      size: 7,
      devices: 3,
      time: 150,
      blockerChance: 0.22
    }
  };

  function rotateMask(mask, steps) {
    const r = ((steps % 4) + 4) % 4;
    return ((mask << r) | (mask >> (4 - r))) & 0xF;
  }

  function countBits(mask) {
    let c = 0;
    for (let i = 0; i < 4; i++) if (mask & (1 << i)) c++;
    return c;
  }

  function maskToType(mask) {
    const c = countBits(mask);
    if (c === 1) return 'endpoint';
    if (c === 2) return (mask === 5 || mask === 10) ? 'straight' : 'corner';
    if (c === 3) return 't-junction';
    if (c === 4) return 'cross';
    return 'blocker';
  }

  function getRotatedMask(cell) {
    if (cell.isBlocker) return 0;
    return rotateMask(cell.baseMask, cell.rot);
  }

  function key(x, y) {
    return `${x},${y}`;
  }

  function getDir(x1, y1, x2, y2) {
    for (let d = 0; d < 4; d++) {
      if (x1 + DX[d] === x2 && y1 + DY[d] === y2) return d;
    }
    return -1;
  }

  function generate(levelId) {
    const cfg = LEVEL_CONFIGS[levelId] || LEVEL_CONFIGS[1];
    const N = cfg.size;

    const grid = Array.from({ length: N }, (_, y) =>
      Array.from({ length: N }, (_, x) => ({
        x,
        y,
        baseMask: 0,
        rot: 0,
        solutionRot: 0,
        rotatable: false,
        isSource: false,
        isDevice: false,
        isBlocker: true,
        isSolutionPath: false,
        powered: false,
        dist: 999,
        activeMask: 0,
        invalidMask: 0
      }))
    );

    // Place Power Source at bottom-left
    const source = { x: 0, y: N - 1 };
    const treeEdges = new Map();
    const treeCells = new Set();

    function addEdge(x1, y1, x2, y2) {
      const d = getDir(x1, y1, x2, y2);
      const od = (d + 2) % 4;
      if (!treeEdges.has(key(x1, y1))) treeEdges.set(key(x1, y1), new Set());
      if (!treeEdges.has(key(x2, y2))) treeEdges.set(key(x2, y2), new Set());
      treeEdges.get(key(x1, y1)).add(d);
      treeEdges.get(key(x2, y2)).add(od);
      treeCells.add(key(x1, y1));
      treeCells.add(key(x2, y2));
    }

    // Pick target devices far from source and separated from each other
    const candidates = [];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const dist = Math.abs(x - source.x) + Math.abs(y - source.y);
        if (dist >= Math.max(3, Math.floor(N * 0.65))) {
          candidates.push({ x, y, dist });
        }
      }
    }
    candidates.sort((a, b) => b.dist - a.dist + (Math.random() - 0.5) * 3);

    const devices = [];
    for (const c of candidates) {
      if (devices.length >= cfg.devices) break;
      const ok = devices.every(d => Math.abs(d.x - c.x) + Math.abs(d.y - c.y) >= 2);
      if (ok) devices.push({ x: c.x, y: c.y });
    }
    while (devices.length < cfg.devices) {
      const x = N - 1 - devices.length;
      const y = 0;
      if (!devices.some(d => d.x === x && d.y === y)) devices.push({ x, y });
    }

    treeCells.add(key(source.x, source.y));
    if (!treeEdges.has(key(source.x, source.y))) {
      treeEdges.set(key(source.x, source.y), new Set());
    }

    // Connect source to each device with BFS
    for (const target of devices) {
      const queue = [];
      const visited = new Map();
      for (const k of treeCells) {
        queue.push(k);
        visited.set(k, null);
      }

      let foundKey = null;
      while (queue.length > 0) {
        const cur = queue.shift();
        const [cx, cy] = cur.split(',').map(Number);
        if (cx === target.x && cy === target.y) {
          foundKey = cur;
          break;
        }
        const dirs = [0, 1, 2, 3].sort(() => Math.random() - 0.5);
        for (const d of dirs) {
          const nx = cx + DX[d];
          const ny = cy + DY[d];
          if (nx < 0 || nx >= N || ny < 0 || ny >= N) continue;
          const nk = key(nx, ny);
          if (visited.has(nk)) continue;
          // Do not pass through another device
          if (devices.some(dev => dev.x === nx && dev.y === ny && (nx !== target.x || ny !== target.y))) {
            continue;
          }
          visited.set(nk, cur);
          queue.push(nk);
        }
      }

      if (foundKey) {
        let cur = foundKey;
        const path = [];
        while (cur) {
          path.push(cur);
          cur = visited.get(cur);
        }
        path.reverse();
        for (let i = 0; i < path.length - 1; i++) {
          const [x1, y1] = path[i].split(',').map(Number);
          const [x2, y2] = path[i + 1].split(',').map(Number);
          addEdge(x1, y1, x2, y2);
        }
      }
    }

    // Configure tree cells with exact solution masks
    for (const k of treeCells) {
      const [x, y] = k.split(',').map(Number);
      const dirs = treeEdges.get(k) || new Set();
      let mask = 0;
      dirs.forEach(d => { mask |= (1 << d); });

      const cell = grid[y][x];
      cell.isBlocker = false;
      cell.isSolutionPath = true;
      cell.baseMask = mask;
      cell.solutionRot = 0;

      if (x === source.x && y === source.y) {
        cell.isSource = true;
      } else if (devices.some(d => d.x === x && d.y === y)) {
        cell.isDevice = true;
      }

      // Cross with 4 edges looks identical in any rotation -> non-rotatable
      if (mask === 15) {
        cell.rotatable = false;
        cell.rot = 0;
      } else {
        cell.rotatable = true;
        // Scramble so player must rotate it
        cell.rot = 1 + Math.floor(Math.random() * 3);
      }
    }

    // Fill off-tree cells with Blockers or Decoy rotatable tiles
    const decoyMasks = [5, 10, 3, 6, 12, 9, 7, 14, 13, 11];
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        if (treeCells.has(key(x, y))) continue;
        const cell = grid[y][x];
        if (Math.random() < cfg.blockerChance) {
          cell.isBlocker = true;
          cell.baseMask = 0;
          cell.rotatable = false;
          cell.rot = 0;
        } else {
          const dm = decoyMasks[Math.floor(Math.random() * decoyMasks.length)];
          cell.isBlocker = false;
          cell.isSolutionPath = false;
          cell.baseMask = dm;
          cell.rotatable = true;
          cell.solutionRot = 0;
          cell.rot = Math.floor(Math.random() * 4);
        }
      }
    }

    const puzzle = {
      levelId,
      config: cfg,
      size: N,
      grid,
      source,
      devices,
      moves: 0,
      hintsUsed: 0
    };

    // Guarantee puzzle is not solved at start
    let safety = 0;
    while (evaluate(puzzle).allPowered && safety < 12) {
      for (const row of puzzle.grid) {
        for (const cell of row) {
          if (cell.rotatable) cell.rot = (cell.rot + 1) % 4;
        }
      }
      safety++;
    }

    evaluate(puzzle);
    return puzzle;
  }

  /**
   * Real BFS from Power Source across opposing edges.
   * Determines:
   * - powered cells & their BFS distance (for cascading energy flow delay)
   * - exact activeMask per cell (only edges actually carrying power)
   * - invalidMask per cell (open outgoing edges from powered cell that don't match neighbor)
   */
  function evaluate(puzzle) {
    const { grid, size, source, devices } = puzzle;

    for (const row of grid) {
      for (const cell of row) {
        cell.powered = false;
        cell.dist = 999;
        cell.activeMask = 0;
        cell.invalidMask = 0;
      }
    }

    const srcCell = grid[source.y][source.x];
    srcCell.powered = true;
    srcCell.dist = 0;

    const queue = [srcCell];
    const visited = new Set([key(source.x, source.y)]);

    while (queue.length > 0) {
      const cur = queue.shift();
      const curMask = getRotatedMask(cur);

      for (let d = 0; d < 4; d++) {
        if (!(curMask & (1 << d))) continue;

        const nx = cur.x + DX[d];
        const ny = cur.y + DY[d];

        // Out of bounds or blocker -> invalid open edge on powered tile
        if (nx < 0 || nx >= size || ny < 0 || ny >= size) {
          cur.invalidMask |= (1 << d);
          continue;
        }

        const nb = grid[ny][nx];
        if (nb.isBlocker) {
          cur.invalidMask |= (1 << d);
          continue;
        }

        const opp = (d + 2) % 4;
        const nbMask = getRotatedMask(nb);

        if (nbMask & (1 << opp)) {
          // Real bidirectional connection!
          cur.activeMask |= (1 << d);
          nb.activeMask |= (1 << opp);

          const nk = key(nx, ny);
          if (!visited.has(nk)) {
            visited.add(nk);
            nb.powered = true;
            nb.dist = cur.dist + 1;
            queue.push(nb);
          }
        } else {
          // Powered tile points to neighbor, but neighbor doesn't face back -> invalid edge indicator
          cur.invalidMask |= (1 << d);
        }
      }
    }

    let poweredDevices = 0;
    for (const dev of devices) {
      if (grid[dev.y][dev.x].powered) poweredDevices++;
    }

    return {
      poweredCount: visited.size,
      poweredDevices,
      totalDevices: devices.length,
      allPowered: poweredDevices === devices.length,
      poweredSet: visited
    };
  }

  /**
   * Hint: finds a rotatable tile on the actual solution path that is misaligned
   * and rotates it one step (90° clockwise) toward solutionRot = 0.
   * Prioritizes source/unpowered solution tiles first.
   */
  function applyHint(puzzle) {
    const candidates = [];
    for (let y = 0; y < puzzle.size; y++) {
      for (let x = 0; x < puzzle.size; x++) {
        const cell = puzzle.grid[y][x];
        if (!cell.rotatable) continue;
        if (cell.isSolutionPath && cell.rot !== cell.solutionRot) {
          candidates.push(cell);
        }
      }
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      if (a.isSource !== b.isSource) return a.isSource ? -1 : 1;
      if (a.powered !== b.powered) return a.powered ? 1 : -1;
      return b.dist - a.dist;
    });

    const target = candidates[0];
    // Rotate 1 step clockwise toward 0 (solutionRot)
    target.rot = (target.rot + 1) % 4;
    return target;
  }

  return {
    LEVEL_CONFIGS,
    generate,
    evaluate,
    getRotatedMask,
    applyHint,
    rotateMask
  };
})();