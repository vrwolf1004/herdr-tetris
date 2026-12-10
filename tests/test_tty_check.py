import os
import sys
import unittest

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src")
sys.path.insert(0, SRC)

from extend import tetris  # noqa: E402


class StdinConsoleTest(unittest.TestCase):
    def test_null_device_is_not_a_console(self):
        # Windows: NUL reports isatty() == True, so only the console-mode check rejects it.
        with open(os.devnull, encoding="utf-8") as stdin:
            original = sys.stdin
            sys.stdin = stdin
            try:
                self.assertFalse(tetris.stdin_is_console())
            finally:
                sys.stdin = original


if __name__ == "__main__":
    unittest.main()
