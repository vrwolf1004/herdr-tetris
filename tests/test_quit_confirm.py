import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src"))

from extend import i18n  # noqa: E402
from core.game import Game  # noqa: E402
from extend import tetris  # noqa: E402
class QuitConfirmTest(unittest.TestCase):
    def setUp(self):
        self.strings = i18n.load_strings("en")
        paint = mock.patch.object(tetris, "_paint")
        paint.start()
        self.addCleanup(paint.stop)

    def keys(self, *sequence):
        pending = list(sequence)
        return mock.patch.object(tetris, "read_key", side_effect=lambda timeout=0: pending.pop(0) if pending else "")

    def test_y_confirms_quit(self):
        with self.keys("y"):
            self.assertTrue(tetris.confirm_quit(self.strings))

    def test_other_key_cancels(self):
        with self.keys("n"):
            self.assertFalse(tetris.confirm_quit(self.strings))

    def test_ctrl_c_at_the_question_is_a_cancel(self):
        # Ctrl+C is not a quit key any more, so at the question it counts as "any other key"
        with self.keys(""):
            self.assertFalse(tetris.confirm_quit(self.strings))

    def test_ctrl_c_on_the_game_screen_does_nothing(self):
        # The game keeps running: Ctrl+C is ignored and the digit after it is the next key read
        with mock.patch.object(tetris, "draw"), self.keys("", "1"):
            self.assertEqual(tetris.play(Game(), self.strings, None, False), "1")

    def test_ladder_cancel_keeps_playing_then_y_quits(self):
        state = tetris.new_ladder_state()
        # Ctrl+Q, n (cancel), Ctrl+Q, y (quit)
        with self.keys("ctrl+q", "n", "ctrl+q", "y"):
            self.assertEqual(tetris.play_ladder(self.strings, state), "quit")

    def test_monitor_ctrl_q_then_cancel_does_not_quit(self):
        monitor = mock.Mock()
        monitor.render.return_value = []
        # Ctrl+Q, x (cancel), then F1 ("switch") leaves the monitor
        with self.keys("ctrl+q", "x", "switch"):
            self.assertEqual(tetris.play_monitor(monitor, self.strings), "back")


if __name__ == "__main__":
    unittest.main()
