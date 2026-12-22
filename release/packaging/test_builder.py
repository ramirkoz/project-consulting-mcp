import base64
import hashlib
import io
import json
import tarfile
import unittest
from pathlib import Path
import runpy

# The operator script intentionally uses a hyphenated filename. Load that exact
# sibling without invoking its CLI or relying on Python's module-name search.
_builder = runpy.run_path(str(Path(__file__).resolve().with_name("build-private.py")))
Payload, admit_dep, safe_name = (_builder[k] for k in ("Payload", "admit_dep", "safe_name"))

PREFIX = "node_modules/zod"


def fixture(extra=None, kind=None):
    output = io.BytesIO()
    with tarfile.open(fileobj=output, mode="w:gz") as archive:
        for name, data in [
            ("package/package.json", json.dumps({"name":"zod","version":"4.6.7","license":"MIT"}).encode()),
            ("package/LICENSE", b"fixture license")
        ]:
            member = tarfile.TarInfo(name)
            member.size = len(data)
            archive.addfile(member, io.BytesIO(data))
        if extra is not None:
            entry = tarfile.TarInfo(extra)
            if kind == "symlink":
                entry.type = tarfile.SYMTYPE
                entry.linkname = "../outside"
                archive.addfile(entry)
            else:
                entry.size = 1
                archive.addfile(entry, io.BytesIO(b"x"))
    data = output.getvalue()
    return data, {"version":"4.6.7","license":"MIT",
                  "integrity":"sha512-"+base64.b64encode(hashlib.sha512(data).digest()).decode()}


class BuilderTests(unittest.TestCase):
    def test_exact_digest_and_required_license(self):
        data, pin = fixture()
        payload = Payload()
        admit_dep(payload, PREFIX, pin, data)
        self.assertEqual(set(payload.files), {PREFIX+"/package.json", PREFIX+"/LICENSE"})

    def test_hash_mismatch(self):
        data, pin = fixture()
        pin["integrity"] = "sha512-wrong"
        with self.assertRaises(ValueError):
            admit_dep(Payload(), PREFIX, pin, data)

    def test_unsafe_paths(self):
        for path in ["../escape", "/etc/file", "package/../escape", "package/a\\b", "CON.txt"]:
            with self.assertRaises(ValueError):
                safe_name(path)

    def test_tar_symlink_or_duplicate(self):
        for name, kind in [("package/link", "symlink"), ("package/LICENSE", "regular")]:
            data, pin = fixture(name, kind)
            with self.assertRaises(ValueError):
                admit_dep(Payload(), PREFIX, pin, data)

    def test_case_collision_native_binary_or_prefix_conflict(self):
        for name in ("a", "A/child", "bad.node"):
            p = Payload()
            p.add("A", b"first")
            with self.assertRaises(ValueError):
                p.add(name, b"blocked")


if __name__ == "__main__":
    unittest.main()
