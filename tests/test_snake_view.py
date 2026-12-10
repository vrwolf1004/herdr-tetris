import itertools
import os
import random
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))

from extend import i18n  # noqa: E402
from extend import snake  # noqa: E402
from extend import tetris  # noqa: E402
from core.game import Game  # noqa: E402
from extend.monitor import Monitor  # noqa: E402
from usage_stub import FakeUsage  # noqa: E402


def keys_then_quit(keys):
    pending = list(keys)
    exit_keys = itertools.cycle(("ctrl+q", "y"))

    def fake_read_key(_timeout):
        return pending.pop(0) if pending else next(exit_keys)

    return fake_read_key


def run_snake(keys, best=0):
    frames = []
    game = snake.Snake(rng=random.Random(1))
    game.dead = True  # 숫자 키로 넘어가는 경우를 보므로 판은 끝나 있다 (진행 중이면 숫자 키는 무시된다)
    game.best = best
    with mock.patch.object(tetris, "read_key", side_effect=keys_then_quit(keys)), \
            mock.patch.object(tetris, "draw", side_effect=lambda lines: frames.append("\n".join(lines))):
        result = tetris.play_snake(game, i18n.load_strings("en"))
    return result, frames, game


def run_play(keys, in_monitor=True):
    strings = i18n.load_strings("en")
    monitor = Monitor(strings["monitor"], usage=FakeUsage())
    game = Game(random.Random(1))
    game.game_over = True  # 숫자 키로 넘어가는 경우를 보므로 판은 끝나 있다 (진행 중이면 숫자 키는 무시된다)
    frames = []
    with mock.patch.object(tetris, "read_key", side_effect=keys_then_quit(keys)), \
            mock.patch.object(tetris, "draw", side_effect=lambda lines: frames.append("\n".join(lines))):
        result = tetris.play(game, strings, monitor, in_monitor)
    return result, frames, game, monitor


def finished_tetris(*args, **kwargs):
    """끝난 테트리스 판. 숫자 키는 진행 중인 판에서는 무시되므로, 넘어가기 흐름은 끝난 판으로 시작한다."""
    game = Game(*args, **kwargs)  # game.Game (tetris.Game 은 이 함수로 바뀌어 있다)
    game.game_over = True
    return game


class GameScreenKeyTest(unittest.TestCase):
    def test_key_3_on_the_game_screen_opens_snake(self):
        result, _, _, _ = run_play(["3"], in_monitor=False)
        self.assertEqual(result, "3")

    def test_key_3_on_the_monitor_is_typed_not_a_game_key(self):
        result, _, _, monitor = run_play(["3"])
        self.assertEqual(result, "quit")
        self.assertEqual(monitor.buffer, "3")

    def test_key_2_still_opens_the_ladder(self):
        self.assertEqual(run_play(["2"], in_monitor=False)[0], "2")


class SnakeScreenTest(unittest.TestCase):
    def test_one_returns_to_the_tetris_game_screen(self):
        self.assertEqual(run_snake(["1"])[0], "1")

    def test_ctrl_t_returns_to_the_monitor(self):
        self.assertEqual(run_snake(["switch"])[0], "monitor")

    def test_q_and_ctrl_q_quit(self):
        self.assertEqual(run_snake(["q"])[0], "quit")
        self.assertEqual(run_snake(["ctrl+q", "y"])[0], "quit")

    def test_a_digit_key_leaves_the_snake_screen_for_that_game(self):
        result, frames, _ = run_snake(["2", "3"])
        self.assertEqual(result, "2")  # 2 를 누르면 사다리로 바로 간다. 3 은 다음 화면이 처리한다.
        self.assertIn("SNAKE", frames[-1])

    def test_direction_keys_keep_the_screen(self):
        for key in ("up", "down", "left", "right", "w", "a", "s", "d"):
            result, frames, _ = run_snake([key])
            self.assertEqual(result, "quit", key)
            self.assertIn("SNAKE", frames[-1], key)

    def test_r_starts_a_new_round(self):
        result, frames, game = run_snake(["r"])
        self.assertEqual(result, "quit")
        self.assertEqual(game.status(), "playing")

    def test_best_score_survives_leaving_and_coming_back(self):
        _, _, game = run_snake(["q"], best=70)
        self.assertEqual(game.best, 70)


class MainFlowTest(unittest.TestCase):
    class NoTerminal:
        def __enter__(self):
            return self

        def __exit__(self, *exc):
            return False

    @mock.patch.object(tetris, "Game", new=finished_tetris)
    @mock.patch.object(snake.Snake, "status", new=lambda self: "lost")
    def test_tetris_to_snake_and_back_then_monitor_and_quit(self):
        keys = ["switch", "3", "1", "switch", "ctrl+q", "y"]
        frames = []
        draw = mock.Mock(side_effect=lambda lines: frames.append("\n".join(lines)))
        with mock.patch.object(tetris, "read_key", side_effect=keys_then_quit(keys)), \
                mock.patch.object(tetris, "draw", draw), \
                mock.patch.object(tetris, "TerminalMode", self.NoTerminal), \
                mock.patch.object(tetris.sys, "stdin") as stdin:
            stdin.isatty.return_value = True
            code = tetris.main(["--lang", "en"])
        self.assertEqual(code, 0)
        self.assertTrue(any("SNAKE" in frame for frame in frames))
        self.assertTrue(any("SYSTEM MONITOR" in frame for frame in frames))


if __name__ == "__main__":
    unittest.main()
