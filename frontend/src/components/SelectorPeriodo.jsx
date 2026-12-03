import { useEffect, useRef, useState } from "react";

/** Desplegable compacto para elegir el periodo (mes) del tablero. Reemplaza
 * la fila de pastillas (una por mes): mismo dato, mucho menos ancho ocupado
 * en el encabezado. Patrón visual "dropdown trigger + chevron" ya probado en
 * otros reportes Xuma (ver 07_Reporte_Promigas/FiltrosPanel), simplificado
 * a una sola selección. */
export default function SelectorPeriodo({ periodos, periodo, etiqueta, onCambiar }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    const esc = (e) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", fuera);
      window.removeEventListener("keydown", esc);
    };
  }, [abierto]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        className="flex items-center gap-1.5 rounded-full pl-3 pr-2 py-1 text-[11px] font-bold glass text-white/90 hover:text-white transition-colors"
        title="Elegir el periodo (mes) a revisar"
      >
        {etiqueta(periodo)}
        <svg
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden="true"
          className={`w-3.5 h-3.5 text-white/60 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        >
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>
      {abierto && (
        <div
          role="listbox"
          aria-label="Periodo"
          className="modal-solid absolute left-0 top-full mt-1.5 z-30 rounded-xl p-1 min-w-[140px]"
        >
          {periodos.map((p) => (
            <button
              key={p}
              type="button"
              role="option"
              aria-selected={p === periodo}
              onClick={() => {
                onCambiar(p);
                setAbierto(false);
              }}
              className={`block w-full text-left px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                p === periodo
                  ? "bg-xuma-green-dark text-xuma-bg-dark"
                  : "text-white/80 hover:bg-white/10"
              }`}
            >
              {etiqueta(p)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
