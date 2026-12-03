import { useEffect, useState } from "react";
import { useDashboardCache } from "./hooks/useDashboardCache";
import {
  solicitarActualizacionIlio,
  estadoActualizacionIlio,
  obtenerAnalisisCanceladas,
} from "./services/comoVamos";
import { useTema } from "./hooks/useTema";
import logoClaro from "./assets/logo-claro.png";
import logoOscuro from "./assets/logo-oscuro.png";
import Esqueleto, { guardarPista } from "./components/Esqueleto";
import MiResumenAsesor from "./components/MiResumenAsesor";
import MiAnalisisAuditoria from "./components/MiAnalisisAuditoria";
import OtrosiAyuda from "./components/OtrosiAyuda";
import SelectorPeriodo from "./components/SelectorPeriodo";
import VistaEquipo from "./components/admin/VistaEquipo";

const PERIODO_STORAGE_KEY = "como-vamos-televentas:periodo";

// Desde agosto 2026 hasta el mes en curso -- la pestaña del mes nuevo aparece
// sola. Debe calzar con periodos_disponibles() en
// backend/app/routers/como_vamos.py (el backend rechaza cualquier otro).
function periodosDisponibles() {
  const hoy = new Date();
  const periodos = [];
  let anio = 2026;
  let mes = 8;
  while (anio < hoy.getFullYear() || (anio === hoy.getFullYear() && mes <= hoy.getMonth() + 1)) {
    periodos.push(`${anio}-${String(mes).padStart(2, "0")}`);
    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
  }
  return periodos;
}

const PERIODOS = periodosDisponibles();

function periodoInicial() {
  try {
    const guardado = localStorage.getItem(PERIODO_STORAGE_KEY);
    if (guardado && PERIODOS.includes(guardado)) return guardado;
  } catch {
    /* localStorage no disponible */
  }
  return PERIODOS[PERIODOS.length - 1];
}

const MESES_ES = [
  "ENERO", "FEBRERO", "MARZO", "ABRIL", "MAYO", "JUNIO",
  "JULIO", "AGOSTO", "SEPTIEMBRE", "OCTUBRE", "NOVIEMBRE", "DICIEMBRE",
];

function mesNombre(periodoIso) {
  const [anio, mes] = periodoIso.split("-");
  return `${MESES_ES[Number(mes) - 1]} ${anio}`;
}

function fmtActualizado(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  const fecha = d.toLocaleDateString("es-CO", { day: "2-digit", month: "short" });
  const hora = d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });
  return `${fecha}, ${hora}`;
}


export default function App() {
  const [periodo, setPeriodo] = useState(periodoInicial());
  const [modo, setModo] = useState("personal");
  const [actualizandoIlio, setActualizandoIlio] = useState(false);
  const [mensajeIlio, setMensajeIlio] = useState(null);
  const { tema, alternar: alternarTema } = useTema();
  const { loading, error, data, reintentar } = useDashboardCache(periodo, modo);
  // Lo que el backend realmente devolvió manda sobre lo solicitado (un admin
  // sin asesor vinculado pide "personal" y recibe "equipo").
  const vistaActual = data?.vista ?? modo;
  useEffect(() => guardarPista(data), [data]);

  // Pestaña "Mi auditoría" de la vista personal: análisis del mes de todos los
  // audios auditados con cancelación. Se consulta por periodo; si el mes aún no
  // tiene revisión cargada (p. ej. noviembre recién empezado) la pestaña queda
  // deshabilitada. Para quien audita (Martha/Kevin) el backend devuelve la
  // vista de equipo: su análisis vive en "Vista equipo", no aquí.
  const [pestanaPersonal, setPestanaPersonal] = useState("operacion");
  const [analisisAud, setAnalisisAud] = useState(null);
  useEffect(() => {
    setPestanaPersonal("operacion");
    setAnalisisAud(null);
    if (data?.vista !== "personal") return undefined;
    let vivo = true;
    obtenerAnalisisCanceladas(periodo)
      .then((d) => vivo && setAnalisisAud(d))
      .catch(() => vivo && setAnalisisAud({ disponible: false, error: true }));
    return () => { vivo = false; };
  }, [periodo, data?.vista]);
  const auditoriaDisponible = Boolean(
    analisisAud?.disponible && analisisAud?.vista === "personal"
  );

  // La vista del asesor ocupa el alto de la ventana menos el encabezado, que
  // cambia de alto si se parte en dos líneas: se mide en vez de fijar un valor.
  useEffect(() => {
    const cab = document.querySelector(".header-sticky");
    if (!cab) return undefined;
    const medir = () =>
      document.documentElement.style.setProperty("--alto-cabecera", `${cab.offsetHeight + 48}px`);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(cab);
    return () => ro.disconnect();
  }, []);

  function cambiarPeriodo(nuevoPeriodo) {
    setPeriodo(nuevoPeriodo);
    try {
      localStorage.setItem(PERIODO_STORAGE_KEY, nuevoPeriodo);
    } catch {
      /* localStorage no disponible, se pierde la preferencia al recargar */
    }
  }

  async function activarActualizacionIlio() {
    if (actualizandoIlio) return;
    setActualizandoIlio(true);
    setMensajeIlio("Enviando solicitud...");
    try {
      const res = await solicitarActualizacionIlio();
      let intentos = 0;
      const maxIntentos = 24; // ~2 minutos
      const poll = async () => {
        try {
          const st = await estadoActualizacionIlio();
          const sol = st?.solicitud;
          if (sol && (sol.estado === "pendiente" || sol.estado === "en_curso")) {
            setMensajeIlio(
              sol.estado === "en_curso"
                ? "Actualizando Ilio..."
                : "Solicitud encolada, esperando al proceso..."
            );
            intentos += 1;
            if (intentos < maxIntentos) {
              setTimeout(poll, 5000);
            } else {
              setActualizandoIlio(false);
              setMensajeIlio("Solicitud encolada. Se ejecutara cuando el proceso del host la atienda.");
            }
            return;
          }
          setActualizandoIlio(false);
          if (sol?.estado === "ok") {
            setMensajeIlio("Ilio actualizado correctamente.");
            reintentar();
          } else if (sol?.estado === "error") {
            setMensajeIlio(sol.mensaje || "Error en la actualizacion de Ilio.");
          } else {
            setMensajeIlio(null);
          }
        } catch {
          setActualizandoIlio(false);
          setMensajeIlio("No se pudo consultar el estado.");
        }
      };
      setTimeout(poll, 3000);
    } catch (e) {
      setActualizandoIlio(false);
      setMensajeIlio(e?.message || "No se pudo solicitar la actualizacion.");
    }
  }

  return (
    <div className="min-h-screen">
      <header className="header-sticky sticky top-0 z-20 px-4 md:px-6 py-2 flex flex-col gap-1.5 max-w-[1900px] mx-auto">
        {/* Fila 1: marca + estado del periodo (izquierda), tema (derecha). */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
            <img src={tema === "claro" ? logoClaro : logoOscuro} alt="Xuma" className="h-9 w-auto object-contain flex-none" />
            <div className="min-w-0 leading-tight">
              <h1 className="text-sm font-extrabold tracking-wide text-white truncate">COMO VAMOS · TELEVENTAS</h1>
              <p className="text-[11px] text-white/55 truncate">{mesNombre(periodo)} · Seguros Vanti — Zurich</p>
            </div>
            {data && (
              <span
                className="inline-block text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-md border border-white/30 text-white/80 whitespace-nowrap"
                title={data.actualizado_en ? `Ilio actualizado: ${fmtActualizado(data.actualizado_en)}` : undefined}
              >
                {data.cerrado
                  ? "CERRADO POR AUDITORÍA"
                  : data.vista === "personal"
                  ? "TU OPERACIÓN — en vivo"
                  : "EN CURSO — en vivo"}
              </span>
            )}
            {data?.puede_ver_equipo && (
              <div className="flex items-center gap-1.5 min-w-0">
                <button
                  type="button"
                  onClick={activarActualizacionIlio}
                  disabled={actualizandoIlio}
                  className="flex-none flex items-center justify-center w-7 h-7 rounded-full glass text-white/90 hover:text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  aria-label="Sincronizar Ilio"
                  title="Sincronizar Ilio: trae las ventas más recientes del portal Ilio y las carga a la base de datos (tarda ~1-2 min)."
                >
                  <span className={`text-sm ${actualizandoIlio ? "animate-spin" : ""}`} aria-hidden="true">⟳</span>
                </button>
                <span
                  className="text-[10px] text-white/50 max-w-[200px] truncate"
                  title={mensajeIlio || (data?.actualizado_en ? `Ilio actualizado: ${fmtActualizado(data.actualizado_en)}` : undefined)}
                >
                  {mensajeIlio || (data?.actualizado_en ? `Ilio: ${fmtActualizado(data.actualizado_en)}` : null)}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={alternarTema}
            className="flex-none glass rounded-full w-7 h-7 text-sm text-white/90 hover:text-white transition-colors"
            aria-label={tema === "claro" ? "Cambiar a tema oscuro" : "Cambiar a tema claro"}
            title={tema === "claro" ? "Tema oscuro" : "Tema claro"}
          >
            {tema === "claro" ? "☾" : "☀"}
          </button>
        </div>

        {/* Fila 2: navegación (periodo, mi vista, equipo) -- compacta. El mes vive
            en un desplegable (antes era una pastilla por mes: mucho más ancho
            para el mismo dato) con el periodo bien visible para poder revisarlo
            de un vistazo. */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <SelectorPeriodo periodos={PERIODOS} periodo={periodo} etiqueta={mesNombre} onCambiar={cambiarPeriodo} />

          <div className="flex items-center gap-2 flex-wrap">
            {vistaActual === "personal" && analisisAud?.vista === "personal" && (
              <div className="glass rounded-full p-0.5 flex gap-0.5" role="tablist" aria-label="Pestañas de mi vista">
                <button
                  type="button"
                  role="tab"
                  aria-selected={pestanaPersonal === "operacion"}
                  onClick={() => setPestanaPersonal("operacion")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 ${
                    pestanaPersonal === "operacion"
                      ? "bg-xuma-green-dark text-xuma-bg-dark"
                      : "text-white/60 hover:text-white/90"
                  }`}
                >
                  Mi operación
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={pestanaPersonal === "auditoria"}
                  disabled={!auditoriaDisponible}
                  onClick={() => auditoriaDisponible && setPestanaPersonal("auditoria")}
                  title={
                    auditoriaDisponible
                      ? "Análisis de tus audios auditados del mes"
                      : "Se activa cuando auditoría interna carga la revisión del mes"
                  }
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 ${
                    pestanaPersonal === "auditoria"
                      ? "bg-xuma-green-dark text-xuma-bg-dark"
                      : auditoriaDisponible
                      ? "text-white/60 hover:text-white/90"
                      : "text-white/30 cursor-not-allowed"
                  }`}
                >
                  Mi auditoría
                </button>
              </div>
            )}
            {data?.puede_ver_equipo && (
              <div className="glass rounded-full p-0.5 flex gap-0.5">
                <button
                  type="button"
                  onClick={() => setModo("personal")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 ${
                    vistaActual === "personal"
                      ? "bg-xuma-green-dark text-xuma-bg-dark"
                      : "text-white/60 hover:text-white/90"
                  }`}
                >
                  Mi operación
                </button>
                <button
                  type="button"
                  onClick={() => setModo("equipo")}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors duration-200 ${
                    vistaActual === "equipo"
                      ? "bg-xuma-green-dark text-xuma-bg-dark"
                      : "text-white/60 hover:text-white/90"
                  }`}
                >
                  Vista equipo
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Fila 3: pestañas de la vista equipo (Resumen, Vanti, Como vamos por
            asesor...) + su barra de acciones (avisos, insights, descargar
            imagen, WhatsApp) -- las pinta Tabs.jsx vía portal en este slot,
            para que queden siempre visibles sin scrollear con el contenido.
            La descarga de imagen sigue sin tocar este slot: captura solo el
            contenido de la pestaña activa (ver BarraExportar). */}
        {data?.vista === "equipo" && (
          <div className="border-t border-white/10 pt-1.5">
            <div id="tabs-nav-equipo" />
          </div>
        )}
      </header>

      <main className="px-4 md:px-6 py-4 max-w-[1900px] mx-auto">
        {loading && <Esqueleto periodo={periodo} tema={tema} />}

        {error && (
          <div className="glass rounded-2xl px-4 py-4 text-sm text-white">
            <p className="text-red-300 font-semibold mb-2">No se pudo cargar el dashboard.</p>
            <p className="text-white/70 mb-3">{error}</p>
            <button
              onClick={reintentar}
              className="px-3 py-1.5 rounded-lg bg-xuma-green-dark text-xuma-bg-dark text-xs font-bold"
            >
              Reintentar
            </button>
          </div>
        )}

        {!loading && data?.vista === "personal" && pestanaPersonal !== "auditoria" && (
          <MiResumenAsesor
            resumen={data.resumen}
            detalleDiaDia={data.detalle_dia_dia}
            billetera={data.billetera}
            canceladasRevision={data.canceladas_revision}
            otrosi={data.otrosi}
          />
        )}

        {!loading && data?.vista === "personal" && pestanaPersonal === "auditoria" && (
          <MiAnalisisAuditoria
            analisis={analisisAud?.analisis}
            sinRevisiones={Boolean(analisisAud?.sin_revisiones)}
            productos={analisisAud?.productos}
            mesNombre={mesNombre(periodo)}
          />
        )}

        {!loading && data?.vista === "equipo" && <VistaEquipo data={data} tema={tema} />}
      </main>

      {data?.otrosi && (
        <OtrosiAyuda otrosi={data.otrosi} miResumen={data.vista === "personal" ? data.resumen : null} />
      )}

      <footer className="px-4 md:px-6 py-2.5 text-[10px] text-white/40 border-t border-white/10 max-w-[1900px] mx-auto">
        Fuente: Ilio, estrategia Televentas · incluye Auditada Web, Alta Transaccional, Digitada Web y Cancelada ·
        Cuota Protegida, Billetera Protegida y Rueda Seguro cuentan en el acumulado.
      </footer>
    </div>
  );
}
