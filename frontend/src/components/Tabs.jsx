import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/** Fila de pestañas + la barra de acciones (avisos, insights, descargar,
 * WhatsApp -- ver ReporteResumen/VistaEquipo). Se pinta dentro del
 * encabezado fijo (slot "tabs-nav-equipo" en App.jsx) para que quede siempre
 * visible sin scrollear con el contenido; si ese slot no existe todavía (o
 * nunca aparece) se pinta igual aquí mismo, como respaldo. */
export default function Tabs({ tabs }) {
  const [activa, setActiva] = useState(tabs[0].id);
  const [slot, setSlot] = useState(null);
  useEffect(() => setSlot(document.getElementById("tabs-nav-equipo")), []);

  const nav = (
    <div className="flex items-center justify-between gap-3 flex-wrap min-w-0">
      <div className="flex gap-1 flex-wrap min-w-0" role="tablist" aria-label="Secciones del dashboard">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={activa === t.id}
            onClick={() => setActiva(t.id)}
            className={`px-2.5 py-1 rounded-full text-[12px] font-semibold transition-colors duration-200 ${
              activa === t.id
                ? "bg-xuma-green-dark text-xuma-bg-dark"
                : "text-white/60 hover:text-white/90"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* Las vistas pueden pintar aquí sus acciones (ver ReporteResumen) */}
      <div id="acciones-tab" className="flex items-center gap-2 flex-wrap justify-end" />
    </div>
  );

  return (
    <div>
      {slot ? createPortal(nav, slot) : <div className="border-b border-white/15 mb-3 pb-1">{nav}</div>}
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" hidden={activa !== t.id} className={activa === t.id ? "tab-entrada" : undefined}>
          {activa === t.id && t.content}
        </div>
      ))}
    </div>
  );
}
