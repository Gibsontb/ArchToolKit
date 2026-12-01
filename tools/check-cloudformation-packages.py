"""Lint actual locally exported ZIP templates offline; does not use AWS credentials.

Usage: python check-cloudformation-packages.py DEPENDENCY_DIR ZIP_DIR REPORT.json [REGIONAL_SCHEMA_ROOT]
Install a reviewed pinned cfn-lint into DEPENDENCY_DIR separately. No dependency
installation, schema download, AWS call or configuration mutation occurs here.
"""
import hashlib
import importlib.metadata
import json
from pathlib import Path
import socket
import sys
import zipfile

if len(sys.argv) not in (4, 5):
    raise SystemExit(__doc__)
dependency_dir, zip_dir, report_file = map(Path, sys.argv[1:4])
registry_root = Path(sys.argv[4]) if len(sys.argv) == 5 else None
sys.path.insert(0, str(dependency_dir.resolve()))

def no_network(*args, **kwargs):
    raise RuntimeError("Network access is disabled during local template lint")

socket.create_connection = no_network
socket.getaddrinfo = no_network
socket.socket.connect = no_network
socket.socket.connect_ex = no_network

from cfnlint.api import lint

packages = sorted(zip_dir.glob("*.zip"))
if not packages:
    raise SystemExit("No exported ZIP packages found")
results = []
for package in packages:
    with zipfile.ZipFile(package) as archive:
        template = archive.read("template.json")
        placement = json.loads(archive.read("PLACEMENT.json"))
    region = placement.get("region") or placement.get("primaryRegion")
    if not isinstance(region, str) or not region:
        raise ValueError("Every package must contain an explicit placement region")
    registry_schemas = []
    config = None
    if registry_root is not None:
        region_dir = registry_root / region
        schemas = sorted(region_dir.glob("*.json"))
        if not schemas:
            raise ValueError("No registry schemas supplied for selected region " + region)
        for schema_file in schemas:
            raw = schema_file.read_bytes()
            schema = json.loads(raw)
            if not isinstance(schema.get("typeName"), str):
                raise ValueError("Expected an unmodified CloudFormation registry schema")
            registry_schemas.append({"file": schema_file.name, "type": schema["typeName"], "sha256": hashlib.sha256(raw).hexdigest()})
        config = {"regions": [region], "registry_schemas": [str(region_dir.resolve())]}
    matches = lint(template.decode("utf-8"), regions=[region], config=config)
    results.append({
        "package": package.name,
        "sha256": hashlib.sha256(template).hexdigest(),
        "region": region,
        "resourceTypes": sorted({resource["Type"] for resource in json.loads(template)["Resources"].values()}),
        "registrySchemas": registry_schemas,
        "matches": [{"rule": match.rule.id, "message": match.message} for match in matches],
    })
report = {"tool": "cfn-lint", "version": importlib.metadata.version("cfn-lint"),
          "networkDisabled": True, "deploymentPerformed": False, "packages": results}
report_file.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
bad = sum(bool(result["matches"]) for result in results)
print(json.dumps({"tool": report["tool"], "version": report["version"], "packages": len(results), "packagesWithFindings": bad, "report": str(report_file)}))
raise SystemExit(1 if bad else 0)
