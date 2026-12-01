// Ladder game (port of src/ladder.py): pick a start column, the path down the rungs is shown in yellow.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

const COLUMNS = 10, ROWS = 10; // orca-tetris: 10 columns, 10 rows
const PATH = "#facc15";

export class Ladder {
  constructor() { this.newLadder(); }

  newLadder() {
    this.rungs = Array.from({ length: ROWS }, () => {
      const row = Array(COLUMNS - 1).fill(false);
      for (let c = 0; c < COLUMNS - 1;) {
        if (Math.random() < 0.5) { row[c] = true; c += 2; } else c += 1;
      }
      return row;
    });
    this.selected = 0;
    this.path = null;
  }

  trace(start) {
    let col = start;
    const steps = [];
    for (const row of this.rungs) {
      const before = col;
      if (col < COLUMNS - 1 && row[col]) col += 1;
      else if (col > 0 && row[col - 1]) col -= 1;
      steps.push([before, col]);
    }
    return { end: col, steps };
  }

  // returns true when the key was used
  key(e, notify) {
    if (e.key === "left") { this.selected = Math.max(0, this.selected - 1); notify(); return true; }
    if (e.key === "right") { this.selected = Math.min(COLUMNS - 1, this.selected + 1); notify(); return true; }
    if (e.key === "enter" || e.key === "space") { this.path = this.trace(this.selected); notify(); return true; }
    if (e.key === "r") { this.newLadder(); notify(); return true; }
    return false;
  }

  render(t) {
    // Same geometry as orca-tetris drawLadder(): 35px rail spacing, 34px rung spacing, 52px top margin.
    const COL = 35, ROW = 34, TOP = 52, X0 = 16, W = 350;
    const bottom = TOP + this.rungs.length * ROW;
    const x = (c) => X0 + c * COL;
    const y = (r) => TOP + (r + 0.5) * ROW;
    const seg = (left, top, w, h, color) => div().absolute().left(left).top(top).w(w).h(h).bg(color);
    const trace = this.path;
    const end = trace ? trace.end : null;
    const kids = [];
    for (let c = 0; c < COLUMNS; c++) {
      kids.push(div().absolute().left(x(c) - 10).top(30).w(20).h(16).flex().items_center().justify_center().text_size(12)
        .text_color(c === this.selected ? t.accent : t.foreground).child(String(c + 1))
        .id("ladder-col-" + c).on_click((_e, cx) => { this.selected = c; cx.notify(); }));
      if (end !== null) kids.push(div().absolute().left(x(c) - 10).top(bottom + 8).w(20).h(16).flex().items_center().justify_center()
        .text_size(12).text_color(c === end ? t.accent : t.foreground).child(String(c + 1)));
      kids.push(seg(x(c) - 1.5, TOP, 3, bottom - TOP, t.dim));
    }
    this.rungs.forEach((row, r) => row.forEach((has, c) => { if (has) kids.push(seg(x(c), y(r) - 1.5, COL, 3, t.foreground)); }));
    if (trace) {
      const p = t.accent;
      kids.push(seg(x(this.selected) - 2, TOP, 4, y(0) - TOP, p));
      trace.steps.forEach(([before, after], r) => {
        const lo = Math.min(before, after), hi = Math.max(before, after);
        if (hi > lo) kids.push(seg(x(lo), y(r) - 2, x(hi) - x(lo), 4, p));
        const nextY = r + 1 < this.rungs.length ? y(r + 1) : bottom;
        kids.push(seg(x(after) - 2, y(r) - 2, 4, nextY - y(r) + 2, p));
      });
    }
    return v_flex().gap(6).items_center()
      .child(div().relative().w(W).h(bottom + 26).bg(t.surface).rounded(10).border(1).border_color(t.border).children(kids));
  }}