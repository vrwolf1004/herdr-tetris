# herdr-tetris

Open the palette and run `herdr-tetris: open` to see a fake system monitor, and switch to four small terminal-style games: Tetris, Ladder, Snake and Minesweeper. The monitor is made up, except the CPU and memory of this PC, which are read from Windows. The games keep their state while the window is open and nothing is saved.

![herdr-tetris](preview.png)

## What you see

A draggable window. The monitor is 440 px wide and 420 px high; a game is 560 px wide and 600 px high. F1 and the game commands change the size by reopening the window at the same place (the same key), and the current screen and the last game are kept in the shared state, so they survive the reopen.

- **Monitor** (the first screen): a title "SYSTEM MONITOR" with a fake host, region and version; below it one row per service (`gateway`, `auth-api`, `orders-db`, `cache-redis`, `queue-worker`, `edge-proxy`) plus `this-pc`, each with CPU, memory, p95 latency and requests per second; a throughput chart; a log stream; a result area and a `$ ` command line.
- **Game** (after `F1` or `game`): the board of the last game you played, with its score, and a line of key hints at the bottom.
- **Help window** (`Ctrl+H`): a panel over the window listing the keys.

## How it behaves

- **Opening**: the monitor starts. The fake metrics move a little every half second, and the PC row reads real CPU and memory every 3 seconds.
- **`F1`**: switches between the monitor and the last game you played (Tetris at first).
- **`1` to `4`** (on a game screen): switch to Tetris, Ladder, Snake or Minesweeper.
- **Monitor command line**: type a command and press Enter. `status` prints a line per service, `logs` prints the last 8 log lines, `clear` empties the result area, `game` switches to the game screen, and `ladder`, `snake`, `minesweeper` (or `mine`) switch to that game. Any other word prints `command not found: <word>`.
- **Tetris keys**: ←/→ move, ↑ rotate, ↓ soft drop, Space hard drop. When the board is full the score line shows `GAME OVER`, and the piece stops; this window has no restart key for Tetris.
- **Ladder keys**: ←/→ pick a column, Enter traces the path, R makes a new ladder.
- **Snake keys**: arrows turn, Enter or R restarts.
- **Minesweeper keys**: arrows move the cursor, Enter reveals, F flags, R restarts.
- **Ctrl+H**: opens the help window. **Esc** closes the help window, and Esc does nothing else.
- **Ctrl+Q or the ✕ button**: asks `Close this window?`. Enter closes the window; Esc keeps it open.

## Built from

- **mod.json**: `place: "none"`, `overlay: { kind: "window", key: "herdr-tetris", width: 560, height: 420 }`, one palette entry: title `herdr-tetris: open`, command `mod.open`, args `{ "name": "herdr-tetris" }`.
- **main.js** imports: `View`, `div` from `gpui-kit`; `v_flex`, `h_flex` from `gpui-base`; `exec`, `theme`, `props`, `openOverlay` from `herdr`. It imports `core.js` (the Tetris rules: shapes, rotation, collision, line clears and score) and the games `ladder.js`, `snake.js`, `minesweeper.js`.
- **Data**: the monitor is generated inside the window. Only the PC row uses `exec("powershell", …)` (Windows `Get-CimInstance`).
- **Close and help**: `askClose()` opens the same confirm dialog from Ctrl+Q and from ✕. `keystroke` is the whole chord, as defined by `KeyEvent` in `gpui-kit.d.ts`.
- **Art**: no images; all shapes are `div()` with rounded corners and borders from `theme()`.

## Watch out

- **This window is not the terminal game.** `herdr-tetris` also has a terminal version (`src/extend/tetris.py`, started from the dock). The two share the idea but not the code, so a fix in one is not in the other.
- **CPU and memory are Windows only.** On other systems the PC row keeps its fake numbers.
- **No install needed beyond the mod.** The window runs PowerShell only for the PC row; it does not need the plugin repo to open.
- **Keys depend on the focus.** The window handles keys only when it has focus; click inside it first.
- **Build check**: `herdr-app check <mod folder>` must pass before the mod is used.

## Done when

- `herdr-app check mods/herdr-tetris` passes.
- `herdr-tetris: open` opens the window, which can be dragged.
- `F1` switches to the game and back; `1` to `4` switch games.
- The monitor commands `status`, `logs`, `clear` and `game` work.
- `Ctrl+H` opens help and `Esc` closes it.
- Ctrl+Q and ✕ both ask `Close this window?`; Enter closes, Esc keeps it open.
