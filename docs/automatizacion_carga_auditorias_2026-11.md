# Carga de auditorías noviembre 2026 y automatización temporal

- **Fecha**: 30 de noviembre de 2026
- **Proyecto**: `05_AutoCV_Televentas` (Como Vamos Televentas — Xuma Enterprise)
- **Base de datos**: `DataCenter_Vanti` (`20.7.15.40:5432`), tabla `como_vamos_televentas.canceladas_revision`

---

## 1. Resumen de lo realizado

1. Se actualizó la tabla `como_vamos_televentas.canceladas_revision` con la información más reciente del archivo Excel de auditorías sincronizado por OneDrive al **30/11/2026**.
2. Se corrigió la detección automática de hojas en `src/cargar_canceladas.py` para reconocer nombres de mes abreviados (como `TMK NOV26`).
3. Se creó una automatización temporal en Windows (Programador de tareas) que revisa cada hora si el Excel cambió y sincroniza los datos automáticamente mientras se construye el módulo definitivo de auditoría.

---

## 2. Actualización ejecutada (noviembre 2026)

- **Archivo fuente**: `C:\Users\jarcon\OneDrive - Chariot & Castle Seguros SAS\Shortcuts\POSVENTA - XUMA - REPORTES DIARIOS - VANTI\REPORTE CANCELADAS 2026 CMK VANTI.xlsx`
  - Última modificación leída: `2026-11-30 12:30:02` (`5.067.057` bytes).
- **Hojas procesadas**:
  - Canceladas: `TMK NOV26` (`286` filas leídas y válidas).
  - Subsanación / re-auditoría: `SUB TMK NOVIEMBRE 26` (`9` filas leídas y válidas).
- **Resultado en `como_vamos_televentas.canceladas_revision` (`periodo = 2026-11-01`)**:
  - Registros antes de la carga: `227` (actualizados el `2026-11-26`).
  - Registros después de la carga: **`286`** (`+59` registros nuevos/actualizados).
  - Asesores distintos cubiertos: `25`.
  - Registros con observación: `251` (y `5` con cruce de gestión de subsanación).
  - Rango de `fecha_venta` en el Excel: `2026-11-03` a `2026-11-25` (última `fecha_gestion`: `2026-11-19`).
- **Validación con ventas en vivo (Ilio)**:
  - `ilio` televentas para `2026-11`: `1.757` ventas, al día del `2026-11-03` al `2026-11-30`.

---

## 3. Ajuste técnico en `src/cargar_canceladas.py`

- **Problema detectado**: `detectar_hoja()` buscaba únicamente el nombre completo del mes (`NOVIEMBRE`). Como la hoja de noviembre fue nombrada `TMK NOV26`, la detección automática devolvía `None`.
- **Solución aplicada**: Se actualizó `detectar_hoja()` en `src/cargar_canceladas.py` para intentar primero con el nombre completo del mes y, como respaldo, con la abreviatura de 3 letras (`ENE`, `FEB`, `MAR`, `ABR`, `MAY`, `JUN`, `JUL`, `AGO`, `SEP`, `OCT`, `NOV`, `DIC`) delimitada antes de un dígito o fin de palabra.
- **Efecto**: Tanto `cargar_canceladas.bat` como la automatización detectan hojas como `TMK NOV26` o `TMK DIC26` sin requerir parámetros manuales.

---

## 4. Automatización temporal creada

### Script de control: `scripts/auto_cargar_canceladas.py`

- **Detección de cambios**: compara `mtime`, tamaño y ruta del Excel contra `logs/auto_canceladas_state.json`.
  - Si el archivo no cambió, termina de inmediato sin abrir el Excel ni escribir en la BD.
  - Si cambió, ejecuta `src/cargar_canceladas.py` en segundo plano (`CREATE_NO_WINDOW`).
- **Periodos que actualiza**:
  - Siempre el **mes en curso** (`YYYY-MM`).
  - Durante los **primeros 10 días de cada mes**, también el **mes anterior** (para capturar auditorías rezagadas del cierre de mes).
- **Tolerancia a fallos**: solo actualiza `logs/auto_canceladas_state.json` cuando todos los periodos terminan con código `0`. Si falla la red o el archivo está temporalmente bloqueado, reintenta en la siguiente hora.
- **Registro y rotación**: escribe cada carga en `logs/auto_canceladas.log` (rota automáticamente a `auto_canceladas.log.old` al superar ~1 MB). La carpeta `logs/` está ignorada por git.

### Tarea programada en Windows

- **Nombre de la tarea**: `\AutoCV_CargarCanceladas`
- **Frecuencia**: cada **1 hora**, todo el día (`/SC HOURLY /MO 1`).
- **Ejecutable**: `C:\Users\jarcon\AppData\Local\Microsoft\WindowsApps\pyw.exe` (corre sin abrir ventana de consola).
- **Script**: `C:\01_Repositorios\01_Automatizacion\02_Comercial\05_AutoCV_Televentas\scripts\auto_cargar_canceladas.py`
- **Modo de ejecución**: sesión interactiva del usuario actual (requiere sesión iniciada, momento en que OneDrive sincroniza el archivo).
- **Verificación realizada**:
  1. Corrida inicial ejecutada correctamente (`286` filas de `2026-11`, `9` de subsanación) y registrada en `logs/auto_canceladas.log` y `logs/auto_canceladas_state.json`.
  2. Segunda corrida inmediata confirmó comportamiento *no-op* al no haber cambios en el archivo.
  3. Estado de la tarea verificado en `Listo` con `schtasks /Query`.

---

## 5. Comandos de operación y retiro

### Consultar estado de la tarea
```powershell
schtasks /Query /TN "AutoCV_CargarCanceladas" /FO LIST
```

### Forzar una carga inmediata (aunque el Excel no haya cambiado)
```powershell
py scripts\auto_cargar_canceladas.py --forzar
```

### Ver el historial de cargas automáticas
Revisar el archivo `logs\auto_canceladas.log`.

### Desactivar temporalmente la tarea
```powershell
schtasks /Change /TN "AutoCV_CargarCanceladas" /DISABLE
```

### Eliminar definitivamente la tarea (cuando esté lista la auditoría nativa)
```powershell
schtasks /Delete /TN "AutoCV_CargarCanceladas" /F
```
