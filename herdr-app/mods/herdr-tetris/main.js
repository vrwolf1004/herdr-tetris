// herdr-app GUI for herdr-tetris: the same falling-block rules as src/game.py, drawn as a grid.
// Keys: ←/→ move, ↑ rotate, ↓ soft drop, space hard drop. Esc closes.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, props, closeOverlay } from "herdr";

const W = 10, H = 20;
const SHAPES = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
};
const COLORS = { I: "#38bdf8", O: "#facc15", T: "#a855f7", S: "#22c55e", Z: "#ef4444", J: "#3b82f6", L: "#f97316" };

const rotateCw = (m) => m.map((_, r) => m.map((row) => row[r]).reverse());
const cellsOf = (kind, m) => m.flatMap((row, r) => row.map((v, c) => (v ? [r, c] : null)).filter(Boolean));

function newGame() {
  const kinds = Object.keys(SHAPES);
  return {
    board: Array.from({ length: H }, () => Array(W).fill(null)),
    score: 0, lines: 0, over: false,
    next: kinds[Math.floor(Math.random() * kinds.length)],
    cur: null,
  };
}

export default class Tetris extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.g = newGame();
    this.spawn();
    cx.timer.every(500, (cx) => { this.step(); cx.notify(); });
  }

  spawn() {
    const g = this.g;
    const kind = g.next;
    const kinds = Object.keys(SHAPES);
    g.next = kinds[Math.floor(Math.random() * kinds.length)];
    const shape = SHAPES[kind];
    g.cur = { kind, shape, row: 0, col: Math.floor((W - shape[0].length) / 2) };
    if (this.collides(g.cur.shape, g.cur.row, g.cur.col)) g.over = true;
  }

  collides(shape, row, col) {
    return cellsOf(null, shape).some(([r, c]) => {
      const br = row + r, bc = col + c;
      return bc < 0 || bc >= W || br >= H || (br >= 0 && this.g.board[br][bc]);
    });
  }

  lock() {
    const { cur, board } = this.g;
    for (const [r, c] of cellsOf(null, cur.shape)) {
      if (cur.row + r >= 0) board[cur.row + r][cur.col + c] = cur.kind;
    }
    const kept = board.filter((row) => row.some((v) => !v));
    const cleared = H - kept.length;
    while (kept.length < H) kept.unshift(Array(W).fill(null));
    this.g.board = kept;
    this.g.lines += cleared;
    this.g.score += [0, 100, 300, 500, 800][cleared] ?? 800;
    this.spawn();
  }

  step() {
    if (this.g.over) return;
    const { cur } = this.g;
    if (!this.collides(cur.shape, cur.row + 1, cur.col)) cur.row += 1;
    else this.lock();
  }

  move(dc, dr = 0, cx) {
    if (this.g.over) return;
    const { cur } = this.g;
    if (!this.collides(cur.shape, cur.row + dr, cur.col + dc)) { cur.row += dr; cur.col += dc; }
    cx.notify();
  }

  rotate(cx) {
    if (this.g.over) return;
    const { cur } = this.g;
    const shape = rotateCw(cur.shape);
    if (!this.collides(shape, cur.row, cur.col)) cur.shape = shape;
    cx.notify();
  }

  drop(cx) {
    if (this.g.over) return;
    while (!this.collides(this.g.cur.shape, this.g.cur.row + 1, this.g.cur.col)) this.g.cur.row += 1;
    this.lock();
    cx.notify();
  }

  render(cx) {
    const t = theme();
    const g = this.g;
    const shown = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => g.board[r][c]));
    if (g.cur && !g.over) {
      for (const [r, c] of cellsOf(null, g.cur.shape)) {
        const br = g.cur.row + r, bc = g.cur.col + c;
        if (br >= 0 && br < H) shown[br][bc] = g.cur.kind;
      }
    }
    const stat = (label, value) => v_flex().gap(2)
      .child(div().text_size(10).text_color(t.dim).child(label))
      .child(div().text_size(16).font_semibold().text_color(t.foreground).child(String(value)));
    return v_flex()
      .id("herdr-tetris")
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape") return closeOverlay(props().overlay);
        if (e.key === "left") return this.move(-1, 0, cx);
        if (e.key === "right") return this.move(1, 0, cx);
        if (e.key === "down") return this.move(0, 1, cx);
        if (e.key === "up") return this.rotate(cx);
        if (e.key === "space") return this.drop(cx);
      })
      .size_full().min_h(0).p(14).gap(12).bg(t.popover).text_size(12)
      .child(h_flex().gap(20).items_end()
        .child(div().text_size(14).font_semibold().text_color(t.foreground).child("Tetris"))
        .child(stat("SCORE", g.score))
        .child(stat("LINES", g.lines))
        .child(v_flex().gap(2).child(div().text_size(10).text_color(t.dim).child("NEXT"))
          .child(div().size(14).rounded(3).bg(COLORS[g.next]))))
      .child(h_flex().gap(14).items_start()
        .child(v_flex().p(6).rounded(10).bg(t.raised).border(1).border_color(t.border).gap(2)
          .children(shown.map((row) => h_flex().gap(2).children(row.map((kind) =>
            div().size(16).rounded(3).bg(kind ? COLORS[kind] : t.background)
          )))))
        .child(v_flex().gap(8).text_size(11).text_color(t.dim)
          .child("← → move")
          .child("↑ rotate")
          .child("↓ soft drop")
          .child("space hard drop")
          .child("esc close")
          .child(div().mt(8).text_color(t.accent).font_semibold().child(g.over ? "GAME OVER" : ""))));
  }
}
