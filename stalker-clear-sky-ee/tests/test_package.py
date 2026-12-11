import importlib.util
import json
from pathlib import Path
import tempfile
import unittest
import zipfile

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('package', ROOT / 'tools/package.py')
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


class PackageTests(unittest.TestCase):
    def test_versions_match(self):
        version = (ROOT / 'VERSION').read_text().strip()
        self.assertEqual(json.loads((ROOT / 'info.json').read_text())['version'], version)
        self.assertIn(f'## {version}', (ROOT / 'CHANGELOG.md').read_text())

    def test_archive_is_reproducible_and_holds_only_the_payload(self):
        with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
            first, second = package.build(a), package.build(b)
            self.assertEqual(first.read_bytes(), second.read_bytes())
            with zipfile.ZipFile(first) as z:
                self.assertEqual(set(z.namelist()), set(package.PAYLOAD))
