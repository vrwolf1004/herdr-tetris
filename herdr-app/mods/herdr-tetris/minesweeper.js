// Minesweeper (port of src/minesweeper.py): arrows move the cursor, Enter reveals, F flags, R restarts.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

const ROWS = 21, COLS = 14, MINES = 40; // orca-tetris: 21x14, 40 mines
const NUM = ["", "#38bdf8", "#22c55e", "#ef4444", "#a855f7", "#f97316", "#14b8a6", "#e5e7eb", "#9ca3af"];

export class Minesweeper {
  constructor() { this.restart(); }

  restart() {
    this.mines = null;
    this.revealed = new Set();
    this.flags = new Set();
    this.cursor = [Math.floor(ROWS / 2), Math.floor(COLS / 2)];
    this.lost = false;
    this.started = null;
    this.ended = null;
  }

  neighbours(r, c) {
    const out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const nr = r + dr, nc = c + dc;
      if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) out.push([nr, nc]);
    }
    return out;
  }

  count(r, c) { return this.neighbours(r, c).filter(([nr, nc]) => this.mines.has(nr + "," + nc)).length; }

  status() {
    if (this.lost) return "lost";
    if (this.mines && this.revealed.size === ROWS * COLS - MINES) return "won";
    return "playing";
  }

  placeMines([fr, fc]) {
    const safe = new Set([fr + "," + fc, ...this.neighbours(fr, fc).map(([r, c]) => r + "," + c)]);
    const cand = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (!safe.has(r + "," + c)) cand.push(r + "," + c);
    for (let i = cand.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [cand[i], cand[j]] = [cand[j], cand[i]]; }
    this.mines = new Set(cand.slice(0, MINES));
  }

  reveal(r, c) {
    if (this.status() !== "playing" || this.flags.has(r + "," + c) || this.revealed.has(r + "," + c)) return;
    if (!this.mines) this.placeMines([r, c]);
    if (this.mines.has(r + "," + c)) {
      this.lost = true;
      this.revealed.add(r + "," + c);
      for (const k of this.mines) this.revealed.add(k);
      return;
    }
    const stack = [[r, c]];
    while (stack.length) {
      const [pr, pc] = stack.pop();
      const k = pr + "," + pc;
      if (this.revealed.has(k) || this.flags.has(k)) continue;
      this.revealed.add(k);
      if (this.count(pr, pc) === 0) for (const [nr, nc] of this.neighbours(pr, pc)) stack.push([nr, nc]);
    }
  }

  key(e) {
    const [r, c] = this.cursor;
    const moves = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    if (moves[e.key]) {
      const [dr, dc] = moves[e.key];
      this.cursor = [Math.min(ROWS - 1, Math.max(0, r + dr)), Math.min(COLS - 1, Math.max(0, c + dc))];
      return true;
    }
    if (e.key === "enter" || e.key === "space") { this.reveal(r, c); return true; }
    if (e.key === "f") {
      const k = r + "," + c;
      if (!this.revealed.has(k)) { if (this.flags.has(k)) this.flags.delete(k); else this.flags.add(k); }
      return true;
    }
    if (e.key === "r") { this.restart(); return true; }
    return false;
  }

  render(t) {
    const cell = 17, st = this.status();
    const rows = Array.from({ length: ROWS }, (_, r) => h_flex().children(Array.from({ length: COLS }, (_, c) => {
      const k = r + "," + c;
      const open = this.revealed.has(k);
      const cursor = this.cursor[0] === r && this.cursor[1] === c;
      let text = "", color = t.foreground, bg = t.surface;
      if (open && this.mines && this.mines.has(k)) { text = "✹"; color = t.blocked; bg = t.raised; }
      else if (open) { const n = this.count(r, c); text = n ? String(n) : ""; color = NUM[n] || t.dim; bg = t.raised; }
      else if (this.flags.has(k)) { text = "⚑"; color = t.blocked; }
      return div().w(cell).h(cell).m(1).rounded(4).flex().items_center().justify_center().bg(cursor ? t.accent + "55" : bg)
        .border(1).border_color(cursor ? t.accent : t.border).text_color(color).font_bold()
        .id(`mine-${r}-${c}`).on_click((_e, cx) => { this.cursor = [r, c]; this.reveal(r, c); cx.notify(); })
        .child(text);
    })));
    return v_flex().p(8).rounded(10).bg(t.raised).border(1).border_color(t.border).children(rows);
  }
}