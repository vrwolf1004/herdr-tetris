// Pure game rules for herdr-tetris: board shapes, rotation, collision, locking, line clears and scoring for Tetris,
// plus the rung and path rules of Ladder, the free-cell choice of Snake and the mine layout of Minesweeper.
// No herdr and no drawing here: the GUI modules (main.js, ladder.js, snake.js, minesweeper.js) import this file and
// keep the screen, the keys and the timers. Only Math.random is used for randomness, as before.

// ---------------------------------------------------------------- Tetris
export const W = 12, H = 20; // board 12 columns x 20 rows
export const SHAPES = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
};
export const LINE_SCORES = [0, 100, 300, 500, 800]; // points for 0..4 lines at once; 800 is used for more

export const rotateCw = (m) => m.map((_, r) => m.map((row) => row[r]).reverse());
export const cellsOf = (m) => m.flatMap((row, r) => row.map((v, c) => (v ? [r, c] : null)).filter(Boolean));

const randomKind = () => {
  const kinds = Object.keys(SHAPES);
  return kinds[Math.floor(Math.random() * kinds.length)];
};

export function newGame() {
  return {
    board: Array.from({ length: H }, () => Array(W).fill(null)),
    score: 0, lines: 0, over: false,
    next: randomKind(),
    cur: null,
  };
}

export function collides(board, shape, row, col) {
  return cellsOf(shape).some(([r, c]) => {
    const br = row + r, bc = col + c;
    return bc < 0 || bc >= W || br >= H || (br >= 0 && board[br][bc]);
  });
}

export function spawn(g) {
  const kind = g.next;
  g.next = randomKind();
  const shape = SHAPES[kind];
  g.cur = { kind, shape, row: 0, col: Math.floor((W - shape[0].length) / 2) };
  if (collides(g.board, g.cur.shape, g.cur.row, g.cur.col)) g.over = true;
}

export function lock(g) {
  const { cur } = g;
  const board = g.board;
  for (const [r, c] of cellsOf(cur.shape)) if (cur.row + r >= 0) board[cur.row + r][cur.col + c] = cur.kind;
  const kept = board.filter((row) => row.some((v) => !v));
  const cleared = H - kept.length;
  while (kept.length < H) kept.unshift(Array(W).fill(null));
  g.board = kept;
  g.lines += cleared;
  g.score += LINE_SCORES[cleared] ?? 800;
  spawn(g);
}

export function step(g) {
  if (g.over) return;
  const { cur } = g;
  if (!collides(g.board, cur.shape, cur.row + 1, cur.col)) cur.row += 1;
  else lock(g);
}

export function move(g, dc, dr) {
  const { cur } = g;
  if (!collides(g.board, cur.shape, cur.row + dr, cur.col + dc)) { cur.row += dr; cur.col += dc; }
}

export function rotate(g) {
  const shape = rotateCw(g.cur.shape);
  if (!collides(g.board, shape, g.cur.row, g.cur.col)) g.cur.shape = shape;
}

export function drop(g) {
  while (!collides(g.board, g.cur.shape, g.cur.row + 1, g.cur.col)) g.cur.row += 1;
  lock(g);
}

// ---------------------------------------------------------------- Ladder
// rungs[row][col] is true when a rung joins column col and col + 1 in that row.
export function makeRungs(columns, rows) {
  return Array.from({ length: rows }, () => {
    const row = Array(columns - 1).fill(false);
    for (let c = 0; c < columns - 1;) {
      if (Math.random() < 0.5) { row[c] = true; c += 2; } else c += 1;
    }
    return row;
  });
}

export function tracePath(rungs, columns, start) {
  let col = start;
  const steps = [];
  for (const row of rungs) {
    const before = col;
    if (col < columns - 1 && row[col]) col += 1;
    else if (col > 0 && row[col - 1]) col -= 1;
    steps.push([before, col]);
  }
  return { end: col, steps };
}

// ---------------------------------------------------------------- Snake
// A random cell of the cols x rows grid that the snake body does not cover, or null when the grid is full.
export function randomFreeCell(body, cols, rows) {
  const taken = new Set(body.map(([r, c]) => r + "," + c));
  const free = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!taken.has(r + "," + c)) free.push([r, c]);
  return free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

// ---------------------------------------------------------------- Minesweeper
export function neighbours(r, c, rows, cols) {
  const out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const nr = r + dr, nc = c + dc;
    if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) out.push([nr, nc]);
  }
  return out;
}

// Mines for a rows x cols board, never on the first cell opened or its neighbours. Returns a Set of "r,c" keys.
export function pickMines(rows, cols, mineCount, [fr, fc]) {
  const safe = new Set([fr + "," + fc, ...neighbours(fr, fc, rows, cols).map(([r, c]) => r + "," + c)]);
  const cand = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!safe.has(r + "," + c)) cand.push(r + "," + c);
  for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
  return new Set(cand.slice(0, mineCount));
}
