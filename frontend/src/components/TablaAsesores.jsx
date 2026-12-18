import { useMemo, useState } from "react";
import { fmtMoney, fmtNumero, fmtPct } from "../utils/formato";
import { SEMAFORO, nivelSemaforo } from "../utils/semaforo";

/** Encabezado clicable: alterna desc/asc del campo que representa. Flecha
 * solo visible en la columna activa. */
function Th({ col, sortCol, sortDir, onClick, align, title, children }) {
  const activa = sortCol === col;
  return (
    <th
      className={`px-2.5 py-1.5 font-semibold cursor-pointer select-none hover:bg-white/10 transition-colors ${align === "right" ? "text-right" : ""} ${activa ? "text-white" : ""}`}
      onClick={onClick}
      title={title}
      aria-sort={activa ? (sortDir === "desc" ? "descending" : "ascending") : "none"}
    >
      <span className={`inline-flex items-center gap-1 ${align === "right" ? "flex-row-reverse" : ""}`}>
        {children}
        <span className={`text-[9px] ${activa ? "opacity-100" : "opacity-0"}`} aria-hidden="true">
          {sortDir === "desc" ? "▼" : "▲"}
        </span>
      </span>
    </th>
  );
}

export default function TablaAsesores({ filas, otrosi }) {
  // Diciembre 2026: el otrosí paga un bono aparte por tabla de pólizas
  // (75/50), no ajusta la meta como % -- ver src/otrosi_diciembre_2026.py.
  const esTablaPolizas = otrosi?.meta_tipo === "tabla_polizas";

  // Cualquier encabezado se puede clicar para ordenar por esa columna; un
  // segundo clic sobre la misma invierte el orden (mayor a menor / menor a
  // mayor). Por defecto, igual que antes: % de cumplimiento, de mayor a menor.
  const [sortCol, setSortCol] = useState("pct_cumpl_acumulado");
  const [sortDir, setSortDir] = useState("desc");

  const valorDe = (fila, col) => {
    if (col === "meta_otro_si") return esTablaPolizas ? fila.meta_otrosi_individual : fila.meta_ajustada;
    return fila[col];
  };

  function alOrdenar(col) {
    if (col === sortCol) {
      setSortDir((d) => (d === "desc" ? "asc" : "desc"));
    } else {
      setSortCol(col);
      // Texto (asesor/categoría/escala) se lee mejor empezando ascendente (A-Z).
      setSortDir(["asesor", "categoria", "escala_alcanzada"].includes(col) ? "asc" : "desc");
    }
  }

  const ordenadas = useMemo(() => {
    const signo = sortDir === "desc" ? -1 : 1;
    return [...filas].sort((a, b) => {
      const va = valorDe(a, sortCol);
      const vb = valorDe(b, sortCol);
      if (typeof va === "string" || typeof vb === "string") {
        return signo * String(va ?? "").localeCompare(String(vb ?? ""));
      }
      return signo * ((va ?? 0) - (vb ?? 0));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filas, sortCol, sortDir, esTablaPolizas]);

  const thProps = (col, extra = {}) => ({ col, sortCol, sortDir, onClick: () => alOrdenar(col), ...extra });

  return (
    <div className="glass rounded-xl overflow-auto text-xs max-h-[calc(100vh-230px)] min-h-[260px]">
      <table className="w-full border-collapse min-w-[980px]">
        <thead>
          <tr className="tabla-header text-white text-left sticky top-0 z-10">
            <Th {...thProps("asesor")}>Asesor</Th>
            <Th {...thProps("categoria")}>Categoría</Th>
            <Th {...thProps("meta_mes", { align: "right" })}>Meta</Th>
            {otrosi && (
              <Th
                {...thProps("meta_otro_si", {
                  align: "right",
                  title: esTablaPolizas
                    ? "Umbral de pólizas positivas para el bono de diciembre (75 Vanti general / 50 Rueda Seguro); solo paga si el equipo llega a su gate"
                    : `Meta para habilitar comisión con el otrosí (${fmtPct(otrosi.pct_minimo_comision)} de la meta)`,
                })}
              >
                Meta otro sí
              </Th>
            )}
            <Th {...thProps("acumulado", { align: "right", title: "Todos los estados, incluidas canceladas" })}>Cantadas</Th>
            <Th {...thProps("positivas", { align: "right", title: "Auditada Web + Alta Transaccional" })}>Positivas</Th>
            <Th {...thProps("pct_cumpl_acumulado", { title: otrosi ? "Sobre la meta ajustada por el otrosí" : undefined })}>
              % Cumpl.{otrosi ? " (otro sí)" : ""}
            </Th>
            <Th {...thProps("pct_cump_ideal", { align: "right" })}>% Cumpl. ideal</Th>
            <Th {...thProps("venta_necesaria_dia", { align: "right" })}>Venta/día</Th>
            <Th {...thProps("forecast", { align: "right" })}>Forecast</Th>
            <Th {...thProps("pct_forecast", { align: "right" })}>% Forecast</Th>
            <Th {...thProps("escala_alcanzada")}>Escala</Th>
            <Th {...thProps("base_pago_proyectada", { align: "right" })}>Base a pagar</Th>
          </tr>
        </thead>
        <tbody>
          {ordenadas.map((fila) => {
            const nivel = SEMAFORO[nivelSemaforo(fila.pct_cumpl_acumulado, fila.pct_cump_ideal)];
            const ancho = Math.min(fila.pct_cumpl_acumulado * 100, 100);
            return (
              <tr key={fila.asesor} className="border-t border-white/10 text-white/85">
                <td className="px-2.5 py-1">
                  {fila.asesor}
                  {fila.observaciones && (
                    <div className="text-[10px] leading-tight text-amber-300/80 mt-0.5 max-w-[240px]">
                      ⓘ {fila.observaciones}
                    </div>
                  )}
                </td>
                <td className="px-2.5 py-1">{fila.categoria}</td>
                <td className="px-2.5 py-1 text-right tabular-nums">{fmtNumero(fila.meta_mes)}</td>
                {otrosi && (
                  <td className="px-2.5 py-1 text-right tabular-nums">
                    {esTablaPolizas ? fmtNumero(fila.meta_otrosi_individual) : fmtNumero(fila.meta_ajustada)}
                    {esTablaPolizas
                      ? fila.positivas >= fila.meta_otrosi_individual && (
                          <span
                            className={`ml-1 ${fila.meta_otrosi_gate_cumplida ? "text-xuma-green-dark" : "text-amber-300/80"}`}
                            title={fila.meta_otrosi_gate_cumplida ? "Umbral alcanzado y gate de equipo cumplido" : "Umbral alcanzado, pero falta que el equipo llegue al gate"}
                            aria-label="umbral alcanzado"
                          >
                            ✓
                          </span>
                        )
                      : fila.meta_mes > 0 && fila.acumulado >= fila.meta_ajustada && (
                          <span className="ml-1 text-xuma-green-dark" title="Ya alcanzó la meta otro sí" aria-label="alcanzada">✓</span>
                        )}
                  </td>
                )}
                <td className="px-2.5 py-1 text-right tabular-nums">{fmtNumero(fila.acumulado)}</td>
                <td className="px-2.5 py-1 text-right tabular-nums">{fmtNumero(fila.positivas)}</td>
                <td className="px-2.5 py-1">
                  <div className="flex items-center gap-1.5 min-w-[110px]">
                    <div className="flex-1 h-1.5 bg-white/10 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${ancho}%`, background: nivel.color }}
                      />
                    </div>
                    <span
                      className="text-xs tabular-nums text-white/85 min-w-[56px]"
                      title={nivel.texto}
                    >
                      <span aria-hidden="true" style={{ color: nivel.colorTexto }}>{nivel.icono}</span>{" "}
                      {fmtPct(fila.pct_cumpl_acumulado)}
                    </span>
                  </div>
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums">{fmtPct(fila.pct_cump_ideal)}</td>
                <td className="px-2.5 py-1 text-right tabular-nums">
                  {fila.venta_necesaria_dia.toFixed(1)}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums">{fila.forecast.toFixed(0)}</td>
                <td className="px-2.5 py-1 text-right tabular-nums">{fmtPct(fila.pct_forecast)}</td>
                <td className="px-2.5 py-1">
                  {fila.escala_alcanzada ? `Escala ${fila.escala_alcanzada}` : "—"}
                </td>
                <td className="px-2.5 py-1 text-right tabular-nums">
                  {fmtMoney(fila.base_pago_proyectada)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
