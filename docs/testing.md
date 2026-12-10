# Testing

[**English**](testing.md) | [한국어](testing.ko.md)

## Run

From the repository root:

```
python -m unittest discover -s tests -v
```

The `-s tests` option is needed. `tests/` has no `__init__.py`, so a bare `python -m unittest` from the root does not look there (**inferred**: not checked in this environment). Every test file adds `src/` to `sys.path` itself (`tests/test_game.py`, `tests/test_i18n.py`).

The last run in this environment: Python 3.12.10 on Windows 11, 74 tests, all passed.

## What is covered

### `tests/test_game.py` (12 tests)

- Rotation: four rotations return each piece to its starting shape (`tests/test_game.py`). T rotation has the expected cells (`tests/test_game.py`). A vertical I at the right wall kicks left when it rotates (`tests/test_game.py`).
- Movement: a move into the wall is refused (`tests/test_game.py`).
- Line clears: one line and two lines, with the expected points (`tests/test_game.py`). Rows above a cleared line shift down (`tests/test_game.py`).
- Scoring and level: soft drop gives 1 point per row (`tests/test_game.py`). The level rises every 10 lines (`tests/test_game.py`).
- 7-bag: each set of seven draws contains all seven kinds (`tests/test_game.py`).
- Game over: a blocked spawn sets `game_over`, and actions are ignored afterwards (`tests/test_game.py`).

### `tests/test_i18n.py` (13 tests)

- `en.json` and `ko.json` have the same keys and the same control line count (`tests/test_i18n.py`, `:17`).
- The `monitor` command strings have the same keys in both files (`tests/test_i18n.py`). The dashboard text is not in the language files (`tests/test_i18n.py`).
- System locale mapping: Windows Korean name, POSIX Korean, unsupported falls back to `en`, and a missing locale uses `LANG` (`tests/test_i18n.py`, `:39`, `:43`, `:47`).
- Priority: `--lang` beats the environment variable, the environment variable beats `config.json`, and `auto` or invalid values fall through to the system locale (`tests/test_i18n.py`, `:63`). The old `TETRIS_LANG` variable is ignored (`tests/test_i18n.py`). The config file beats the system locale (`tests/test_i18n.py`, `:81`).

### `tests/test_monitor.py` (27 tests)

- The header shows the host, region, version, clock, and uptime (`tests/test_monitor.py`). The footer repeats host, region, version, and uptime (`tests/test_monitor.py`).
- The dashboard stays English when the language is Korean (`tests/test_monitor.py`). Command responses follow the language (`tests/test_monitor.py`).
- No hint line is drawn (`tests/test_monitor.py`). Every service row is shown (`tests/test_monitor.py`).
- Every row fits the terminal width from 30 to 160 columns (`tests/test_monitor.py`). Wide rows show memory and latency, and narrow rows drop them (`tests/test_monitor.py`).
- A log row shows timestamp, level, module in brackets, and message (`tests/test_monitor.py`). Log levels use gray for INFO and bold white for WARN and ERROR, with the text label (`tests/test_monitor.py`). Only white and gray codes appear in the whole frame (`tests/test_monitor.py`).
- The chart row is drawn from the totals (`tests/test_monitor.py`).
- A step adds one log entry and changes the metrics (`tests/test_monitor.py`). The log history is bounded (`tests/test_monitor.py`). The dashboard shows the latest log line (`tests/test_monitor.py`).
- The frame height stays fixed, and the input line sits above the footer (`tests/test_monitor.py`).
- Typing and backspace edit the command line (`tests/test_monitor.py`). An empty submit does nothing (`tests/test_monitor.py`).
- An unknown word prints `command not found` (`tests/test_monitor.py`). `game` returns `game` and is not in `help` (`tests/test_monitor.py`).
- `status` lists every service with latency (`tests/test_monitor.py`). `logs` prints recent lines (`tests/test_monitor.py`). `clear` empties the output (`tests/test_monitor.py`).
- The output area shows only the latest lines (`tests/test_monitor.py`).
- `tick` waits for the step interval (`tests/test_monitor.py`). Metrics stay in their bounds over 1000 steps (`tests/test_monitor.py`).
- The monitor source does not import the game (`tests/test_monitor.py`).

### `tests/test_tetris_view.py` (13 tests)

Keys are injected into `tetris.play`, and `draw` is replaced by a recorder. Unless a test says otherwise, the key list is consumed in order and then Ctrl+Q and `y` end the loop (the helpers add them when the list runs out).

- The game starts on the monitor, and `Ctrl+T` (`switch`) opens the game (`tests/test_tetris_view.py`).
- `Ctrl+T` again returns to the monitor (`tests/test_tetris_view.py`).
- Letters, digits, and space are typed into the command line on the monitor, and the game does not move (`tests/test_tetris_view.py`).
- The game screen shows the `Ctrl+T: switch` hint (`tests/test_tetris_view.py`).
- `Ctrl+T` in the game returns to the monitor, and the game stays frozen (`tests/test_tetris_view.py`).
- `q` is typed on the monitor. `Ctrl+Q` then `y` quits (`tests/test_quit_confirm.py`), and Ctrl+C does nothing (`tests/test_quit_confirm.py`). `Q` quits on the game screen (`tests/test_tetris_view.py`).
- `SPECIAL_KEYS` maps `\x14` to `switch`, and Tab is not mapped (`tests/test_tetris_view.py`).
- Typing `game` and pressing Enter opens the game (`tests/test_tetris_view.py`). An unknown word prints `command not found` (`tests/test_tetris_view.py`). `help` lists the commands without `game` (`tests/test_tetris_view.py`).
- Backspace edits the command line (`tests/test_tetris_view.py`). `clear` empties the output (`tests/test_tetris_view.py`).

### `tests/test_plugin.py` (9 tests)

- Manifest: id, minimum herdr version, platforms, unique action ids, `start` / `stop` for each platform, and the right interpreter per OS (`tests/test_plugin.py`, `:24`, `:28`, `:35`).
- Dock start: does not relaunch while the game is running (`tests/test_plugin.py`). Otherwise sets the dock title to `mon`, allocates the dock pane under the key `herdr-tetris`, and runs `host` in it (`tests/test_plugin.py`).
- Dock stop: closes only its own pane when other blocks share the dock (`tests/test_plugin.py`). Closes the workspace when the dock is empty (`tests/test_plugin.py`).
- The dock key is `herdr-tetris` and the agent display name is `mon` (`tests/test_plugin.py`).

## Not covered

- Real key reading in a terminal (`src/extend/tetris.py`: `_read_key_windows`, `_read_key_posix`) and the terminal raw mode. Only the screen flow with injected keys is covered.
- Platform key input: the Windows and POSIX readers are not tested. Whether `Ctrl+T` reaches the program on each platform is not tested.
- The actual terminal width. The tests pass widths explicitly, and the default path uses `shutil.get_terminal_size`, which is not tested.
- Gravity timing and pause behavior, except through the screen-switch tests.
- The herdr side of the plugin: the real dock pane, agent registration in herdr, and `pane run`. The tests mock the herdr CLI and socket calls.

## Manual check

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

Watch the monitor, type `help` and `status` on the command line, then type `game` to open the game. Play a few moves, press `Ctrl+T` to go back, and check that the game is frozen while the monitor is shown. Also try pause, quit, and restart after game over.
