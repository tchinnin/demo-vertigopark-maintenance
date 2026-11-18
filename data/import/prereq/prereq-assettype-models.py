#!/usr/bin/env python3
"""
Téléverse les modèles 3D (.glb) générés dans les colonnes Fichier des types d'équipement.

    python3 data/import/prereq/prereq-assettype-models.py [--stage dev] [--dry-run]

Pour chaque ligne de tchinnin_vtgmnt_assettype qui a un tchinnin_modelurl (ex. "/models/grand-huit-looping.glb") :
  - 3d-models/output/<nom>.glb      → tchinnin_modelfile
  - 3d-models/output/<nom>-lod.glb  → tchinnin_lodmodelfile
Les fichiers absents sont ignorés (types dont le modèle n'est pas encore généré).

Idempotent : chaque upload remplace le fichier existant ; relancer le script donne le même état.
Authentification : jeton Azure CLI (`az login --tenant <TENANT_ID>`), environnement lu dans .env.<stage>.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[3]
MODELS_DIR = ROOT / "3d-models" / "output"
TABLE_SET = "tchinnin_vtgmnt_assettypes"
COLUMNS = {"": "tchinnin_modelfile", "-lod": "tchinnin_lodmodelfile"}


def read_env(stage: str) -> dict[str, str]:
    path = ROOT / f".env.{stage}"
    env: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line and not line.startswith("#") and "=" in line:
            k, v = line.split("=", 1)
            env[k.strip()] = v.strip()
    if env.get("ENVIRONMENT_STAGE") != stage or not env.get("DATAVERSE_URL"):
        sys.exit(f"{path.name} : ENVIRONMENT_STAGE={stage} et DATAVERSE_URL attendus")
    return env


def token(url: str, tenant: str | None) -> str:
    cmd = ["az", "account", "get-access-token", "--resource", url, "--query", "accessToken", "-o", "tsv"]
    if tenant:
        # Compte du tenant du projet, même si le compte par défaut d'az est ailleurs :
        # on cible un abonnement de ce tenant (az choisit alors le bon compte).
        subs = subprocess.run(
            ["az", "account", "list", "--all", "--query", f"[?tenantId=='{tenant}'].id | [0]", "-o", "tsv"],
            capture_output=True, text=True,
        ).stdout.strip()
        cmd += ["--subscription", subs] if subs else ["--tenant", tenant]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        sys.exit(f"Jeton Azure CLI indisponible — lancez `az login --tenant {tenant}`.\n{res.stderr.strip()}")
    return res.stdout.strip()


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--stage", default="dev", choices=["dev", "uat", "prod"])
    ap.add_argument("--dry-run", action="store_true", help="liste les uploads sans rien écrire")
    args = ap.parse_args()

    env = read_env(args.stage)
    base = env["DATAVERSE_URL"].rstrip("/")
    api = f"{base}/api/data/v9.2"
    s = requests.Session()
    s.headers.update({"Authorization": f"Bearer {token(base, env.get('TENANT_ID'))}", "OData-Version": "4.0", "OData-MaxVersion": "4.0"})

    print(f"Environnement : {base} ({args.stage}){' — simulation' if args.dry_run else ''}")
    r = s.get(f"{api}/{TABLE_SET}", params={"$select": "tchinnin_code,tchinnin_name,tchinnin_modelurl", "$filter": "tchinnin_modelurl ne null"})
    r.raise_for_status()
    rows = r.json()["value"]

    uploaded = skipped = 0
    for row in sorted(rows, key=lambda x: x["tchinnin_code"]):
        stem = Path(row["tchinnin_modelurl"]).stem
        for suffix, column in COLUMNS.items():
            f = MODELS_DIR / f"{stem}{suffix}.glb"
            label = f"{row['tchinnin_code']} {row['tchinnin_name']:<24} {column:<22} {f.name}"
            if not f.exists():
                skipped += 1
                continue
            data = f.read_bytes()
            if args.dry_run:
                print(f"  ~ {label} ({len(data) // 1024} Ko)")
                uploaded += 1
                continue
            # Upload en une requête (< 128 Mo) — clé alternative tchinnin_code
            u = s.patch(
                f"{api}/{TABLE_SET}(tchinnin_code='{row['tchinnin_code']}')/{column}",
                data=data,
                headers={"Content-Type": "application/octet-stream", "x-ms-file-name": f.name, "If-Match": "*"},
            )
            if u.status_code >= 300:
                sys.exit(f"  ✗ {label} : HTTP {u.status_code} {u.text[:300]}")
            print(f"  ✓ {label} ({len(data) // 1024} Ko)")
            uploaded += 1

    print(f"{uploaded} fichier(s) {'à téléverser' if args.dry_run else 'téléversé(s)'}, {skipped} modèle(s) absent(s) ignoré(s).")


if __name__ == "__main__":
    main()
