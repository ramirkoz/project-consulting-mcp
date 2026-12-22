import hashlib
import json
import os
import runpy
import sys
import tempfile
import unittest
from pathlib import Path

HERE=Path(__file__).resolve().parent
builder=runpy.run_path(str(HERE/"build-private-runtime.py"))
rollback=runpy.run_path(str(HERE/"disabled-rollback.py"))
RUNTIME=Path(os.environ["PRIVATE_RUNTIME_ROOT"])
PIN=os.environ["PRIVATE_RUNTIME_PIN"]
HASH=os.environ["PRIVATE_RUNTIME_SHA"]

class Fixtures(unittest.TestCase):
    def root(self):
        return Path(tempfile.mkdtemp(prefix="rollback-fixture-",dir=os.getcwd()))
    def test_private_runtime_exact_readback_and_reject_wrong_pin(self):
        data=builder["verify"](RUNTIME,HASH,PIN)
        self.assertFalse(data["enabled"])
        self.assertEqual(len(data["files"]),1007)
        with self.assertRaises(ValueError):
            builder["verify"](RUNTIME,"0"*64,PIN)
    def test_disabled_selection_and_exact_rollback(self):
        root=self.root();rollback["initialize_fixture"](root)
        original=(root/"selection.json").read_bytes()
        rollback["stage_fixture"](root,HASH,PIN)
        state=json.loads((root/"selection.json").read_bytes())
        self.assertFalse(state["enabled"]);self.assertEqual(state["selected"]["manifestSha256"],HASH)
        self.assertEqual(rollback["rollback_fixture"](root),hashlib.sha256(original).hexdigest())
        self.assertEqual((root/"selection.json").read_bytes(),original)
        self.assertTrue((root/"rollback-terminal.json").is_file())
        with self.assertRaises(ValueError): rollback["rollback_fixture"](root)
    def test_drift_and_interrupted_intent_never_overwritten(self):
        root=self.root();rollback["initialize_fixture"](root);rollback["stage_fixture"](root,HASH,PIN)
        bad=b'{"enabled":false,"selected":null,"drift":true}\n'
        (root/"selection.json").write_bytes(bad)
        with self.assertRaises(ValueError):rollback["rollback_fixture"](root)
        self.assertEqual((root/"selection.json").read_bytes(),bad)
        root2=self.root();rollback["initialize_fixture"](root2);(root2/"stage-intent.json").write_bytes(b"interrupted")
        with self.assertRaises(ValueError):rollback["stage_fixture"](root2,HASH,PIN)
        self.assertEqual((root2/"stage-intent.json").read_bytes(),b"interrupted")

if __name__=="__main__":
    unittest.main(verbosity=2)
