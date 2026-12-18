import StatTile from "../StatTile";
import { fmtMoney, fmtNumero, fmtPct } from "../../utils/formato";
import { SEMAFORO, nivelSemaforo } from "../../utils/semaforo";

/** Etiqueta pequeña para agrupar un puñado de StatTile bajo un mismo tema.
 * Va en línea (etiqueta + tarjetas lado a lado) en vez de en su propia fila,
 * para que los tres grupos quepan juntos sin estirar la tarjeta hacia abajo. */
function Grupo({ titulo, titulo2, children }) {
  return (
    <div className="flex items-center gap-2 flex-wrap" title={titulo2}>
      <span className="text-[9px] uppercase tracking-wide text-white/40 whitespace-nowrap">{titulo}</span>
      <div className="flex gap-1.5 flex-wrap">{children}</div>
    </div>
  );
}

function Separador() {
  return <div className="hidden sm:block w-px self-stretch bg-white/10" />;
}

/** % ideal del equipo = promedio de los % ideal de cada asesor ponderado por su meta. */
function idealEquipo(asesores) {
  const conMeta = asesores.filter((a) => a.meta_mes > 0);
  const metaTotal = conMeta.reduce((s, a) => s + a.meta_mes, 0);
  if (!metaTotal) return 0;
  return conMeta.reduce((s, a) => s + a.meta_mes * a.pct_cump_ideal, 0) / metaTotal;
}

/** Barra de progreso de un gate (umbral de equipo) de diciembre, con su
 * segundo requisito (Plan 2) si lo tiene. */
function GateBarra({ titulo, gate, metaPlan2Label }) {
  const pct = gate.meta_altas ? gate.altas_positivas / gate.meta_altas : 0;
  const pctPlan2 = metaPlan2Label && gate.meta_plan2 ? gate.plan2 / gate.meta_plan2 : null;
  return (
    <div className="flex-1 min-w-[200px]">
      <div className="flex items-center justify-between gap-2 text-[11px] text-white/80 mb-0.5">
        <span className="font-semibold">{titulo}</span>
        <span className={gate.cumplida ? "text-xuma-green-dark font-bold" : "tabular-nums"}>
          {gate.cumplida ? "✓ cumplido" : `${fmtNumero(gate.altas_positivas)} / ${fmtNumero(gate.meta_altas)}`}
        </span>
      </div>
      <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${Math.min(pct * 100, 100)}%`, background: gate.cumplida ? "#00cd93" : "#8b90a8" }} />
      </div>
      {pctPlan2 != null && (
        <div className="mt-1 flex items-center justify-between gap-2 text-[10px] text-white/60">
          <span>{metaPlan2Label}</span>
          <span className="tabular-nums">{fmtNumero(gate.plan2)} / {fmtNumero(gate.meta_plan2)}</span>
        </div>
      )}
    </div>
  );
}

/** Avance hacia los gates del bono de diciembre 2026 (ver
 * src/otrosi_diciembre_2026.py): no hay una sola meta de equipo -- son 2
 * gates independientes (Vanti general y Rueda Seguro) más el bono aparte de
 * Coordinación Comercial. Reemplaza el bloque "acumulado/meta" genérico. */
function GatesDiciembre({ otrosi, fechaCorte }) {
  const g = otrosi.gate_vanti_general;
  const rs = otrosi.gate_rueda_seguro;
  const bc = otrosi.bono_coordinadora;
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-white/70 whitespace-nowrap">
        Bono de diciembre (otrosí) · corte al {fechaCorte}
      </div>
      <div className="mt-1.5 flex items-start gap-4 flex-wrap">
        <GateBarra titulo="Vanti general" gate={g} metaPlan2Label="Plan 2 (incl. Billetera)" />
        <GateBarra titulo="Rueda Seguro" gate={rs} />
      </div>
      <p className="mt-1.5 text-[11px] text-white/80">
        {g.cumplida || rs.cumplida
          ? "Al menos un gate ya está cumplido: los asesores de ese grupo ya cobran su bono según su propio nivel de pólizas."
          : "Ningún gate está cumplido todavía: por ahora nadie cobra el bono de diciembre, aunque ya alcance su umbral individual."}
        {" "}Bono aparte de Coordinación Comercial: {fmtNumero(bc.altas_positivas)} / {fmtNumero(bc.meta_altas)} altas
        {bc.cumplida ? ` · ✓ ${fmtMoney(bc.pago)}` : " (sin cumplir)"}.
      </p>
    </div>
  );
}


/** Avance del equipo. Sin otrosí: acumulado de todos los estados contra la suma
 * de las metas individuales. Con otrosí vigente la meta es la del equipo
 * (meta_equipo_altas_positivas) y solo cuentan las altas positivas, igual que
 * la tarjeta del otrosí y la condición de comisión (src/comisiones.py). */
export default function AvanceEquipo({ data }) {
  const cal = data.calendario;
  const otrosi = data.otrosi;
  const { meta_total, acumulado_total, forecast_total } = data.resumen_equipo;
  // Diciembre 2026: el otrosí no es una meta general de altas que baja la meta
  // individual -- paga un bono aparte, gatillado por 2 gates propios (Vanti
  // general 1.500+195 Plan2, Rueda Seguro 100), ver AvanceEquipoDiciembre más
  // abajo. El resto del año sigue la lógica de siempre.
  const esTablaPolizas = otrosi?.meta_tipo === "tabla_polizas";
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
    <div className="glass rounded-2xl px-5 py-2.5 mb-3">
      {esTablaPolizas ? (
        <GatesDiciembre otrosi={otrosi} fechaCorte={data.fecha_corte} />
      ) : (
        <>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-baseline gap-3">
              <div className="text-[11px] uppercase tracking-wide text-white/70 whitespace-nowrap">
                Avance del equipo{condEquipo ? " · altas positivas (otrosí)" : ""} · corte al {data.fecha_corte}
              </div>
              <span className="text-2xl font-extrabold text-white tabular-nums">{fmtNumero(acumulado)}</span>
              <span className="text-sm text-white/70 tabular-nums">/ {fmtNumero(meta)}</span>
            </div>
            <div className="flex items-center gap-2" title={nivel.texto}>
              <span className="text-[10px] text-white/70">Ideal: {fmtPct(ideal)}</span>
              <div className="text-xl font-extrabold tabular-nums" style={{ color: nivel.colorTexto }}>
                <span aria-hidden="true">{nivel.icono}</span> {fmtPct(pct)}
              </div>
            </div>
          </div>

          <div className="relative mt-1.5 h-1.5 bg-white/10 rounded-full" role="img" aria-label={`Cumplimiento ${fmtPct(pct)}, ideal ${fmtPct(ideal)}`}>
            <div className="h-full rounded-full transition-all" style={{ width: `${Math.min(pct * 100, 100)}%`, background: nivel.color }} />
            <div
              className="absolute -top-1 -bottom-1 w-0.5 bg-white"
              style={{ left: `${Math.min(ideal * 100, 100)}%` }}
              title={`Ideal a la fecha ${fmtPct(ideal)}`}
            />
          </div>

          {otrosi && (
            <p className="mt-1 text-[11px] text-white/80">
              {!condEquipo
                ? `Otrosí vigente: la comisión se habilita desde el ${fmtPct(otrosi.pct_minimo_comision)} de la meta individual, sin exigir una meta general del equipo.`
                : otrosi.condicion_equipo_cumplida
                ? `Condición del equipo cumplida: la comisión se habilita desde el ${fmtPct(otrosi.pct_minimo_comision)} de la meta individual.`
                : `Faltan ${fmtNumero(faltan)} altas positivas para habilitar la comisión del equipo` +
                  (cal.dias_por_laborar > 0 ? ` (≈ ${fmtNumero(porDia)} por día en los ${cal.dias_por_laborar} días que quedan).` : ".")}
            </p>
          )}
        </>
      )}

      {/* Los tres grupos van en una sola fila (con separador vertical), no cada
          uno en su propia fila, para que la tarjeta no crezca hacia abajo y
          empuje el resto del tablero fuera de la primera pantalla. Siguen
          siendo grupos aparte porque son familias de números distintas: la
          suma de metas individuales (referencia de comisión por asesor) vs.
          el desglose de las 1.600 altas del otrosí (que siempre se miden
          sobre el total de las 4 líneas de producto, nunca por separado --
          ver src/comisiones.py) vs. el cierre proyectado. */}
      <div className="mt-2 flex items-stretch gap-3 flex-wrap">
        {otrosi && (
          <Grupo titulo="Metas individuales" titulo2={esTablaPolizas ? "El bono de diciembre es aparte: no cambia la meta ni la comisión base" : undefined}>
            <StatTile compact label="Suma de metas" value={fmtNumero(meta_total)} sub="100% · todos" />
            {!esTablaPolizas && (
              <StatTile
                compact
                label={`Meta ajustada (${fmtPct(otrosi.pct_minimo_comision)})`}
                value={fmtNumero(metaAjustada)}
                sub={
                  (!condEquipo || otrosi.condicion_equipo_cumplida ? "✓ vigente · " : "") +
                  `llevamos ${fmtPct(pctSobreAjustada)}`
                }
              />
            )}
          </Grupo>
        )}

        {desglose && !esTablaPolizas && (
          <>
            <Separador />
            <Grupo
              titulo="Otrosí 1.600, por producto"
              titulo2="Las 1.600 se miden sobre el total de estas 3 líneas juntas, no cada una por separado"
            >
              <StatTile compact label="CP + Combo Vida" value={fmtNumero(desglose.cp_pcv)} sub="sin meta propia" />
              <StatTile compact label="Billetera" value={fmtNumero(desglose.billetera)} sub="ref: 150" />
              <StatTile compact label="Rueda Seguro" value={fmtNumero(desglose.rueda_seguro)} sub="ref: 150" />
            </Grupo>
          </>
        )}

        <Separador />
        <Grupo titulo="Cierre proyectado">
          <StatTile
            compact
            label={condEquipo ? "Al ritmo actual cerramos en" : "Forecast de cierre"}
            value={fmtNumero(proyeccion)}
            sub={`${fmtPct(pctProyeccion)} de la meta`}
          />
          <StatTile compact label="Facturación SERVI" value={fmtMoney(data.kpis.total_facturacion)} />
          <StatTile compact label="Ventas totales" value={fmtNumero(data.kpis.total_ventas)} sub={condEquipo ? "todos los estados" : undefined} />
          <StatTile compact label="Días laborados" value={`${cal.dias_laborados} / ${cal.dias_colectivo}`} sub={`${cal.dias_por_laborar} por laborar`} />
        </Grupo>
      </div>
    </div>
  );
}
