# -*- coding: utf-8 -*-
"""Automatización temporal para cargar canceladas/auditorías desde OneDrive.

Se ejecuta periódicamente desde el Programador de tareas de Windows:
- Revisa si el Excel de OneDrive cambió (mtime + tamaño) desde la última carga
  exitosa. Si no cambió, sale inmediatamente sin tocar la BD.
- Si cambió, ejecuta src/cargar_canceladas.py para:
    * El mes en curso (YYYY-MM).
    * El mes anterior durante los primeros 10 días del mes (cierre/rezago de
      auditorías).
- Registra el resultado en logs/auto_canceladas.log.

Uso manual:
    py scripts/auto_cargar_canceladas.py
    py scripts/auto_cargar_canceladas.py --forzar
"""
from __future__ import annotations

import argparse
import datetime as dt
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from src.cargar_canceladas import ARCHIVO_DEFAULT

LOG_DIR = ROOT / "logs"
LOG_FILE = LOG_DIR / "auto_canceladas.log"
STATE_FILE = LOG_DIR / "auto_canceladas_state.json"
MAX_LOG_BYTES = 1_000_000  # ~1 MB
DIAS_MES_ANTERIOR = 10


def _log(msg: str) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    if LOG_FILE.exists() and LOG_FILE.stat().st_size > MAX_LOG_BYTES:
        backup = LOG_DIR / "auto_canceladas.log.old"
        if backup.exists():
            backup.unlink()
        LOG_FILE.rename(backup)
    ts = dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with LOG_FILE.open("a", encoding="utf-8") as f:
        f.write(f"[{ts}] {msg}\n")


def _leer_estado() -> dict:
    if not STATE_FILE.exists():
        return {}
    try:
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        return {}


def _guardar_estado(estado: dict) -> None:
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(estado, indent=2, ensure_ascii=False), encoding="utf-8")


def _periodos_a_cargar(hoy: dt.date) -> list[str]:
    periodos = [hoy.strftime("%Y-%m")]
    if hoy.day <= DIAS_MES_ANTERIOR:
        ultimo_dia_mes_ant = hoy.replace(day=1) - dt.timedelta(days=1)
        periodos.insert(0, ultimo_dia_mes_ant.strftime("%Y-%m"))
    return periodos


def main() -> int:
    ap = argparse.ArgumentParser(description="Carga automática de canceladas si cambió el Excel.")
    ap.add_argument("--forzar", action="store_true", help="Ejecuta la carga aunque el archivo no haya cambiado.")
    ap.add_argument("--archivo", default=ARCHIVO_DEFAULT, help="Ruta al Excel de canceladas.")
    args = ap.parse_args()

    archivo = Path(args.archivo)
    if not archivo.exists():
        _log(f"AVISO: no se encontró el archivo {archivo}")
        return 1

    stat = archivo.stat()
    firma_actual = {
        "mtime": round(stat.st_mtime, 2),
        "size": stat.st_size,
        "archivo": str(archivo),
    }

    estado = _leer_estado()
    if (
        not args.forzar
        and estado.get("mtime") == firma_actual["mtime"]
        and estado.get("size") == firma_actual["size"]
        and estado.get("archivo") == firma_actual["archivo"]
    ):
        return 0

    hoy = dt.date.today()
    periodos = _periodos_a_cargar(hoy)
    _log(
        f"Cambio detectado en {archivo.name} "
        f"(modificado {dt.datetime.fromtimestamp(stat.st_mtime):%Y-%m-%d %H:%M:%S}, "
        f"{stat.st_size:,} bytes). Periodos: {', '.join(periodos)}"
    )

    creationflags = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    script_carga = ROOT / "src" / "cargar_canceladas.py"
    todo_ok = True

    for periodo in periodos:
        cmd = [sys.executable, str(script_carga), "--periodo", periodo, "--archivo", str(archivo)]
        try:
            res = subprocess.run(
                cmd,
                cwd=str(ROOT),
                capture_output=True,
                text=True,
                timeout=300,
                creationflags=creationflags,
            )
            salida = (res.stdout or "").strip()
            errores = (res.stderr or "").strip()
            resumen_lineas = " | ".join(
                line.strip()
                for line in salida.splitlines()
                if any(k in line for k in ("Hoja ", "Filas escritas", "AVISO:", "Sin canceladas", "OK"))
            )
            if res.returncode == 0:
                _log(f"  [{periodo}] OK -> {resumen_lineas or 'completado'}")
            else:
                todo_ok = False
                _log(f"  [{periodo}] ERROR (code={res.returncode}): {errores or salida}")
        except Exception as e:
            todo_ok = False
            _log(f"  [{periodo}] EXCEPCION: {e}")

    if todo_ok:
        firma_actual["ultima_carga"] = dt.datetime.now().isoformat(timespec="seconds")
        firma_actual["periodos"] = periodos
        _guardar_estado(firma_actual)
        return 0
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
