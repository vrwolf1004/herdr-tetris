// Snake game (port of src/snake.py): arrows turn, eat food, the snake speeds up as it grows.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

const FRUITS = ["🍎", "🍓", "🍊", "🍒", "🍉"];
const W = 30, H = 30, START = 3, FOOD = 10, BASE = 300, STEP = 10, MIN = 100; // 30 x 30 square grid, orca-tetris speeds

export class Snake {
  constructor() { this.restart(); }

  restart() {
    const r = Math.floor(H / 2), c = Math.floor(W / 2);
    this.body = Array.from({ length: START }, (_, i) => [r, c - i]);
    this.dir = [0, 1];
    this.next = [0, 1];
    this.score = 0;
    this.over = false;
    this.placeFood();
  }

  placeFood() {
    const taken = new Set(this.body.map(([r, c]) => r + "," + c));
    const free = [];
    for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) if (!taken.has(r + "," + c)) free.push([r, c]);
    this.food = free.length ? free[Math.floor(Math.random() * free.length)] : null;
    this.fruit = FRUITS[Math.floor(Math.random() * FRUITS.length)];
  }

  interval() { return Math.max(MIN, BASE - STEP * (this.score / FOOD)); }

  tick() {
    if (this.over) return;
    this.dir = this.next;
    const [hr, hc] = this.body[0];
    const head = [hr + this.dir[0], hc + this.dir[1]];
    const hitWall = head[0] < 0 || head[0] >= H || head[1] < 0 || head[1] >= W;
    const hitSelf = this.body.some(([r, c]) => r === head[0] && c === head[1]);
    if (hitWall || hitSelf) { this.over = true; return; }
    this.body.unshift(head);
    if (this.food && head[0] === this.food[0] && head[1] === this.food[1]) { this.score += FOOD; this.placeFood(); }
    else this.body.pop();
  }

  turn(d) {
    const [dr, dc] = this.dir;
    if (d[0] === -dr && d[1] === -dc) return; // no reversing into itself
    this.next = d;
  }

  key(e) {
    const map = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
    if (map[e.key]) { this.turn(map[e.key]); return true; }
    if (e.key === "enter" || e.key === "r") { this.restart(); return true; }
    return false;
  }

  render(t) {
    // Snake drawn as one connected body: rounded segments joined by bars, a head with eyes, and a round food dot.
    const C = 12, P = 12; // cell size and segment size
    const at = (r, c) => ({ left: c * C + (C - P) / 2, top: r * C + (C - P) / 2 });
    const kids = [];
    const body = this.body;
    const bodyColor = t.working, headColor = t.foreground;
    // connectors between neighbouring segments
    for (let i = 1; i < body.length; i++) {
      const [r0, c0] = body[i - 1], [r1, c1] = body[i];
      const x = Math.min(c0, c1) * C + (C - P) / 2 + (c0 !== c1 ? P / 2 : 0);
      const y = Math.min(r0, r1) * C + (C - P) / 2 + (r0 !== r1 ? P / 2 : 0);
      const w = c0 !== c1 ? C : P, h = r0 !== r1 ? C : P;
      kids.push(div().absolute().left(x).top(y).w(w).h(h).bg(bodyColor));
    }
    body.forEach(([r, c], i) => {

      const p = at(r, c);
      const isHead = i === 0;
      const seg = P, off = 0;


      kids.push(div().absolute().left(p.left).top(p.top).w(P).h(P).rounded(isHead ? 6 : 5).bg(isHead ? headColor : bodyColor));
      if (isHead) {
        const [dr, dc] = this.dir;
        // two eyes, placed toward the travel direction
        const ex = dc > 0 ? 7 : dc < 0 ? 1 : 3, ey = dr > 0 ? 7 : dr < 0 ? 1 : 3;
        kids.push(div().absolute().left(p.left + (dc !== 0 ? ex : 2)).top(p.top + (dr !== 0 ? ey : 2)).w(2).h(2).rounded(1).bg(t.background));
        kids.push(div().absolute().left(p.left + (dc !== 0 ? ex : 8)).top(p.top + (dr !== 0 ? 8 : ey)).w(2).h(2).rounded(1).bg(t.background));



      }
    });
    if (this.food) {
      const [fr, fc] = this.food;
      kids.push(div().absolute().left(fc * C - 2).top(fr * C - 2).w(C + 4).h(C + 4).flex().items_center().justify_center().text_size(C).child(this.fruit || "🍎"));
    }
    return div().relative().w(W * C).h(H * C).rounded(6).bg("#6b7280").children(kids);
  }
}