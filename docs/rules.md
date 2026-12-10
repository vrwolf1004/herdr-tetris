# Game rules

[**English**](rules.md) | [한국어](rules.ko.md)

Each rule cites the code that implements it. Items marked **(inferred)** are my reading of the code, not something the code states directly.

## Board and pieces

- Board: 10 columns by 20 rows (`src/core/game.py`).
- Seven pieces: I, O, T, S, Z, J, L (`src/core/game.py`). Colors are set in `src/extend/tetris.py`.
- New pieces start at the top with the bounding box at column 3 (`src/core/game.py`).
- Pieces come from a 7-bag: all seven kinds are shuffled once, dealt, then reshuffled (`src/core/game.py`).
- The next piece is shown in the side panel (`src/extend/tetris.py`).

## Rotation

- Rotation is 90° clockwise, computed by a coordinate transform (`src/core/game.py`). The four states are precomputed (`src/core/game.py`).
- If the rotated piece collides, the game tries horizontal offsets 0, -1, +1, -2, +2 in that order (`src/core/game.py`). This is a simple wall kick. It is not the official SRS table; the offsets are the same for every piece (**inferred** from the code, not from a rule document).
- There are no vertical kicks.

## Movement and gravity

- Left and right move one column when the new position fits (`src/core/game.py`).
- Gravity moves a piece down one row per tick. The tick interval is `max(0.05, 0.8 - 0.07 × (level - 1))` seconds (`src/extend/tetris.py`).
- Soft drop moves one row and gives +1 point per row (`src/core/game.py`).
- Hard drop moves the piece to the lowest free row and gives +2 points per row, then locks (`src/core/game.py`).

## Locking

- A piece locks when it cannot move down on a tick or soft drop (`src/core/game.py`).
- There is no lock delay (**inferred**: the first failed downward step locks the piece immediately).

## Line clear

- Every full row is removed and the rows above move down (`src/core/game.py`).
- Lines are removed at lock time, before the next piece spawns (`src/core/game.py`).

## Scoring and level

| Lines cleared at once | Base points | Points at level L |
|---|---|---|
| 1 | 100 | 100 × L |
| 2 | 300 | 300 × L |
| 3 | 500 | 500 × L |
| 4 | 800 | 800 × L |

- The table is `LINE_SCORES` (`src/core/game.py`). Points are added at lock time (`src/core/game.py`).
- The level used for the bonus is the level **before** this clear's lines are added (`src/core/game.py`, where `self.lines` is updated afterwards).
- Level = `lines // 10 + 1` (`src/core/game.py`). Every 10 cleared lines raise the level by one.
- The 3-line and 4-line rows in the table are scoring only. The game does not trigger a special effect.

## Game over

- After a lock and line clear, the game tries to spawn the next piece at the top. If that position overlaps existing blocks, `game_over` becomes true (`src/core/game.py`).
- After game over, moves, rotation, soft drop, and hard drop are ignored (`src/core/game.py`).
- The UI shows the game-over message `GAME OVER - R: restart, Q: quit`. `R` restarts. Quit is `Ctrl+Q` and `y`; the message still says `Q` (a known wording difference).

## Pause

- `P` toggles pause. While paused, gravity does not run and piece actions are ignored (`src/extend/tetris.py`).
- `Ctrl+Q` and `y` quit while paused.
- The monitor screen also freezes the game. While it is shown, game keys are ignored and gravity does not run (`src/extend/tetris.py`).
