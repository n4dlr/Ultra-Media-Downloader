import os
import sys
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import core


def drain(manager, timeout=15):
    events, end = [], time.time() + timeout
    while time.time() < end:
        event = manager.events.get(timeout=timeout)
        events.append(event)
        if event[1] == "finished":
            break
    return events


def cmd(code):
    return [sys.executable, "-c", code]


class CoreTests(unittest.TestCase):
    def test_entries(self):
        info = {"entries": [{"id": "abc", "title": "A"}, None]}
        self.assertEqual(core.parse_entries(info, "u"), [("A", "https://www.youtube.com/watch?v=abc")])
        self.assertEqual(core.parse_entries({"title": "T"}, "u"), [("T", "u")])

    def test_command(self):
        mp4 = core.build_command("y", "u", "/a%b", "mp4", "720", 2)
        self.assertIn("[height<=720]", " ".join(mp4))
        self.assertIn("a%%b", " ".join(mp4))
        self.assertEqual(mp4[-2:], ["--", "u"])
        self.assertIn("-x", core.build_command("y", "u", "d", "mp3"))

    def test_progress(self):
        self.assertEqual(core.parse_progress("PROGRESS| 42.5%|1MiB/s|00:03\n"), (42.5, "1MiB/s", "00:03"))
        self.assertIsNone(core.parse_progress("[download] other"))

    def test_done_and_error(self):
        m = core.Manager(log=lambda _t: None)
        m.start([("a", cmd("pass")), ("b", cmd("raise SystemExit(1)"))], 2)
        states = {(i, k) for i, k, _ in drain(m)}
        self.assertIn(("a", "done"), states)
        self.assertIn(("b", "error"), states)

    def test_pause_resume_stop(self):
        m = core.Manager()
        m.start([("a", cmd("import time; time.sleep(30)"))], 1)
        self.assertEqual(m.events.get(timeout=5)[1], "running")
        m.set_paused(True)
        self.assertEqual(m.events.get(timeout=5)[1], "queued")
        m.set_paused(False)
        self.assertEqual(m.events.get(timeout=5)[1], "running")
        m.stop()
        self.assertIn(("a", "stopped", None), drain(m))


if __name__ == "__main__":
    unittest.main()
