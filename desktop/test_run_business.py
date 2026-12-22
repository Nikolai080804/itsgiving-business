"""Runs without camera, OpenCV or MediaPipe:  python3 -m unittest desktop/test_run_business.py"""
import os
import sys
import types
import unittest

for name in ("cv2", "mediapipe", "mediapipe.tasks", "mediapipe.tasks.python", "numpy"):
    sys.modules.setdefault(name, types.ModuleType(name))
sys.modules["mediapipe.tasks"].python = sys.modules["mediapipe.tasks.python"]
sys.modules["mediapipe.tasks.python"].vision = types.ModuleType("vision")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_business as rb  # noqa: E402


class SwapTest(unittest.TestCase):
    def test_every_pose_of_the_original_is_covered(self):
        self.assertEqual(set(rb.original.POSES), set(rb.MEMES))

    def test_missing_picture_falls_back_to_hers(self):
        folders, rb.FOLDERS = rb.FOLDERS, []
        try:
            self.assertTrue(rb.find_asset_file("heart").endswith("heart.jpeg"))
        finally:
            rb.FOLDERS = folders

    def test_hooks_still_exist_upstream(self):
        for name in ("find_asset_file", "CALIB_FILE", "main", "load_asset"):
            self.assertTrue(hasattr(rb.original, name), name)


if __name__ == "__main__":
    unittest.main()
