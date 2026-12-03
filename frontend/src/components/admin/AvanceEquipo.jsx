import { fmtMoney, fmtNumero, fmtPct } from "../../utils/formato";
import { SEMAFORO, nivelSemaforo } from "../../utils/semaforo";

function Dato({ label, value, sub }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wide text-white/70">{label}</div>
      <div className="text-lg font-bold text-white tabular-nums leading-tight">{value}</div>
      {sub && <div className="text-[10px] text-white/65">{sub}</div>}
    </div>
  );
}

/** Chip compacto "etiqueta: valor" (con referencia opcional "/ meta"). Usado
 * para el resumen del otrosí sin ocupar una fila completa por dato. */
function Chip({ etiqueta, valor, referencia, titulo, cumplida }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2 py-1 text-[11px] text-white/85 whitespace-nowrap"
      title={titulo}
    >
      <span className="text-white/60">{etiqueta}</span>
      <span className="font-semibold tabular-nums text-white">
        {valor}
        {referencia ? ` / ${referencia}` : ""}
      </span>
      {cumplida && <span className="text-xuma-green-dark" aria-hidden="true">✓</span>}
    </span>
  );
}

/** % ideal del equipo = promedio de los % ideal de cada asesor ponderado por su meta. */
function idealEquipo(asesores) {
  const conMeta = asesores.filter((a) => a.meta_mes > 0);
  const metaTotal = conMeta.reduce((s, a) => s + a.meta_mes, 0);
  if (!metaTotal) return 0;
  return conMeta.reduce((s, a) => s + a.meta_mes * a.pct_cump_ideal, 0) / metaTotal;
}


/** Avance del equipo. Sin otrosí: acumulado de todos los estados contra la suma
 * de las metas individuales. Con otrosí vigente la meta es la del equipo
 * (meta_equipo_altas_positivas) y solo cuentan las altas positivas, igual que
 * la tarjeta del otrosí y la condición de comisión (src/comisiones.py). */
export default function AvanceEquipo({ data }) {
  const cal = data.calendario;
  const otrosi = data.otrosi;
  const { meta_total, acumulado_total, forecast_total } = data.resumen_equipo;
  // Hay otrosís (octubre) sin condición general de equipo: ahí el avance es el de
  // siempre y el otrosí solo baja la meta individual.
  const condEquipo = Boolean(otrosi) && otrosi.condicion_equipo !== false;

  // Sin condición de equipo, el otrosí solo baja la meta: se mide contra la meta ajustada.
  const metaAjustadaTotal = data.resumen_equipo.meta_ajustada_total ?? meta_total;
  const meta = condEquipo ? otrosi.meta_equipo_altas_positivas : metaAjustadaTotal;
  const acumulado = condEquipo ? otrosi.altas_positivas : acumulado_total;
  const pct = condEquipo ? otrosi.pct_avance : meta ? acumulado_total / meta : 0;
  // Con otrosí no hay forecast individual de altas positivas: se proyecta al
  // ritmo actual (lineal sobre los días laborados), y así se rotula.
  const proyeccion = condEquipo
    ? cal.dias_laborados > 0
      ? (acumulado / cal.dias_laborados) * cal.dias_colectivo
      : acumulado
    : forecast_total;
  const pctProyeccion = meta ? proyeccion / meta : 0;
  const ideal = idealEquipo(data.asesores);
  const nivel = SEMAFORO[nivelSemaforo(pct, ideal)];

  // Ajuste de meta: con la condición del equipo cumplida, la comisión se habilita
  // desde pct_minimo_comision de la meta individual (en vez del 100%).
  const metaAjustada = otrosi ? meta_total * otrosi.pct_minimo_comision : meta_total;
  const pctSobreAjustada = metaAjustada ? acumulado_total / metaAjustada : 0;

  const faltan = condEquipo ? Math.max(otrosi.meta_equipo_altas_positivas - otrosi.altas_positivas, 0) : 0;
  const porDia = cal.dias_por_laborar > 0 ? Math.ceil(faltan / cal.dias_por_laborar) : faltan;

  const desglose = otrosi?.desglose;

  return (
    <div className="glass rounded-2xl px-5 py-3 mb-3">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-white/70">
            Avance del equipo{condEquipo ? " · altas positivas (otrosí)" : ""} · corte al {data.fecha_corte}
          </div>
          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-white tabular-nums">{fmtNumero(acumulado)}</span>
            <span className="text-base text-white/70 tabular-nums">/ {fmtNumero(meta)}</span>
          </div>
        </div>
        <div className="text-right" title={nivel.texto}>
          <div className="text-2xl font-extrabold tabular-nums" style={{ color: nivel.colorTexto }}>
            <span aria-hidden="true">{nivel.icono}</span> {fmtPct(pct)}
          </div>
          <div className="text-[10px] text-white/70">Ideal a la fecha: {fmtPct(ideal)}</div>
        </div>
      </div>

      <div className="relative mt-2 h-2 bg-white/10 rounded-full" role="img" aria-label={`Cumplimiento ${fmtPct(pct)}, ideal ${fmtPct(ideal)}`}>
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pct * 100, 100)}%`, background: nivel.color }} />
        <div
          className="absolute -top-1 -bottom-1 w-0.5 bg-white"
          style={{ left: `${Math.min(ideal * 100, 100)}%` }}
          title={`Ideal a la fecha ${fmtPct(ideal)}`}
        />
      </div>

      {otrosi && (
        <p className="mt-1.5 text-[11px] text-white/80">
          {!condEquipo
            ? `Otrosí vigente: la comisión se habilita desde el ${fmtPct(otrosi.pct_minimo_comision)} de la meta individual, sin exigir una meta general del equipo.`
            : otrosi.condicion_equipo_cumplida
            ? `Condición del equipo cumplida: la comisión se habilita desde el ${fmtPct(otrosi.pct_minimo_comision)} de la meta individual.`
            : `Faltan ${fmtNumero(faltan)} altas positivas para habilitar la comisión del equipo` +
              (cal.dias_por_laborar > 0 ? ` (≈ ${fmtNumero(porDia)} por día en los ${cal.dias_por_laborar} días que quedan).` : ".")}
        </p>
      )}

      {/* Dos familias de números distintas -- antes se veían en una sola fila
          y se confundían entre sí (ambas hablan de "equipo" pero no son la
          misma meta): la suma de metas individuales (referencia de comisión
          por asesor) vs. el desglose de las 1.600 altas del otrosí (que
          siempre se miden sobre el total de las 4 líneas de producto, nunca
          por separado -- ver src/comisiones.py). Separadas en dos filas con
          su propia etiqueta para que no se lean como lo mismo. */}
      {otrosi && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wide text-white/50">Metas individuales:</span>
          <Chip
            etiqueta="Suma de metas"
            valor={fmtNumero(meta_total)}
            titulo="Suma de las metas individuales de todos los asesores (100%, referencia aparte de las 1.600 del otrosí)"
          />
          <Chip
            etiqueta={`Meta ajustada (${fmtPct(otrosi.pct_minimo_comision)})`}
            valor={fmtNumero(metaAjustada)}
            titulo={`Umbral individual para habilitar comisión si el equipo cumple las 1.600. Llevamos ${fmtPct(pctSobreAjustada)} sobre esa meta ajustada (${fmtNumero(acumulado_total)} de ${fmtNumero(metaAjustada)}, todos los estados)`}
            cumplida={!condEquipo || otrosi.condicion_equipo_cumplida}
          />
        </div>
      )}

      {desglose && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] uppercase tracking-wide text-white/50" title="Las 1.600 se miden sobre el total de estas 3 líneas juntas, no cada una por separado">
            Otrosí 1.600, por producto:
          </span>
          <Chip
            etiqueta="CP + Combo Vida"
            valor={fmtNumero(desglose.cp_pcv)}
            titulo="Altas positivas de Cuota Protegida y Plan Combo Vida en el periodo. Suma junto con Billetera y Rueda Seguro a las 1.600 del equipo (no tiene meta propia)"
          />
          <Chip
            etiqueta="Billetera"
            valor={fmtNumero(desglose.billetera)}
            referencia="150"
            titulo="Altas positivas de Billetera Protegida. 150 es una referencia informativa, no una meta aparte: también suma a las 1.600 del equipo"
          />
          <Chip
            etiqueta="Rueda Seguro"
            valor={fmtNumero(desglose.rueda_seguro)}
            referencia="150"
            titulo="Altas positivas de Rueda Seguro. 150 es una referencia informativa, no una meta aparte: también suma a las 1.600 del equipo"
          />
        </div>
      )}

      <div className="mt-2.5 grid grid-cols-2 md:grid-cols-4 gap-3">
        <Dato
          label={condEquipo ? "Al ritmo actual cerramos en" : "Forecast de cierre"}
          value={fmtNumero(proyeccion)}
          sub={`${fmtPct(pctProyeccion)} de la meta`}
        />
        <Dato label="Facturación SERVI" value={fmtMoney(data.kpis.total_facturacion)} />
        <Dato label="Ventas totales" value={fmtNumero(data.kpis.total_ventas)} sub={condEquipo ? "todos los estados" : undefined} />
        <Dato label="Días laborados" value={`${cal.dias_laborados} / ${cal.dias_colectivo}`} sub={`${cal.dias_por_laborar} por laborar`} />
      </div>
    </div>
  );
}
