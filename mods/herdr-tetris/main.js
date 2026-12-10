// herdr-app GUI for herdr-tetris. Opens on a fake system monitor (like src/monitor.py).
// Game keys: ←/→ move, ↑ rotate, ↓ soft drop, space hard drop. Monitor: type a command (status, logs, clear, game).
// Ctrl+H opens the help window; Esc closes it.

import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { exec, theme, props, openOverlay, shared, setShared } from "herdr";
import * as core from "./core.js";
import { W, H, SHAPES, cellsOf, newGame } from "./core.js";
import { Ladder } from "./ladder.js";
import { Snake } from "./snake.js";
import { Minesweeper } from "./minesweeper.js";

const COLORS = { I: "#38bdf8", O: "#facc15", T: "#a855f7", S: "#22c55e", Z: "#ef4444", J: "#3b82f6", L: "#f97316" };

// Fake dashboard data (names and wording follow src/monitor.py).
const TITLE = "SYSTEM MONITOR", HOST = "ops-node-07", REGION = "ap-northeast-2", VERSION = "4.2.1";
const SERVICES = ["gateway", "auth-api", "orders-db", "cache-redis", "queue-worker", "edge-proxy"];
const THIS_PC = "this-pc";
const LOG_TEMPLATES = [
  ["http.server", "{s} request completed status={code} latency={ms}ms"],
  ["queue.consumer", "{s} queue depth={n} consumer lag within limits"],
  ["db.pool", "{s} slow query detected duration={ms}ms"],
  ["scheduler", "{s} retry scheduled backoff={n}s"],
  ["config.loader", "{s} configuration reloaded revision={n}"],
];
const LOG_CODES = [200, 200, 200, 201, 304, 404, 500];
const HELP = ["F1  monitor / game", "1-4  tetris, ladder, snake, minesweeper", "Ctrl+H  this help (Esc closes it)", "Ctrl+Q  quit (asks first)", "", "monitor commands", "status  services and this PC", "logs    recent log lines", "clear   clear output", "game    switch to the game"];

const fmtDur = (sec) => { const s = Math.floor(sec); const h = Math.floor(s / 3600), mi = Math.floor((s % 3600) / 60), se = s % 60; return [h, mi, se].map((v) => String(v).padStart(2, "0")).join(":"); };
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function newMonitor() {
  const metrics = {};
  for (const name of [...SERVICES, THIS_PC]) metrics[name] = { cpu: rnd(10, 60), mem: rnd(20, 70), p95: rnd(40, 300), rps: rnd(20, 400) };
  return { metrics, totals: [], logs: [], input: "", output: [], started: Date.now() };
}

// The window is the monitor's size or the game's size; F1 and the game commands reopen it at the other one.
// Opening the same key replaces the open window in place, so the size changes without moving it.
const MONITOR_SIZE = { width: 600, height: 420 }; // 360 cut off the command line at the bottom
const GAME_SIZE = { width: 560, height: 600 };
const SCREEN_KEY = "herdr-tetris.screen"; // the screen to show (shared: survives the reopen)
const LAST_GAME_KEY = "herdr-tetris.lastGame"; // the game F1 returns to
const PENDING_KEY = "herdr-tetris.pending"; // the screen F1 asks the new window to show, read once by init
const DOCK_KEY = "mod-open:herdr-tetris"; // dock-grid's shared id of the window it opened (its key: mod-win:herdr-tetris:<session>)
let herdrSession = null; // herdr-app's start time, the <session> part of dock-grid's key
const readSession = async () => {
  const r = await exec("powershell", ["-NoProfile", "-Command", "(Get-Process herdr-app | Select-Object -First 1).StartTime.Ticks"], { timeout: 15000 }).catch(() => ({ stdout: "" }));
  return r.stdout.trim() || null;
};
// Reopen the window at the screen's size. A window opened from the dock keeps dock-grid's key, so the new one
// replaces it (one window, not two), and dock-grid's saved id is pointed at the new window.
const reopenAt = (screen) => {
  const size = screen === "monitor" ? MONITOR_SIZE : GAME_SIZE;
  const self = (props() || {}).overlay;
  const fromDock = self != null && shared(DOCK_KEY) === self && herdrSession != null;
  const key = fromDock ? `mod-win:herdr-tetris:${herdrSession}` : "herdr-tetris";
  // props are remembered per window key, so a dock or palette open can get an old screen back: the screen goes
  // through shared state instead, and init reads it once.
  setShared(PENDING_KEY, screen);
  const id = openOverlay({ mod: "herdr-tetris", kind: "window", key, width: size.width, height: size.height, props: { screen } });
  if (fromDock) setShared(DOCK_KEY, id);
};

const askClose = () => openOverlay({ mod: "confirm", kind: "dialog", props: { title: "Close this window?", detail: "Enter closes it. Esc keeps it open.", command: { name: "overlay.close", args: { id: props().overlay } } } });

export default class HerdrTetris extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    // Only a window reopened by F1 (reopenAt) has a pending screen; dock, palette and mod.open start on the monitor.
    const pending = shared(PENDING_KEY);
    setShared(PENDING_KEY, null);
    // Only F1 (reopenAt) passes a screen; any other open (dock, palette, mod.open) starts on the monitor.
    this.screen = pending ?? "monitor"; // "monitor" | "tetris" | "ladder" | "snake" | "minesweeper"
    this.lastGame = shared(LAST_GAME_KEY) ?? "tetris";
    this.helpOpen = false; // Ctrl+H 도움말 창. Esc 로만 닫는다
    this.ladder = new Ladder();
    this.snake = new Snake();
    this.mine = new Minesweeper();
    this.snakeAcc = 0;
    this.g = newGame();
    this.m = newMonitor();
    this.spawn();
    this.m.logs.push(this.logLine());
    cx.timer.every(500, (cx) => { if (this.screen === "tetris") this.step(); cx.notify(); });
    cx.timer.every(50, (cx) => { if (this.screen === "snake" && !this.snake.over) { this.snakeAcc += 50; if (this.snakeAcc >= this.snake.interval()) { this.snakeAcc = 0; this.snake.tick(); cx.notify(); } } });
    cx.timer.every(600, (cx) => { this.tickMonitor(); cx.notify(); });
    this.readSystem(cx);
    cx.spawn(async () => { this.handle.focus(); }); // so F1 reaches this window; focus can't move during render
    cx.spawn(async () => {
      if (herdrSession == null) herdrSession = await readSession();
    });
cx.timer.every(3000, (cx) => { this.readSystem(cx); });
  }

  // ---- monitor ----
  logLine() {
    const [module, template] = LOG_TEMPLATES[rnd(0, LOG_TEMPLATES.length - 1)];
    const code = LOG_CODES[rnd(0, LOG_CODES.length - 1)];
    const ms = rnd(3, 900);
    const text = template.replace("{s}", SERVICES[rnd(0, SERVICES.length - 1)]).replace("{code}", code).replace("{ms}", ms).replace("{n}", rnd(1, 99));
    const level = code === 500 ? "error" : code === 404 || ms > 700 ? "warn" : "info";
    return { time: new Date().toLocaleTimeString(), level, module, text };
  }

  // Real CPU load and memory use of this PC (Windows), read every 3 s without a window.
  readSystem(cx) {
    const script = "$c = (Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average; $o = Get-CimInstance Win32_OperatingSystem; $m = [math]::Round(100 * ($o.TotalVisibleMemorySize - $o.FreePhysicalMemory) / $o.TotalVisibleMemorySize); Write-Output (\"$([math]::Round($c)),$m\")";
    cx.spawn(async (cx) => {
      const r = await exec("powershell", ["-NoProfile", "-NonInteractive", "-Command", script], { timeout: 15000 }).catch(() => null);
      const [c, mem] = ((r && r.stdout) || "").trim().split(",").map(Number);
      if (Number.isFinite(c) && Number.isFinite(mem)) { this.m.metrics[THIS_PC].cpu = c; this.m.metrics[THIS_PC].mem = mem; cx.notify(); }
    });
  }

  tickMonitor() {
    const m = this.m;
    for (const name of Object.keys(m.metrics)) {
      const x = m.metrics[name];
      x.cpu = clamp(x.cpu + rnd(-9, 9), 2, 98);
      x.mem = clamp(x.mem + rnd(-2, 2), 10, 95);
      x.p95 = clamp(x.p95 + rnd(-30, 30), 15, 900);
      x.rps = Math.max(0, x.rps + rnd(-40, 40));
    }
    m.totals.push(SERVICES.reduce((sum, n) => sum + m.metrics[n].rps, 0));
    if (m.totals.length > 60) m.totals.shift();
    m.logs.push(this.logLine());
    if (m.logs.length > 50) m.logs.shift();
  }

  submit(cx) {
    const line = this.m.input.trim();
    this.m.input = "";
    if (!line) return;
    this.m.output.push("$ " + line);
    const name = line.split(/\s+/)[0];
    if (name === "game") { this.go("tetris", cx); return; }
    if (name === "ladder") { this.go("ladder", cx); return; }
    if (name === "snake") { this.go("snake", cx); return; }
    if (name === "minesweeper" || name === "mine") { this.go("minesweeper", cx); return; }
    if (name === "status") SERVICES.concat([THIS_PC]).forEach((n) => {
      const x = this.m.metrics[n];
      this.m.output.push(`${n.padEnd(14)} cpu ${Math.round(x.cpu)}%  mem ${Math.round(x.mem)}%  p95 ${x.p95}ms  rps ${x.rps}`);
    });
    else if (name === "logs") this.m.logs.slice(-8).forEach((l) => this.m.output.push(`${l.time} ${l.level.toUpperCase()} ${l.module} ${l.text}`));
    else if (name === "clear") this.m.output = [];
    else this.m.output.push(`command not found: ${name}`);
    this.m.output = this.m.output.slice(-50);
  }

  
  lvColor(t, percent) {
    return percent >= 80 ? t.blocked : percent >= 50 ? t.working : t.done;
  }

  bar(percent, cells = 12) {
    const n = Math.round((clamp(percent, 0, 100) / 100) * cells);
    return "█".repeat(n) + "░".repeat(cells - n);
  }

  go(screen, cx) {
    const sizeChanges = (screen === "monitor") !== (this.screen === "monitor");
    if (screen !== "monitor") { this.lastGame = screen; setShared(LAST_GAME_KEY, screen); }
    setShared(SCREEN_KEY, screen);
    this.screen = screen;
    if (sizeChanges) return reopenAt(screen); // the window is replaced at the other size
    cx.notify();
  }

  renderScreen(t) {
    // Layout shared by all games: title, score line, game box (350x418), control hints.
    const title = { tetris: "Tetris", ladder: "Ladder", snake: "Snake", minesweeper: "Minesweeper" }[this.screen];
    let score, box, keys;
    if (this.screen === "ladder") {
      const p = this.ladder.path;
      score = `selected ${this.ladder.selected + 1}` + (p ? `   ends at ${p.end + 1}` : "");
      box = this.ladder.render(t);
      keys = "← → pick column   Enter trace   R new ladder   F1 monitor";
    } else if (this.screen === "snake") {
      const s = this.snake;
      score = `score ${s.score}   length ${s.body.length}` + (s.over ? "   GAME OVER" : "");
      box = this.snake.render(t);
      keys = "arrows turn   Enter / R restart   F1 monitor";
    } else if (this.screen === "minesweeper") {
      const m = this.mine, st = m.status();
      score = `mines ${40 - m.flags.size}` + (st === "lost" ? "   BOOM" : st === "won" ? "   CLEARED" : "");
      box = this.mine.render(t);
      keys = "arrows move   Enter reveal   F flag   R restart   F1 monitor";
    } else {
      const g = this.g;
      score = `score ${g.score}   lines ${g.lines}` + (g.over ? "   GAME OVER" : "");
      box = this.renderGame(t);
      keys = "← → move   ↑ rotate   ↓ soft drop   space drop   F1 monitor";
    }
    const boxW = this.screen === "snake" ? 380 : 350, boxH = this.screen === "snake" ? 380 : 418; // snake: bigger square box for the 30x30 board
    return v_flex().gap(8).flex_1().min_h(0).items_center()
      .child(div().text_size(16).font_semibold().text_color(t.foreground).child(title))
      .child(div().text_size(12).text_color(t.accent).child(score))
      .child(div().w(boxW).h(boxH).flex_none().flex().items_center().justify_center().child(box))
      .child(div().text_size(11).text_color(t.dim).child(keys));
  }
  renderMonitor(t) {
    const m = this.m;
    const uptime = (Date.now() - m.started) / 1000;
    const clock = new Date().toTimeString().slice(0, 8);
    const row = (name) => {
      const x = m.metrics[name];
      return h_flex().gap(10).items_center()
        .child(div().w(110).text_color(t.foreground).child(name))
        .child(div().w(150).font_family("JetBrains Mono").text_color(name === THIS_PC ? this.lvColor(t, x.cpu) : t.accent).child(this.bar(x.cpu)))
        .child(div().w(50).text_size(11).text_color(name === THIS_PC ? this.lvColor(t, x.cpu) : t.foreground).child(`${Math.round(x.cpu)}%`))
        .child(div().w(70).text_size(11).text_color(name === THIS_PC ? this.lvColor(t, x.mem) : t.foreground).child(`mem ${Math.round(x.mem)}%`))
        .child(div().w(70).text_size(11).text_color(t.dim).child(`p95 ${x.p95}ms`))
        .child(div().text_size(11).text_color(t.dim).child(`rps ${x.rps}`));
    };
    const levelColor = (level) => (level === "error" ? t.blocked : level === "warn" ? t.accent : t.dim);
    return v_flex().gap(10).flex_1().min_h(0)
      .child(h_flex().gap(10).items_center().justify_between()
        .child(h_flex().gap(10).items_center()
          .child(div().text_color(t.foreground).font_bold().child(TITLE))
          .child(div().text_size(11).text_color(t.dim).child(`host ${HOST}  region ${REGION}  v${VERSION}`)))
        .child(h_flex().gap(10).items_center()
          .child(div().text_size(11).text_color(t.dim).font_family("JetBrains Mono").child(`${clock}  UP ${fmtDur(uptime)} `))
          .child(div().id("herdr-tetris-close").w(24).h(24).rounded(8).flex().items_center().justify_center()
            .text_color(t.dim).text_size(14).on_click((_e, cx) => askClose()).child("✕"))))
      .child(v_flex().gap(6).p(10).rounded(10).bg(t.raised).border(1).border_color(t.border)
        .children([...SERVICES, THIS_PC].map(row)))
      .child(v_flex().gap(2).p(10).rounded(10).bg(t.raised).border(1).border_color(t.border).font_family("JetBrains Mono").text_size(11)
        .children(m.logs.slice(-4).map((l) => div().text_color(levelColor(l.level)).truncate()
          .child(`${l.time} ${l.level.toUpperCase().padEnd(5)} ${l.module} ${l.text}`))))
      .child(div().text_size(11).text_color(t.dim).font_family("JetBrains Mono").truncate()
      .child(v_flex().gap(2).h(74).flex_none().p(10).rounded(10).bg(t.surface).border(1).border_color(t.border).font_family("JetBrains Mono").text_size(11).overflow_y_scroll()
        .children(m.output.length ? m.output.slice(-3).map((l) => div().text_color(t.muted).truncate().child(l)) : [div().text_color(t.dim).child("type a command and press Enter; Ctrl+H for help")]))
      .child(h_flex().gap(6).items_center().px(10).h(30).rounded(8).bg(t.raised).border(1).border_color(t.border).font_family("JetBrains Mono")
        .child(div().text_color(t.accent).child("$"))
        .child(div().flex_1().truncate().text_color(t.foreground).child(m.input + "▌")))
        .child(` ${HOST} | ${REGION} | v${VERSION} | up ${fmtDur(uptime)} | ${SERVICES.length} services | ${m.logs.length} events`));
  }

  // ---- game ----
  spawn() { core.spawn(this.g); }

  step() { core.step(this.g); }

  move(dc, dr, cx) {
    if (this.g.over) return;
    core.move(this.g, dc, dr);
    cx.notify();
  }

  rotate(cx) {
    if (this.g.over) return;
    core.rotate(this.g);
    cx.notify();
  }

  drop(cx) {
    if (this.g.over) return;
    core.drop(this.g);
    cx.notify();
  }

  renderGame(t) {
    const g = this.g;
    const shown = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => g.board[r][c]));
    if (g.cur && !g.over) {
      for (const [r, c] of cellsOf(g.cur.shape)) {
        const br = g.cur.row + r, bc = g.cur.col + c;
        if (br >= 0 && br < H) shown[br][bc] = g.cur.kind;
      }
    }
    // Board plus NEXT preview only; title, score and controls are drawn by renderScreen.
    return h_flex().gap(14).items_start()
      .child(v_flex().p(6).rounded(10).bg(t.raised).border(1).border_color(t.border).gap(2)
        .children(shown.map((row) => h_flex().gap(2).children(row.map((kind) =>
          div().size(16).rounded(3).bg(kind ? COLORS[kind] : t.background))))))
      .child(v_flex().gap(4).items_center()
        .child(div().text_size(10).text_color(t.dim).child("NEXT"))
        .child(v_flex().p(8).rounded(8).bg(t.surface).border(1).border_color(t.border).gap(2)
          .children(Array.from({ length: 4 }, (_, r) => h_flex().gap(2).children(Array.from({ length: 4 }, (_, c) => {
            const shape = SHAPES[g.next];
            const on = r < shape.length && c < shape[0].length && shape[r][c];
            return div().size(12).rounded(2).bg(on ? COLORS[g.next] : "#00000000");
          }))))));
  }

  // Ctrl+H 도움말: 화면 위에 덮는 창. 닫기는 Esc 뿐이다.
  renderHelp(t) {
    return div().id("herdr-tetris-help").absolute().inset_0().bg("#00000080")
      .child(v_flex().absolute().top(24).left(24).right(24).p(14).gap(8).rounded(12).bg(t.popover).border(1).border_color(t.border).shadow_md()
        .child(div().text_size(14).font_semibold().text_color(t.foreground).child("Help"))
        .children(HELP.map((line) => div().text_size(12).text_color(t.muted).font_family("JetBrains Mono").child(line || " "))));
  }

  render(cx) {
    const size = this.screen === "monitor" ? MONITOR_SIZE : GAME_SIZE;
    const t = theme();
    return v_flex()
      .id("herdr-tetris").relative()
      .track_focus(this.handle)
      .on_mouse_down("left", () => this.handle.focus()) // a window takes the keyboard only when the mod asks for it
      .on_key_down((e, cx) => {
        if (e.keystroke === "ctrl-q") return askClose();
        if (this.helpOpen) { if (e.key === "escape") { this.helpOpen = false; cx.notify(); } return; }
        if (e.keystroke === "ctrl-h") { this.helpOpen = true; return cx.notify(); }
        if (e.key === "f1") return this.go(this.screen === "monitor" ? this.lastGame : "monitor", cx);
        if (this.screen === "monitor") {
          if (e.key === "enter") return this.submit(cx);
          if (e.key === "backspace") { this.m.input = this.m.input.slice(0, -1); return cx.notify(); }
          if (e.key.length === 1 && !e.modifiers.control && !e.modifiers.alt && this.m.input.length < 80) { this.m.input += e.key; return cx.notify(); }
          return;
        }
        const digit = { "1": "tetris", "2": "ladder", "3": "snake", "4": "minesweeper" }[e.key];
        if (digit) return this.go(digit, cx);
        if (this.screen === "tetris") {
          if (e.key === "left") return this.move(-1, 0, cx);
          if (e.key === "right") return this.move(1, 0, cx);
          if (e.key === "down") return this.move(0, 1, cx);
          if (e.key === "up") return this.rotate(cx);
          if (e.key === "space") return this.drop(cx);
          return;
        }
        if (this.screen === "ladder") return this.ladder.key(e, () => cx.notify()) && cx.notify();
        if (this.screen === "snake") return this.snake.key(e) && cx.notify();
        if (this.screen === "minesweeper") return this.mine.key(e) && cx.notify();
      })      .w(size.width).h(size.height).min_h(0).p(14).gap(12).bg(t.popover).text_size(12) // fixed size: the window's natural size follows it
      .child(this.screen === "monitor" ? this.renderMonitor(t) : this.renderScreen(t))
      .children(this.helpOpen ? [this.renderHelp(t)] : []);
  }
}
