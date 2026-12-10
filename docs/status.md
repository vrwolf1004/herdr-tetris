# Status

[**English**](status.md) | [한국어](status.ko.md)

## Status

**In progress.** The game and the herdr plugin work in unit tests. Several parts are not yet checked in a real terminal or in herdr (see [Unverified items](#unverified-items)).

## Features

Each feature cites the code that implements it. Line numbers are for the files as they are now.

### Screens

- The game starts on the monitor screen. `run` sets `in_monitor = True` (`src/extend/tetris.py`).
- The monitor is a fake dashboard in English. The header and footer show host, region, version, and uptime. Services show bars, sparklines, and latency that keep moving. A dot chart shows throughput, and a white and gray log stream shows level, module, and message. The colors are only white and gray. It ends with a result area and a `$ ` command line (`src/extend/monitor.py` render, `src/extend/monitor.py` header, `src/extend/monitor.py` footer). The monitor has no hint line. The switch key is listed on the game screen (`toggle_hint` in `src/locales/*.json`).
- `Ctrl+T` switches between the monitor and the game on either screen. It arrives as `\x14` and is mapped to `switch` (`src/extend/tetris.py`). The switch is handled in `play` (`src/extend/tetris.py`).
- While the monitor is shown, the game is frozen: gravity does not run and game keys are not applied (`src/extend/tetris.py`).

### Command line

- On the monitor, typed characters go to the command line, not to the game (`src/extend/tetris.py`). `Backspace` deletes the last character (`src/extend/monitor.py`). The line holds at most 80 characters (`src/extend/monitor.py`).
- `Enter` runs the line (`src/extend/tetris.py`, `src/extend/monitor.py`).
- Commands:
  - `help` lists the commands from `HELP_COMMANDS` (`src/extend/monitor.py`).
  - `status` prints a made-up status line per service (`src/extend/monitor.py`).
  - `logs` prints the last 8 log lines (`src/extend/monitor.py`).
  - `clear` empties the result area (`src/extend/monitor.py`).
  - `game` switches to the game screen. It is checked before the help list, so it is not listed there (`src/extend/monitor.py`).
- Any other word prints `command not found` in English or `명령을 찾을 수 없습니다` in Korean (`src/extend/monitor.py`, `src/locales/*.json` `not_found`).

### Game controls

Game key map: `src/extend/tetris.py`. Arrow keys are read per platform (`src/extend/tetris.py`).

| Action | Keys |
|---|---|
| Move | `A`/`D` or `←`/`→` |
| Rotate | `W` or `↑` |
| Soft drop | `S` or `↓` (+1 point per row) |
| Hard drop | `Space` (+2 points per row) |
| Pause | `P` |
| Restart after game over | `R` |
| Quit (asks first: `y` quits) | `Ctrl+Q` |

### Quit

- `Ctrl+Q` asks whether to quit, on either screen. `y` quits; any other key keeps playing. On the monitor, `Q` is typed into the command line. Known difference from the standard: on the game screen, `Q` still quits at once (game key map in `src/extend/tetris.py`).
- `Ctrl+C` does not quit. It has no key mapping, so the game ignores it. The old `interrupt` exit was removed (`src/extend/tetris.py`).

### Run

```
# Windows
python src/extend/tetris.py
# Linux / macOS
python3 src/extend/tetris.py
# Windows
python src/extend/tetris.py --lang ko
# Linux / macOS
python3 src/extend/tetris.py --lang ko
```

- Needs an interactive terminal. Otherwise it prints the `tty_required` message and exits with code 1 (`src/extend/tetris.py`).
- `--lang auto|en|ko` (`src/extend/tetris.py`). Priority: `--lang`, `HERDR_TETRIS_LANG`, `config.json`, system locale, English (`src/extend/i18n.py`).

### herdr dock integration

- The manifest declares the plugin `herdr-tetris` with `start` and `stop` actions for each platform (`herdr-plugin.toml:1`, `:15`, `:22`, `:31`, `:38`). Windows action ids end with `-windows`.
- The dock registration key is `herdr-tetris` (`src/extend/plugin.py`, `DOCK_KEY`). The marker file is `herdr-tetris.dock`.
- The agent id is `mon` and its display name is `mon` (`src/extend/plugin.py`, `AGENT_ID`). `cmd_start` sets the dock title with `register_dock` (`src/extend/plugin.py`).
- `cmd_start` allocates the dock pane and runs `host` in it (`src/extend/plugin.py`). `cmd_host` reports the agent and its display name, then runs the game (`src/extend/plugin.py`, `report_agent` at `:139`, `report_metadata` at `:145`).
- `cmd_stop` releases the agent, closes the pane (or the workspace if the dock is empty), and releases the dock allocation (`src/extend/plugin.py`).

### Tests

64 tests run with `python -m unittest discover -s tests -v`. Their list is in [testing](testing.md).

## Unverified items

These are not checked yet. Each one is marked in the code or docs where it matters.

1. **Real key play.** The screen switch, the command line, and the game keys are tested by injecting keys into `play` (`tests/test_tetris_view.py`). Nobody has played in a real terminal yet.
2. **herdr start/stop.** The dock logic is tested with mocks (`tests/test_plugin.py`). `herdr-dock-grid` was detected, and its original `dock_layout.py` was loaded. `herdr-tetris` itself is not installed in herdr, so `start` and `stop` were not run inside herdr.
3. **macOS `Ctrl+T`.** On macOS, `Ctrl+T` may send `SIGINFO` and never reach the program. This is **inferred** from terminal defaults and was not checked (see [usage](usage.md#switching-screens)).
4. **Linux and macOS.** The termios path (`src/extend/tetris.py`) and the ESC arrow-key parsing have not been run.
5. **Windows arrow keys.** The `msvcrt` arrow path (`src/extend/tetris.py`) was not tested with real presses.

Related details are in [usage](usage.md#verification-status) and [testing](testing.md#not-covered).
