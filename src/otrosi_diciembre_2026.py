"""Cálculo del otrosí de diciembre 2026 (3 documentos firmados, Xuma, Barranquilla
15-dic-2026): tabla plana por pólizas en estado positiva, distinta del modelo
"% de la meta individual" que usa el resto del año (ver src/comisiones.py,
src/calculo.py). Diciembre no cabe en ese modelo, así que vive aparte aquí.

Interpretación de los documentos (ver fotos del otrosí compartidas en el chat
del 2026-12-18; no hay versión digital aparte):

1. Equipo Vanti general (Cuota Protegida + Plan Combo Vida + Billetera
   Protegida): gate de equipo = 1.500 altas positivas totales Y 195 ventas
   "Plan 2" -- el otrosí dice expresamente "se incluirán las ventas del
   producto Billetera Protegida" para esa medición de 195, así que Billetera
   cuenta como Plan 2 para el gate. Si se cumple, cada asesor cobra según su
   propio conteo de pólizas positivas desde la 75 (75->$225.000,
   90->$450.000), MÁS un extra por cada venta Plan 2 propia (al doble de
   tarifa: +$3.000 en el tramo 75, +$5.000 en el tramo 90). Así se lee "el
   valor a pagar de la tabla corresponde al número de pólizas del nivel
   multiplicado por el valor por póliza, SIN incluir ventas de Plan 2": el
   valor base de la tabla es a tarifa ordinaria; el Plan 2 se paga aparte.
2. Equipo Rueda Seguro (Breiner y Konny): el otrosí define "el equipo de
   Televentas" en su propio objeto (punto 1) como "el equipo... que maneja
   el producto Rueda Seguro" -- es decir, ahí mismo acota el término a
   Breiner + Konny, no al equipo completo de Televentas. El gate de 100
   altas es de ese subequipo, no de los 1.500 generales. Misma mecánica de
   tabla (50->$150.000, 60->$300.000) + extra por Plan 2 de Rueda Seguro.
3. Coordinación Comercial (Martha Carvajal): si no cumple su meta principal
   (2.600 ventas / $960.000), cobra un bono único de $500.000 si el equipo
   de Televentas llega a 1.500 ventas positivas de productos ZURICH en
   diciembre. Ilio no distingue aseguradora en los datos que lee este
   proyecto, así que aquí se aproxima con el mismo total de altas positivas
   del equipo general (CP + PCV + Billetera + Rueda Seguro) -- si esto no es
   exactamente "productos Zurich", hay que ajustarlo cuando se confirme.

ADVERTENCIA: esto es una primera implementación a partir de la lectura del
documento firmado, no un cálculo ya validado con Coordinación Comercial o
Finanzas. Antes de usarlo para pagar nómina real, confirmar en particular si
Billetera Protegida debe contar o no en el conteo INDIVIDUAL de pólizas
(75/90) de cada asesor del equipo Vanti general -- el documento solo la
menciona para el gate de 195, no para el conteo individual; aquí se asume que
sí cuenta, igual que en el acumulado general que ya usa el resto del año (ver
src/ilio_repo.py, "billetera se analiza con la meta").
"""
from __future__ import annotations

import pandas as pd

from src.ilio_repo import ESTADOS_POSITIVOS, es_billetera, es_rueda_seguro
from src.metas_repo import normalizar_nombre

RS_ASESORES_NORM = {
    normalizar_nombre("BREINER STEVEN CATANO SALAZAR"),
    normalizar_nombre("KONNY JORLANO ARGUMEDO PACHECO"),
}

GATE_EQUIPO_GENERAL_ALTAS = 1500
GATE_EQUIPO_GENERAL_PLAN2 = 195
GATE_RUEDA_SEGURO_ALTAS = 100
BONO_COORDINADORA = 500_000
GATE_COORDINADORA_ALTAS = 1500

# (nivel_polizas, valor_base_tabla, extra_por_poliza_plan2), de mayor a menor
TABLA_VANTI_GENERAL = [(90, 450_000, 5_000), (75, 225_000, 3_000)]
TABLA_RUEDA_SEGURO = [(60, 300_000, 5_000), (50, 150_000, 3_000)]


def _es_plan2(df: pd.DataFrame) -> pd.Series:
    return df["plan"].fillna("").astype(str).str.upper().str.contains("PLAN 2")


def _positivas(df: pd.DataFrame) -> pd.DataFrame:
    return df[df["nombre_estado"].isin(ESTADOS_POSITIVOS)]


def meta_individual(asesor_norm: str) -> int:
    """Umbral mínimo de pólizas positivas propias (desde su propio producto:
    Vanti general o Rueda Seguro) para activar el primer nivel de la tabla
    del bono de diciembre: 75 para el equipo Vanti general, 50 para el
    subequipo Rueda Seguro. Esto es aparte de la meta normal (meta_escala_1
    del acta) y solo se activa si además el equipo/subequipo llega a su gate
    (ver gate_vanti_general / gate_rueda_seguro)."""
    tabla = TABLA_RUEDA_SEGURO if asesor_norm in RS_ASESORES_NORM else TABLA_VANTI_GENERAL
    return tabla[-1][0]


def gate_para_asesor(asesor_norm: str, resultado: dict) -> dict:
    """De calcular_otrosi_diciembre_2026(), el gate de equipo que le aplica a
    este asesor según su producto (Rueda Seguro o Vanti general)."""
    return resultado["gate_rueda_seguro"] if asesor_norm in RS_ASESORES_NORM else resultado["gate_vanti_general"]


def _pago_por_tabla(n_polizas: int, n_plan2: int, tabla: list[tuple[int, int, int]]) -> tuple[int, int]:
    """(nivel alcanzado, pago total) para un asesor: busca el nivel más alto que
    alcanza con su total de pólizas (ordinarias + Plan2, cada Plan2 cuenta 1),
    y le suma el extra de Plan2 (solo hasta las pólizas Plan2 que caben dentro
    del nivel alcanzado, igual que el resto de pólizas)."""
    for nivel, base, extra in tabla:
        if n_polizas >= nivel:
            n_plan2_en_nivel = min(n_plan2, nivel)
            return nivel, base + n_plan2_en_nivel * extra
    return 0, 0


def calcular_otrosi_diciembre_2026(df_ventas: pd.DataFrame) -> dict:
    """df_ventas: igual formato que leer_televentas() (CP + PCV + Billetera +
    Rueda Seguro juntos, con columnas asesor, producto, plan, nombre_estado).
    Devuelve el estado de los 3 gates y, si se cumplen, el detalle por asesor."""
    df = df_ventas.copy()
    df["asesor_norm"] = df["asesor"].map(normalizar_nombre)
    pos = _positivas(df)

    es_rs = es_rueda_seguro(pos)
    pos_rs = pos[es_rs]
    pos_general = pos[~es_rs]  # Cuota Protegida + Plan Combo Vida + Billetera

    altas_equipo_general = int(len(pos_general))
    plan2_general = int((_es_plan2(pos_general) | es_billetera(pos_general)).sum())
    gate_general = altas_equipo_general >= GATE_EQUIPO_GENERAL_ALTAS and plan2_general >= GATE_EQUIPO_GENERAL_PLAN2

    pos_rs_subequipo = pos_rs[pos_rs["asesor_norm"].isin(RS_ASESORES_NORM)]
    altas_rs_subequipo = int(len(pos_rs_subequipo))
    gate_rueda_seguro = altas_rs_subequipo >= GATE_RUEDA_SEGURO_ALTAS

    altas_totales_equipo = int(len(pos))  # aproximación a "ventas positivas Zurich" (ver advertencia arriba)
    gate_coordinadora = altas_totales_equipo >= GATE_COORDINADORA_ALTAS

    detalle = []
    if gate_general:
        for asesor_norm, grupo in pos_general.groupby("asesor_norm"):
            n_polizas = len(grupo)
            n_plan2 = int(_es_plan2(grupo).sum())
            nivel, pago = _pago_por_tabla(n_polizas, n_plan2, TABLA_VANTI_GENERAL)
            if nivel:
                detalle.append({
                    "asesor": grupo["asesor"].iloc[0], "equipo": "VANTI GENERAL",
                    "polizas_positivas": n_polizas, "polizas_plan2": n_plan2,
                    "nivel_alcanzado": nivel, "pago": pago,
                })
    if gate_rueda_seguro:
        for asesor_norm, grupo in pos_rs_subequipo.groupby("asesor_norm"):
            n_polizas = len(grupo)
            n_plan2 = int(_es_plan2(grupo).sum())
            nivel, pago = _pago_por_tabla(n_polizas, n_plan2, TABLA_RUEDA_SEGURO)
            if nivel:
                detalle.append({
                    "asesor": grupo["asesor"].iloc[0], "equipo": "RUEDA SEGURO",
                    "polizas_positivas": n_polizas, "polizas_plan2": n_plan2,
                    "nivel_alcanzado": nivel, "pago": pago,
                })

    return {
        "tablas": {
            "vanti_general": [
                {"nivel": n, "pago_base": b, "extra_plan2": e} for n, b, e in reversed(TABLA_VANTI_GENERAL)
            ],
            "rueda_seguro": [
                {"nivel": n, "pago_base": b, "extra_plan2": e} for n, b, e in reversed(TABLA_RUEDA_SEGURO)
            ],
        },
        "bono_coordinadora_valor": BONO_COORDINADORA,
        "gate_vanti_general": {
            "cumplida": gate_general,
            "altas_positivas": altas_equipo_general, "meta_altas": GATE_EQUIPO_GENERAL_ALTAS,
            "plan2": plan2_general, "meta_plan2": GATE_EQUIPO_GENERAL_PLAN2,
        },
        "gate_rueda_seguro": {
            "cumplida": gate_rueda_seguro,
            "altas_positivas": altas_rs_subequipo, "meta_altas": GATE_RUEDA_SEGURO_ALTAS,
        },
        "bono_coordinadora": {
            "cumplida": gate_coordinadora,
            "altas_positivas": altas_totales_equipo, "meta_altas": GATE_COORDINADORA_ALTAS,
            "pago": BONO_COORDINADORA if gate_coordinadora else 0,
        },
        "detalle_asesores": sorted(detalle, key=lambda d: -d["pago"]),
    }
