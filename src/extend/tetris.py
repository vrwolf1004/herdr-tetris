"""터미널에서 실행하는 테트리스. 실행: python src/extend/tetris.py [--lang auto|en|ko]

게임 규칙은 game.py에 있고, 여기서는 화면 출력과 키 입력만 다룬다.
처음 보이는 화면은 monitor.py 의 모니터링 화면이고, F1 로 게임과 오간다.
화면 문자열은 locales/ 아래 언어 파일에서 읽는다(extend/i18n.py 참고).
Windows(msvcrt)와 macOS/Linux(termios)를 모두 지원하며 표준 라이브러리만 쓴다.
"""

import argparse
import os
import re
import shutil
import sys
import time
import unicodedata


# 파일을 직접 실행하면 src 가 import 경로에 없으므로 먼저 넣는다.
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core.game import HEIGHT, WIDTH, ROTATIONS, Game  # noqa: E402
from extend.i18n import SUPPORTED, load_strings, lookup_strings, resolve_language  # noqa: E402
from extend.ladder import Ladder  # noqa: E402
from extend.monitor import Monitor  # noqa: E402
from extend import minesweeper  # noqa: E402
from extend import snake  # noqa: E402

if os.name == "nt":
    import msvcrt
else:
    import select
    import termios
    import tty

ANSI_COLORS = {"I": 36, "O": 33, "T": 35, "S": 32, "Z": 31, "J": 34, "L": 37}
EMPTY_CELL = " ."
BLOCK_CELL = "[]"
ANSI_RE = re.compile(r"\x1b\[[0-9;?]*[A-Za-z]")

# 특수 키는 이름으로 바꾼다. 나머지는 입력한 글자 그대로 돌려준다(대소문자 유지).
SPECIAL_KEYS = {
    "\r": "enter",
    "\n": "enter",
    "\x08": "backspace",
    "\x7f": "backspace",
    "\x11": "ctrl+q",  # Ctrl+Q: 종료를 묻는다 (확인은 confirm_quit)
}
# 방향키: Windows 콘솔은 0x00/0xE0 뒤에 코드, 그 외 터미널은 ESC [ 뒤에 문자가 온다.
WIN_ARROW_KEYS = {"H": "up", "P": "down", "K": "left", "M": "right"}
WIN_FUNCTION_KEYS = {";": "switch"}  # F1 (0x00 or 0xE0 then ";")
ANSI_ARROW_KEYS = {"A": "up", "B": "down", "C": "right", "D": "left"}
# 게임 화면에서 키를 게임 동작으로 바꾼다. 방향키와 WASD 를 같이 쓴다.
GAME_ACTIONS = {
    "a": "left",
    "left": "left",
    "d": "right",
    "right": "right",
    "s": "down",
    "down": "down",
    "w": "rotate",
    "up": "rotate",
    " ": "drop",
    "p": "pause",
    "q": "quit",
    "r": "restart",
}


def fall_interval(level):
    # 레벨이 오를수록 빨라지고, 최소 0.05초 간격을 유지한다.
    return max(0.05, 0.8 - 0.07 * (level - 1))


def _cell(kind):
    if kind is None:
        return EMPTY_CELL
    return f"\x1b[{ANSI_COLORS[kind]}m{BLOCK_CELL}\x1b[0m"


def _preview_lines(kind):
    cells = set(ROTATIONS[kind][0])
    return [
        "".join(_cell(kind if (r, c) in cells else None) for c in range(4))
        for r in range(2)
    ]


def render(game, strings, paused=False):
    active = set(game.active_cells()) if not game.game_over else set()
    lines = []
    for r in range(HEIGHT):
        row = ""
        for c in range(WIDTH):
            kind = game.board[r][c]
            if kind is None and (r, c) in active:
                kind = game.kind
            row += _cell(kind)
        lines.append("|" + row + "|")

    if game.game_over:
        status = strings["status_game_over"]
    elif paused:
        status = strings["status_paused"]
    else:
        status = strings["status_playing"]

    panel = [
        strings["title"],
        "",
        f"{strings['score']}  {game.score}",
        f"{strings['lines']}  {game.lines}",
        f"{strings['level']}  {game.level}",
        "",
        strings["next"],
        *_preview_lines(game.next_kind),
        "",
        *strings["controls"],
        strings["toggle_hint"],
        "",
        status,
    ]

    width = WIDTH * 2 + 2
    out = []
    for i in range(max(len(lines), len(panel))):
        left = lines[i] if i < len(lines) else " " * width
        right = panel[i] if i < len(panel) else ""
        out.append(left + "  " + right)
    return out


def visible_width(text):
    # 화면에 보이는 칸 수. ANSI 색 코드는 빼고, 한글·전각 문자는 두 칸으로 센다.
    plain = ANSI_RE.sub("", text)
    width = 0
    for ch in plain:
        if unicodedata.combining(ch):
            continue
        width += 2 if unicodedata.east_asian_width(ch) in ("W", "F") else 1
    return width


_last_frame = []  # 마지막으로 그린 줄. Ctrl+Q 확인 창을 이 위에 얹는다.


def draw(lines):
    global _last_frame
    _last_frame = lines
    _paint(lines)


def _paint(lines):
    # 가장 긴 줄 기준으로 가로를, 줄 수 기준으로 세로를 pane 한가운데에 맞춘다.
    cols, rows = shutil.get_terminal_size()
    left = max(0, (cols - max((visible_width(line) for line in lines), default=0)) // 2)
    top = max(0, (rows - 1 - len(lines)) // 2)  # 마지막 줄바꿈으로 화면이 밀리지 않게 한 줄 남긴다
    pad = " " * left
    body = "".join(pad + line + "\x1b[K\n" for line in lines)
    sys.stdout.write("\x1b[H" + "\x1b[2K\n" * top + body + "\x1b[J")
    sys.stdout.flush()


def confirm_quit(strings):
    """Ctrl+Q 를 받으면 마지막 화면 아래에 종료 확인을 띄운다. y 면 True, 다른 키면 False(계속)다. Ctrl+C 는 바로 끝낸다."""
    _paint(_last_frame + ["", "  " + strings["quit_confirm"]])
    key = read_key(0.1)
    while not key:
        key = read_key(0.1)
    return key.lower() in ("y", "ㅛ")


def _read_key_windows(timeout):
    deadline = time.monotonic() + timeout
    while not msvcrt.kbhit():
        if time.monotonic() >= deadline:
            return None
        time.sleep(0.01)
    ch = msvcrt.getwch()
    if ch in ("\x00", "\xe0"):
        code = msvcrt.getwch()
        return WIN_ARROW_KEYS.get(code) or WIN_FUNCTION_KEYS.get(code)
    return SPECIAL_KEYS.get(ch, ch)


def _read_char_posix(fd):
    # UTF-8 글자는 여러 바이트일 수 있으므로 첫 바이트를 보고 나머지를 읽는다.
    first = os.read(fd, 1)
    if not first:
        return ""
    lead = first[0]
    extra = 3 if lead >= 0xF0 else 2 if lead >= 0xE0 else 1 if lead >= 0xC0 else 0
    rest = os.read(fd, extra) if extra else b""
    return (first + rest).decode("utf-8", errors="ignore")


def _read_key_posix(timeout):
    fd = sys.stdin.fileno()
    if not select.select([fd], [], [], timeout)[0]:
        return None
    ch = _read_char_posix(fd)
    if ch == "\x1b":
        if select.select([fd], [], [], 0.01)[0]:
            seq = os.read(fd, 2).decode(errors="ignore")
            if seq == "OP":  # F1 on POSIX terminals
                return "switch"
            if seq.startswith("["):
                return ANSI_ARROW_KEYS.get(seq[1:])
        return None
    if not ch:
        return None
    return SPECIAL_KEYS.get(ch, ch)


read_key = _read_key_windows if os.name == "nt" else _read_key_posix


class TerminalMode:
    """게임 중에는 커서를 숨기고, 끝나면 터미널 상태를 원래대로 되돌린다."""

    def __enter__(self):
        if os.name == "nt":
            os.system("")  # 콘솔에서 ANSI 이스케이프 처리를 켜는 관용 트릭
        else:
            self.fd = sys.stdin.fileno()
            self.saved = termios.tcgetattr(self.fd)
            tty.setcbreak(self.fd)
            attrs = termios.tcgetattr(self.fd)
            attrs[0] &= ~termios.IXON  # Ctrl+Q 가 터미널 흐름 제어(XON)로 먹히지 않게 끈다
            termios.tcsetattr(self.fd, termios.TCSANOW, attrs)
        sys.stdout.write("\x1b[2J\x1b[?25l")
        sys.stdout.flush()
        return self

    def __exit__(self, *exc):
        if os.name != "nt":
            termios.tcsetattr(self.fd, termios.TCSADRAIN, self.saved)
        sys.stdout.write("\x1b[?25h\x1b[0m\n")
        sys.stdout.flush()


NUMBER_KEYS = ("1", "2", "3", "4")  # 게임 화면에서 이 키를 누르면 판이 진행 중이어도 그 게임으로 간다(끝난 판만 새로 시작한다)
SCREEN_FOR_KEY = {"1": "tetris", "2": "ladder", "3": "snake", "4": "minesweeper"}


def panel_strings(strings, section):
    """화면 문구 한 묶음. 언어 파일에 빠진 키는 영어 파일의 값을 쓴다."""
    merged = dict(load_strings("en").get(section, {}))
    merged.update(strings.get(section, {}))
    return merged


def ladder_lines(ladder, selected, strings):
    s = panel_strings(strings, "ladder")
    picked = s["none"] if selected is None else s["picked"].format(start=selected + 1, end=ladder.trace(selected)[0] + 1)
    return [s["title"], "", *ladder.render(selected), "", picked, s["pick"], s["hint"]]


def new_ladder_state():
    """사다리 화면의 상태. 사다리 줄과 고른 열을 함께 들고 있어서 F1 로 나갔다 와도 남는다."""
    return {"ladder": Ladder(), "selected": None}


def play_ladder(strings, state):
    """사다리게임 화면을 돌린다. 'monitor', 'quit', 또는 숫자 키('1'~'4')를 반환한다.

    ←/→ 로 시작 열을 고르면 아래까지 가는 경로를 보여 준다. R 은 새 사다리다.
    F1 는 모니터 화면이다. 숫자 키는 그 게임으로 바로 간다.
    """
    while True:
        draw(ladder_lines(state["ladder"], state["selected"], strings))
        key = read_key(0.1)
        if key == "ctrl+q":
            if confirm_quit(strings):
                return "quit"
            continue
        if key == "switch":
            return "monitor"
        if not key:
            continue
        if key in NUMBER_KEYS:
            return key
        if key == "left":
            state["selected"] = 0 if state["selected"] is None else max(0, state["selected"] - 1)
            continue
        if key == "right":
            state["selected"] = 0 if state["selected"] is None else min(state["ladder"].columns - 1, state["selected"] + 1)
            continue
        action = key.lower()
        if action == "r":
            state["ladder"] = Ladder()
            state["selected"] = None
        elif action == "q":
            return "quit"


def play_minesweeper(game, strings):
    """지뢰찾기 화면을 돌린다. 'monitor', 'quit', 또는 숫자 키('1'~'4')를 반환한다. game 은 호출한 쪽이 든다."""
    text = panel_strings(strings, "minesweeper")
    while True:
        draw(game.render(time.monotonic(), text))
        key = read_key(0.1)
        if key == "ctrl+q":
            if confirm_quit(strings):
                return "quit"
            continue
        if key == "switch":
            return "monitor"
        if not key:
            continue
        if key in NUMBER_KEYS:
            return key
        action = key.lower()
        if action == "q":
            return "quit"
        if action == "r":
            game.restart()
        elif action in minesweeper.KEY_MOVES:
            game.move_cursor(*minesweeper.KEY_MOVES[action])
        elif action in (" ", "enter"):
            game.reveal(*game.cursor, now=time.monotonic())
        elif action == "f":
            game.toggle_flag(*game.cursor, now=time.monotonic())


def play_snake(game, strings):
    """스네이크 화면을 돌린다. 'monitor', 'quit', 또는 숫자 키('1'~'4')를 반환한다. game 은 호출한 쪽이 든다."""
    text = panel_strings(strings, "snake")
    next_tick = time.monotonic() + game.interval()
    while True:
        draw(game.render(text))
        key = read_key(0.02)
        if key == "ctrl+q":
            if confirm_quit(strings):
                return "quit"
            continue
        if key == "switch":
            return "monitor"
        if key in NUMBER_KEYS:
            return key
        if key:
            action = key.lower()
            if action == "q":
                return "quit"
            if action == "r":
                game.restart()
            elif action in snake.KEY_DIRECTIONS:
                game.turn(snake.KEY_DIRECTIONS[action])
        now = time.monotonic()
        if now >= next_tick:
            game.tick()
            next_tick = now + game.interval()


def play_monitor(monitor, strings):
    """모니터 화면만 돌린다. 'back'(F1), 'game'(game 명령), 'quit' 중 하나를 반환한다.

    숫자 키는 입력줄 글자다. 게임으로 가지 않는다.
    """
    while True:
        monitor.tick(time.time())
        draw(monitor.render())
        key = read_key(0.1)
        if key == "ctrl+q":
            if confirm_quit(strings):
                return "quit"
            continue
        if key == "switch":
            return "back"
        if key == "enter":
            if monitor.submit() == "game":
                return "game"
        elif key == "backspace":
            monitor.backspace()
        elif key and len(key) == 1 and key.isprintable():
            monitor.type_char(key)


def play(game, strings, monitor, in_monitor):
    """한 판을 진행한다. 'restart', 'quit', 또는 숫자 키('1'~'4')를 반환한다.

    in_monitor 가 True 면 모니터링 화면을 보여 주고 게임은 멈춰 둔다.
    F1 로 화면을 바꾸고, 모니터에서는 Enter 로 입력줄을 실행한다. game 명령도 게임 화면으로 간다.
    게임 화면에서 숫자 키 1~4 를 누르면 그 화면으로 간다(반환값은 그 숫자다). 모니터에서는 숫자가 입력줄 글자다.
    """
    paused = False
    next_fall = time.monotonic() + fall_interval(game.level)
    while True:
        if in_monitor:
            monitor.tick(time.time())
            draw(monitor.render())
            wait = 0.1
        else:
            draw(render(game, strings, paused))
            if game.game_over or paused:
                wait = 0.1
            else:
                wait = max(0.0, min(0.1, next_fall - time.monotonic()))
        key = read_key(wait)

        if key == "ctrl+q":
            if confirm_quit(strings):
                return "quit"
            continue
        if not in_monitor and key in NUMBER_KEYS:
            return key
        if key == "switch":
            switch = True
        elif in_monitor and key == "enter":
            switch = monitor.submit() == "game"
        else:
            switch = False
        if switch:
            in_monitor = not in_monitor
            next_fall = time.monotonic() + fall_interval(game.level)
            continue

        if in_monitor:
            if key == "backspace":
                monitor.backspace()
            elif key and len(key) == 1 and key.isprintable():
                monitor.type_char(key)
            continue

        action = GAME_ACTIONS.get(key.lower()) if key else None
        if action == "quit":
            return "quit"
        if game.game_over:
            if action == "restart":
                return "restart"
            continue
        if action == "pause":
            paused = not paused
            next_fall = time.monotonic() + fall_interval(game.level)
        elif paused:
            continue
        elif action == "left":
            game.move(-1)
        elif action == "right":
            game.move(1)
        elif action == "rotate":
            game.rotate()
        elif action == "down":
            game.soft_drop()
        elif action == "drop":
            game.hard_drop()

        if not paused and time.monotonic() >= next_fall:
            game.tick()
            next_fall = time.monotonic() + fall_interval(game.level)


def stdin_is_console():
    """키 입력을 받을 진짜 콘솔인지. Windows 에서는 NUL 같은 장치도 isatty() 가 True 라서 GetConsoleMode 로 따로 확인한다."""
    if not sys.stdin.isatty():
        return False
    if os.name != "nt":
        return True
    import ctypes
    from ctypes import wintypes
    try:
        fd = sys.stdin.fileno()
    except (AttributeError, OSError, ValueError):
        return True
    if not isinstance(fd, int):
        return True  # 실제 파일이 아닌 stdin(테스트의 가짜 객체)은 isatty() 결과를 그대로 쓴다
    handle = msvcrt.get_osfhandle(fd)
    mode = wintypes.DWORD()
    return bool(ctypes.windll.kernel32.GetConsoleMode(handle, ctypes.byref(mode)))


def main(argv=None):
    parser = argparse.ArgumentParser(description="Terminal Tetris")
    parser.add_argument(
        "--lang",
        choices=("auto",) + SUPPORTED,
        default="auto",
        help="display language (default: auto; overrides HERDR_TETRIS_LANG and config.json)",
    )
    args = parser.parse_args(argv)
    strings = lookup_strings(resolve_language(args.lang))

    if not stdin_is_console():
        print(strings["tty_required"])
        return 1
    monitor = Monitor(strings["monitor"])
    try:
        with TerminalMode():
            # 처음에는 모니터링 화면을 보여 준다. 모니터의 F1 는 tetris 게임 화면으로 간다.
            screen, back = "monitor", "tetris"  # back: 모니터에서 F1 를 누르면 돌아갈 화면
            game = Game()
            snake_game = snake.Snake()  # 최고 점수를 들고 있다. 판이 바뀌어도 남는다.
            minesweeper_game = minesweeper.Minesweeper()
            ladder_state = new_ladder_state()
            while True:
                if screen == "monitor" and back == "tetris":
                    result = play(game, strings, monitor, True)
                elif screen == "monitor":
                    result = play_monitor(monitor, strings)
                    if result == "back":
                        screen = back
                        continue
                    if result == "game":
                        screen = "tetris"
                        continue
                elif screen == "tetris":
                    result = play(game, strings, monitor, False)
                elif screen == "ladder":
                    result = play_ladder(strings, ladder_state)
                elif screen == "snake":
                    result = play_snake(snake_game, strings)
                else:
                    result = play_minesweeper(minesweeper_game, strings)

                if result == "quit":
                    break
                if result == "monitor":
                    # 게임 화면에서 F1: 진행 상태는 그대로 두고 모니터를 보여 준다.
                    back, screen = screen, "monitor"
                elif result == "restart":
                    game = Game()
                    screen = "tetris"
                elif result in NUMBER_KEYS:
                    # 숫자 키: 지금 판은 그대로 두고 그 숫자의 게임으로 간다. 끝난 판만 새로 시작한다.
                    screen = SCREEN_FOR_KEY[result]
                    if screen == "tetris" and game.game_over:
                        game = Game()
                    elif screen == "ladder":
                        ladder_state = new_ladder_state()
                    elif screen == "snake" and snake_game.status() != "playing":
                        snake_game.restart()
                    elif screen == "minesweeper" and minesweeper_game.status() != "playing":
                        minesweeper_game.restart()
    except KeyboardInterrupt:
        pass  # POSIX 에서 Ctrl+C 는 글자가 아니라 신호로 들어온다. 터미널은 이미 복구됐다.
    return 0


if __name__ == "__main__":
    sys.exit(main())
