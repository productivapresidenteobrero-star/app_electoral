# Plan de Desarrollo — App de Control Electoral Comunal

## 1. Resumen y definiciones confirmadas

Aplicación web alojada en Google (**Google Apps Script + Google Sheets + Google Drive**), diseñada específicamente para funcionar con fluidez en **celulares de baja gama** y laptops, sin servidor propio.

| Decisión | Definición confirmada |
|---|---|
| **Cuenta institucional** | `productivapresidenteobrero@gmail.com` |
| **Voto** | Papeleta física y escrutinio manual; la app **no registra** por quién votó ningún elector |
| **Qué se vota** | **7 proyectos**, 1 voto por elector |
| **Edad mínima** | **15 años cumplidos** (parámetro configurable en hoja `Config`) |
| **Fecha de votación** | Mes de **febrero** (día exacto por definir en acta de la Comisión) |
| **Censos** | Solo censos confirmados por acta, cargados por consejo comunal (previstos para finales de enero) |
| **Asignación a mesas** | Por **Consejo Comunal**, ordenados de **menor a mayor número de Cédula de Identidad** |
| **Control de ingreso** | Cédula digitada en cada mesa; si pertenece a otro centro **no se entrega papeleta** y se remite a su centro |
| **Alcance de alertas** | Uso **interno exclusivo de la Comisión Electoral Comunal** |
| **Operación en centros** | 2 miembros de mesa (**1 Presidente/a y 1 Secretario/a**) por centro, más el Presidente de la Comisión Electoral Comunal |

### Centros de votación y Consejos Comunales (9 consejos en 3 centros)

| Centro de votación | Consejos comunales asignados |
|---|---|
| **U.E. Mauricio Encinoso (principal)** | Manuelita Sáenz, La Inmaculada |
| **Escuela Suramérica** | Suramérica, Divino Niño, La Victoria |
| **Grupo Libertador** | Las Flores Parte Alta, La Esperanza, Pablo Rosales, Barrio Bolívar II |

---

## 2. Requisitos de rendimiento para celulares de baja gama

Para garantizar operación rápida y estable en teléfonos Android de gama de entrada (1–2 GB de RAM, procesadores básicos y conexiones 3G/4G variables):

1. **Cero frameworks pesados en el cliente:** Sin React, Angular, Bootstrap ni librerías externas pesadas. HTML5 + CSS3 minimalista + JavaScript vanilla compatible con navegadores antiguos.
2. **Consultas bajo demanda (payload mínimo):** El celular **nunca** descarga el censo completo. El operador envía únicamente la cédula digitada y el servidor (Apps Script) responde solo el estado del semáforo en JSON compacto.
3. **UI táctil y de alto contraste:** Botones grandes (mínimo `48px` de alto), teclado numérico automático (`inputmode="numeric"`) para cédula y PIN, sin animaciones costosas ni sombras pesadas.
4. **Protección contra doble toque y red lenta:** Deshabilitación inmediata del botón durante la petición, indicador claro de carga y opción de reintento sin borrar la cédula escrita si la red falla.

---

## 3. Roles y permisos

Cada usuario inicia sesión con su **cédula y PIN personal** (almacenado con hash SHA-256).

| Rol | Puede | No puede |
|---|---|---|
| **Administrador** (Presidente de la Comisión Electoral) | Cargar/congelar censo, configurar proyectos y mesas, abrir/cerrar votación, anular registros con justificación, ver todo y emitir reportes | Proclamar resultados (acto humano de la Comisión) |
| **Asistente** | Consultar conteo de votantes por mesa a demanda, ver alertas e incidencias | Abrir/cerrar votación o anular registros |
| **Operador de mesa** (Presidente / Secretario de centro) | Consultar cédulas, registrar asistencia, marcar insistencias, anotar incidencias, digitar escrutinio de su mesa | Ver otras mesas ni resultados parciales |
| **Observador** (opcional) | Ver participación general | Modificar cualquier dato |

---

## 4. Modelo de datos (Google Sheets)

La hoja **Asistencia** nunca contiene votos y la hoja **Escrutinio** nunca contiene cédulas.

1. `Censo Confirmado`: `Cedula` (única), `Nombre`, `FechaNacimiento`, `Edad`, `ConsejoComunal`, `Centro`, `Mesa`, `Estado` (`Habilitado` / `Excluido`), `FechaConfirmacion`, `ActaConfirmacion`
2. `Asistencia`: `Cedula`, `Centro`, `Mesa`, `FechaHora`, `Operador`, `Estado` (`Registrado` / `Anulado`), `MotivoAnulacion`, `CargaDiferida`
3. `Alertas`: `IdAlerta`, `FechaHora`, `Tipo`, `Cedula`, `Nombre`, `CentroPresentado`, `MesaPresentada`, `CentroCorresponde`, `MesaCorresponde`, `DetallePrevio`, `Operador`, `Insistio`, `Estado` (`Abierta` / `Revisada` / `Cerrada`), `ObservacionComision`
4. `Incidencias`: `IdIncidencia`, `FechaHora`, `Centro`, `Mesa`, `Tipo`, `Descripcion`, `Operador`, `Estado` (`Abierta` / `Resuelta`), `Resolucion`
5. `Mesas y Proyectos`: Configuración de mesas por centro y lista de los **7 proyectos**
6. `Escrutinio`: `Centro`, `Mesa`, `Proyecto`, `Votos`, `Nulos`, `NoMarcados`, `Digitador`, `FechaHora`, `JustificacionDescuadre`
7. `Usuarios`: `Cedula`, `Nombre`, `Rol`, `Centro`, `Mesa`, `PinHash`, `Activo`
8. `Bitacora`: `FechaHora`, `UsuarioCedula`, `UsuarioNombre`, `Accion`, `Detalle` (solo inserción)
9. `Config`: `Clave`, `Valor` (`ESTADO_PROCESO`, `EDAD_MINIMA`, `HORA_APERTURA`, `HORA_CIERRE`, `HASH_CENSO`, etc.)

---

## 5. Plan de trabajo por fases

- **Fase 0 — Definiciones:** Acta de la Comisión (fecha exacta en febrero, horario, mesas por centro y nombres de los 7 proyectos).
- **Fase 1 — Censos (finales de enero):** Carga de los 9 censos CEC confirmados, depuración, validación de edad (>= 15 años) y asignación por consejo comunal de menor a mayor cédula.
- **Fase 2 — Base y control de ingreso (en curso):** Hojas de cálculo, login cédula + PIN, semáforo con `LockService`, registro de alertas e insistencias.
- **Fase 3 — Participación y cierre:** Conteo a demanda, bitácora, cierre de votación y actas de cierre.
- **Fase 4 — Escrutinio y totalización:** Carga por mesa con validación de papeletas vs. asistentes, suma de los 3 centros y borrador de acta con código SHA-256.
- **Fase 5 — Simulacro:** Prueba con datos ficticios y 3 centros simultáneos desde celulares de baja gama.
- **Fase 6 — Capacitación:** Instructivo corto y práctica con Presidentes y Secretarios de mesa.
- **Fase 7 y 8 — Día de votación y cierre:** Operación, respaldo final e informe interno de alertas a la Comisión Electoral Comunal.
