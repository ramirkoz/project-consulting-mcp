import os
import runpy
import tempfile
import unittest
from pathlib import Path
R=runpy.run_path(str(Path(__file__).resolve().parent/"route-evidence.py"))
def fixture():
    root=Path(tempfile.mkdtemp(prefix="route-fixture-",dir=os.getcwd()))
    R["initialize_fixture"](root)
    return root
class Tests(unittest.TestCase):
    def test_restore_only_exact_created_leaf_and_parent(self):
        root=fixture();docroot=root/"docroot";baseline=R["snapshot"](docroot)
        pin=R["stage_fixture"](root);self.assertTrue((docroot/"index-agent/v1/mcp/.htaccess").is_file())
        R["rollback_fixture"](root,pin);self.assertEqual(R["snapshot"](docroot),baseline)
        self.assertTrue((root/"rollback-terminal.json").is_file())
        with self.assertRaises(ValueError):R["rollback_fixture"](root,pin)
    def test_preserve_existing_parent_and_unrelated_sibling(self):
        root=fixture();docroot=root/"docroot";v1=docroot/"index-agent/v1";v1.mkdir(mode=0o700)
        (v1/"existing").write_bytes(b"untouched");baseline=R["snapshot"](docroot)
        pin=R["stage_fixture"](root);R["rollback_fixture"](root,pin)
        self.assertEqual((v1/"existing").read_bytes(),b"untouched");self.assertEqual(R["snapshot"](docroot),baseline)
    def test_refuse_drift_extra_leaf_wrong_pin_and_interrupted_evidence(self):
        root=fixture();pin=R["stage_fixture"](root);target=root/"docroot/index-agent/v1/mcp/.htaccess"
        with self.assertRaises(ValueError):R["rollback_fixture"](root,"0"*64)
        extra=target.parent/"unrelated";extra.write_bytes(b"preserve")
        with self.assertRaises(ValueError):R["rollback_fixture"](root,pin)
        self.assertTrue(target.is_file());self.assertEqual(extra.read_bytes(),b"preserve")
        root2=fixture();(root2/"route-intent.json").write_bytes(b"interrupted")
        with self.assertRaises(ValueError):R["stage_fixture"](root2)
        self.assertEqual((root2/"route-intent.json").read_bytes(),b"interrupted")
        root3=fixture();pin3=R["stage_fixture"](root3);parent=root3/"docroot/index-agent/.htaccess"
        parent.write_bytes(b"external drift")
        with self.assertRaises(ValueError):R["rollback_fixture"](root3,pin3)
        self.assertEqual(parent.read_bytes(),b"external drift")
    def test_occupied_or_symlink_route_denied_without_overwrite(self):
        root=fixture();v1=root/"docroot/index-agent/v1";v1.mkdir(mode=0o700);target=v1/"mcp";target.mkdir(mode=0o700)
        (target/".htaccess").write_bytes(b"existing route")
        with self.assertRaises(ValueError):R["stage_fixture"](root)
        self.assertEqual((target/".htaccess").read_bytes(),b"existing route")
        root2=fixture();(root2/"docroot/index-agent/v1").symlink_to(root2/"docroot")
        with self.assertRaises(ValueError):R["snapshot"](root2/"docroot")
if __name__=="__main__":unittest.main(verbosity=2)
