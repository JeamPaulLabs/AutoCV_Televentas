"""Esquema de comisiones / otrosí por periodo.

Fuente principal: tabla como_vamos_televentas.esquema_comisiones (ver
sql/ddl_esquema_comisiones.sql). Si la tabla aún no existe o no tiene el
periodo, se usa config/esquema_comisiones.yml como respaldo.
"""
from __future__ import annotations

import datetime as dt
from pathlib import Path

import pandas as pd
import yaml

from src.db import get_conexion
from src.ilio_repo import ESTADOS_POSITIVOS

_YML_PATH = Path(__file__).parent.parent / "config" / "esquema_comisiones.yml"


def _desde_bd(periodo: dt.date) -> dict | None:
    query = """
        SELECT otrosi_activo, documento, fecha_documento,
               meta_equipo_altas_positivas, pct_minimo_comision, reglas
        FROM como_vamos_televentas.esquema_comisiones
        WHERE periodo = %s
    """
    try:
        with get_conexion() as conn:
            cur = conn.cursor()
            cur.execute(query, (periodo.replace(day=1),))
            fila = cur.fetchone()
    except Exception:  # tabla inexistente o BD no disponible -> respaldo YAML
        return None
    if fila is None:
        return None
    activo, documento, fecha_doc, meta, pct, reglas = fila
    return {
        "otrosi_activo": activo,
        "documento": documento,
        "fecha_documento": fecha_doc.isoformat() if fecha_doc else None,
        "meta_equipo_altas_positivas": meta,
        "pct_minimo_comision": float(pct),
        "reglas": reglas or [],
    }


def _desde_yaml(periodo: dt.date) -> dict | None:
    if not _YML_PATH.exists():
        return None
    data = yaml.safe_load(_YML_PATH.read_text(encoding="utf-8")) or {}
    esquema = (data.get("periodos") or {}).get(f"{periodo:%Y-%m}")
    return {"reglas": [], **esquema} if esquema else None


def cargar_esquema(periodo: dt.date) -> dict | None:
    """Parámetros del otrosí del periodo, o None si no hay otrosí activo."""
    esquema = _desde_bd(periodo) or _desde_yaml(periodo)
    return esquema if esquema and esquema.get("otrosi_activo") else None


def _contar_positivas(df: pd.DataFrame) -> int:
    if df is None or df.empty or "nombre_estado" not in df.columns:
        return 0
    return int(df["nombre_estado"].isin(ESTADOS_POSITIVOS).sum())


def estado_otrosi(
    periodo: dt.date,
    df_cp_pcv: pd.DataFrame,
    df_billetera: pd.DataFrame | None = None,
    df_rueda: pd.DataFrame | None = None,
) -> dict | None:
    """Reglas del otrosí y avance del equipo hacia la condición general:
    altas positivas (Cuota Protegida + Plan Combo Vida + Billetera Protegida +
    Rueda Seguro) contra la meta de equipo. Así lo define el texto firmado del
    otrosí ("...independientemente del producto..."): la condición de 1.600
    NO se parte por producto, se mide sobre el total.

    `df_cp_pcv`, `df_billetera` y `df_rueda` se reciben aparte solo para poder
    mostrar un desglose informativo en el tablero (cuánto aporta cada línea de
    producto) -- no cambian el total ni la condición de cumplimiento."""
    esquema = cargar_esquema(periodo)
    if esquema is None:
        return None
    altas_cp_pcv = _contar_positivas(df_cp_pcv)
    altas_billetera = _contar_positivas(df_billetera)
    altas_rueda = _contar_positivas(df_rueda)
    altas = altas_cp_pcv + altas_billetera + altas_rueda
    # meta de equipo vacia = el otrosi no exige condicion general (octubre 2026:
    # solo cuenta el % minimo individual).
    meta = esquema.get("meta_equipo_altas_positivas") or None
    return {
        "documento": esquema.get("documento", ""),
        "fecha_documento": esquema.get("fecha_documento"),
        "reglas": esquema.get("reglas", []),
        "meta_equipo_altas_positivas": meta,
        "altas_positivas": altas,
        # Desglose informativo (no usado para el cálculo de la condición: el
        # otrosí la mide sobre el total, sin distinguir producto).
        "desglose": {
            "cp_pcv": altas_cp_pcv,
            "billetera": altas_billetera,
            "rueda_seguro": altas_rueda,
        },
        "pct_avance": altas / meta if meta else 0.0,
        "pct_minimo_comision": esquema["pct_minimo_comision"],
        "condicion_equipo": meta is not None,
        "condicion_equipo_cumplida": meta is None or altas >= meta,
    }


def factor_meta(otrosi: dict | None) -> float:
    """Fracción de la meta individual desde la que se habilita la comisión: el
    % mínimo del otrosí cuando su condición (si la tiene) está cumplida; 1.0
    (meta completa) si no hay otrosí o no se cumplió la condición del equipo.

    LIMITACION (diciembre 2026): este modelo solo sabe aplicar "% de la meta
    individual". El otrosí de diciembre 2026 (ver config/esquema_comisiones.yml,
    periodo "2026-12") no es eso -- es una tabla plana de pólizas (75/90 para
    Vanti general, 50/60 para Rueda Seguro) más un bono fijo aparte para la
    Coordinación Comercial. Por eso ese periodo queda cargado con
    pct_minimo_comision=1.0 (sin efecto real sobre el cálculo) solo para que
    el texto del otrosí se muestre al asesor; el % de cumplimiento que calcula
    esta función en diciembre NO refleja la condición real firmada. Para
    calcularla de verdad hace falta un modelo nuevo (tabla por pólizas), no
    un ajuste de este factor."""
    if otrosi and otrosi.get("condicion_equipo_cumplida"):
        return float(otrosi["pct_minimo_comision"])
    return 1.0
