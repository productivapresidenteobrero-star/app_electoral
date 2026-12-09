/**
 * Code.gs — Backend de la App de Control Electoral Comunal
 * Optimizado para respuestas JSON compactas hacia celulares de baja gama.
 */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Control Electoral Comunal')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ==================== UTILIDADES DE CONFIG Y BITACORA ==================== */

function obtenerConfigMapa() {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Config');
  var datos = hoja.getDataRange().getValues();
  var mapa = {};
  for (var i = 1; i < datos.length; i++) {
    if (datos[i][0]) {
      mapa[String(datos[i][0]).trim()] = String(datos[i][1] || '').trim();
    }
  }
  return mapa;
}

function establecerConfig(clave, valor) {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Config');
  var datos = hoja.getDataRange().getValues();
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]).trim() === clave) {
      hoja.getRange(i + 1, 2).setValue(valor);
      return;
    }
  }
  hoja.appendRow([clave, valor, '']);
}

function registrarBitacora(cedula, nombre, accion, detalle) {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Bitacora');
  if (!hoja) return;
  hoja.appendRow([ahoraStr(), String(cedula || ''), String(nombre || ''), String(accion || ''), String(detalle || '')]);
}

function ahoraStr() {
  return Utilities.formatDate(new Date(), 'America/Caracas', 'yyyy-MM-dd HH:mm:ss');
}

function normalizarCedula(ced) {
  return String(ced || '').toUpperCase().replace(/[^0-9]/g, '');
}

function obtenerProyectosActivos() {
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Mesas y Proyectos');
  var datos = hoja.getDataRange().getValues();
  var proyectos = [];
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]).trim() === 'PROYECTO') {
      proyectos.push({
        codigo: String(datos[i][1]).trim(),
        nombre: String(datos[i][2]).trim()
      });
    }
  }
  return proyectos;
}

/* ==================== AUTENTICACION ==================== */

function autenticarUsuario(cedulaInput, pinInput) {
  var ced = normalizarCedula(cedulaInput);
  var pin = String(pinInput || '').trim();
  if (!ced || !pin) {
    return { ok: false, msg: 'Ingrese cédula y PIN.' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName('Usuarios');
  var datos = hoja.getDataRange().getValues();
  var pinHash = sha256Hex(pin);

  for (var i = 1; i < datos.length; i++) {
    var cedFila = normalizarCedula(datos[i][0]);
    if (cedFila === ced) {
      if (String(datos[i][6]).toUpperCase() !== 'SI') {
        return { ok: false, msg: 'Usuario inactivo. Consulte a la Comisión.' };
      }
      if (String(datos[i][5]).trim() !== pinHash) {
        registrarBitacora(ced, datos[i][1], 'LOGIN_FALLIDO', 'PIN incorrecto');
        return { ok: false, msg: 'Cédula o PIN incorrecto.' };
      }

      var cfg = obtenerConfigMapa();
      var usuario = {
        cedula: cedFila,
        nombre: String(datos[i][1]),
        rol: String(datos[i][2]),
        centro: String(datos[i][3]),
        mesa: String(datos[i][4])
      };
      registrarBitacora(usuario.cedula, usuario.nombre, 'LOGIN_OK', usuario.rol + ' - ' + usuario.centro);

      return {
        ok: true,
        usuario: usuario,
        estadoProceso: cfg.ESTADO_PROCESO || 'Preparacion',
        edadMinima: parseInt(cfg.EDAD_MINIMA || '15', 10),
        proyectos: obtenerProyectosActivos()
      };
    }
  }
  return { ok: false, msg: 'Usuario no registrado.' };
}

/* ==================== CONTROL DE INGRESO (SEMAFORO) ==================== */

function consultarElector(usuario, cedulaInput) {
  var cfg = obtenerConfigMapa();
  if (cfg.ESTADO_PROCESO !== 'Votacion') {
    return { ok: false, msg: 'La votación no está abierta (Estado: ' + (cfg.ESTADO_PROCESO || 'Preparacion') + ').' };
  }

  var ced = normalizarCedula(cedulaInput);
  if (!ced || ced.length < 5) {
    return { ok: false, msg: 'Digite una cédula válida (solo números).' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var edadMinima = parseInt(cfg.EDAD_MINIMA || '15', 10);

  // 1. Verificar si ya participó en Asistencia (Estado === 'Registrado')
  var hojaAsist = ss.getSheetByName('Asistencia');
  var asistDatos = hojaAsist.getDataRange().getValues();
  for (var a = 1; a < asistDatos.length; a++) {
    if (normalizarCedula(asistDatos[a][0]) === ced && String(asistDatos[a][5]) === 'Registrado') {
      var detallePrevio = asistDatos[a][1] + ', ' + asistDatos[a][2] + ' (' + asistDatos[a][3] + ')';
      var idAlertaRoja = guardarAlertaInterna(
        'Participación previa', ced, '', usuario.centro, usuario.mesa,
        String(asistDatos[a][1]), String(asistDatos[a][2]), detallePrevio, usuario.nombre
      );
      return {
        ok: true,
        color: 'ROJO',
        titulo: 'ALERTA: Participación previa',
        mensaje: 'El registro indica que esta cédula ya participó en ' + detallePrevio + '. No entregar papeleta.',
        puedeRegistrar: false,
        idAlerta: idAlertaRoja,
        cedula: ced
      };
    }
  }

  // 2. Buscar en Censo Confirmado
  var hojaCenso = ss.getSheetByName('Censo Confirmado');
  var censoDatos = hojaCenso.getDataRange().getValues();
  var elector = null;
  for (var c = 1; c < censoDatos.length; c++) {
    if (normalizarCedula(censoDatos[c][0]) === ced) {
      elector = {
        cedula: ced,
        nombre: String(censoDatos[c][1]),
        edad: parseInt(censoDatos[c][3], 10) || 0,
        consejo: String(censoDatos[c][4]),
        centro: String(censoDatos[c][5]),
        mesa: String(censoDatos[c][6]),
        estado: String(censoDatos[c][7])
      };
      break;
    }
  }

  if (!elector) {
    var idAlertaNF = guardarAlertaInterna(
      'No figura', ced, '', usuario.centro, usuario.mesa, '', '', 'No consta en Censo Confirmado', usuario.nombre
    );
    return {
      ok: true,
      color: 'AMBAR',
      titulo: 'No figura en el censo confirmado',
      mensaje: 'Verifique la cédula digitada y consulte a la Comisión Electoral. No entregar papeleta.',
      puedeRegistrar: false,
      idAlerta: idAlertaNF,
      cedula: ced
    };
  }

  if (elector.estado !== 'Habilitado' || elector.edad < edadMinima) {
    var motivo = elector.estado !== 'Habilitado' ? 'Estado: ' + elector.estado : 'Menor a ' + edadMinima + ' años (' + elector.edad + ')';
    var idAlertaNH = guardarAlertaInterna(
      'No habilitado', ced, elector.nombre, usuario.centro, usuario.mesa,
      elector.centro, elector.mesa, motivo, usuario.nombre
    );
    return {
      ok: true,
      color: 'AMBAR',
      titulo: 'No habilitado',
      mensaje: elector.nombre + ' — ' + motivo + '. No entregar papeleta.',
      puedeRegistrar: false,
      idAlerta: idAlertaNH,
      cedula: ced
    };
  }

  // Validar centro y mesa (Operador atiende su centro/mesa; Admin puede consultar cualquier mesa)
  var mismoCentro = (usuario.rol === 'Administrador') || (elector.centro === usuario.centro && elector.mesa === usuario.mesa);
  if (!mismoCentro) {
    var idAlertaMI = guardarAlertaInterna(
      'Mesa incorrecta', ced, elector.nombre, usuario.centro, usuario.mesa,
      elector.centro, elector.mesa, 'Corresponde a otro centro/mesa', usuario.nombre
    );
    return {
      ok: true,
      color: 'AMBAR',
      titulo: 'No le corresponde esta mesa',
      mensaje: elector.nombre + ' (' + elector.consejo + ') vota en: ' + elector.centro + ', ' + elector.mesa + '. Remitir a su centro.',
      puedeRegistrar: false,
      idAlerta: idAlertaMI,
      cedula: ced
    };
  }

  // Caso VERDE: Habilitado
  return {
    ok: true,
    color: 'VERDE',
    titulo: 'Habilitado para votar',
    mensaje: elector.nombre + ' — ' + elector.consejo + ' (' + elector.centro + ', ' + elector.mesa + ')',
    puedeRegistrar: true,
    cedula: ced,
    elector: elector
  };
}

function registrarAsistencia(usuario, cedulaInput) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
  } catch (e) {
    return { ok: false, msg: 'Sistema ocupado por otro centro. Intente de nuevo en 2 segundos.' };
  }

  try {
    var check = consultarElector(usuario, cedulaInput);
    if (!check.ok) return check;
    if (!check.puedeRegistrar) {
      return { ok: false, msg: check.titulo + ': ' + check.mensaje, sem: check };
    }

    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var hojaAsist = ss.getSheetByName('Asistencia');
    var centroReg = usuario.rol === 'Administrador' ? check.elector.centro : usuario.centro;
    var mesaReg = usuario.rol === 'Administrador' ? check.elector.mesa : usuario.mesa;

    hojaAsist.appendRow([
      check.cedula, centroReg, mesaReg, ahoraStr(),
      usuario.nombre, 'Registrado', '', 'NO'
    ]);
    registrarBitacora(usuario.cedula, usuario.nombre, 'ASISTENCIA', 'Cédula ' + check.cedula + ' en ' + centroReg + ' - ' + mesaReg);

    return { ok: true, msg: 'Asistencia registrada. Puede entregar la papeleta física.' };
  } finally {
    lock.releaseLock();
  }
}

function guardarAlertaInterna(tipo, cedula, nombre, centroPres, mesaPres, centroCorr, mesaCorr, detalle, operador) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName('Alertas');
  var id = 'AL-' + new Date().getTime().toString().slice(-6);
  hoja.appendRow([
    id, ahoraStr(), tipo, cedula, nombre, centroPres, mesaPres,
    centroCorr, mesaCorr, detalle, operador, 'NO', 'Abierta', ''
  ]);
  return id;
}

function registrarInsistencia(usuario, idAlerta) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hoja = ss.getSheetByName('Alertas');
  var datos = hoja.getDataRange().getValues();
  for (var i = 1; i < datos.length; i++) {
    if (String(datos[i][0]) === String(idAlerta)) {
      hoja.getRange(i + 1, 12).setValue('SI');
      registrarBitacora(usuario.cedula, usuario.nombre, 'INSISTENCIA', 'Alerta ' + idAlerta + ' marcada con insistencia');
      return { ok: true, msg: 'Insistencia registrada para revisión interna de la Comisión Electoral.' };
    }
  }
  return { ok: false, msg: 'No se encontró la alerta.' };
}

/* ==================== PARTICIPACION Y ALERTAS (COMISION) ==================== */

function obtenerParticipacion(usuario) {
  if (usuario.rol === 'Operador') {
    return { ok: false, msg: 'No autorizado para ver consolidado de otras mesas.' };
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var censo = ss.getSheetByName('Censo Confirmado').getDataRange().getValues();
  var asist = ss.getSheetByName('Asistencia').getDataRange().getValues();

  var totalHabilitados = 0;
  var porCentro = {};
  for (var c = 1; c < censo.length; c++) {
    if (String(censo[c][7]) === 'Habilitado') {
      totalHabilitados++;
      var ctr = String(censo[c][5]);
      if (!porCentro[ctr]) porCentro[ctr] = { censo: 0, votos: 0 };
      porCentro[ctr].censo++;
    }
  }

  var totalVotos = 0;
  for (var a = 1; a < asist.length; a++) {
    if (String(asist[a][5]) === 'Registrado') {
      totalVotos++;
      var ctrA = String(asist[a][1]);
      if (!porCentro[ctrA]) porCentro[ctrA] = { censo: 0, votos: 0 };
      porCentro[ctrA].votos++;
    }
  }

  registrarBitacora(usuario.cedula, usuario.nombre, 'CONSULTA_PARTICIPACION', 'Total: ' + totalVotos + '/' + totalHabilitados);
  return {
    ok: true,
    horaCorte: ahoraStr(),
    totalCenso: totalHabilitados,
    totalVotantes: totalVotos,
    porCentro: porCentro
  };
}

function obtenerAlertasInternas(usuario) {
  if (usuario.rol !== 'Administrador' && usuario.rol !== 'Asistente') {
    return { ok: false, msg: 'Solo la Comisión Electoral puede ver las alertas.' };
  }
  var hoja = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Alertas');
  var datos = hoja.getDataRange().getValues();
  var lista = [];
  for (var i = datos.length - 1; i >= 1 && lista.length < 30; i--) {
    lista.push({
      id: datos[i][0],
      hora: String(datos[i][1]),
      tipo: datos[i][2],
      cedula: datos[i][3],
      centro: datos[i][5],
      insistio: datos[i][11],
      estado: datos[i][12]
    });
  }
  return { ok: true, alertas: lista };
}

/* ==================== ESCRUTINIO Y TOTALIZACION ==================== */

function guardarEscrutinioMesa(usuario, payload) {
  var cfg = obtenerConfigMapa();
  if (cfg.ESTADO_PROCESO !== 'Escrutinio' && usuario.rol !== 'Administrador') {
    return { ok: false, msg: 'El escrutinio aún no está habilitado (Estado: ' + cfg.ESTADO_PROCESO + ').' };
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var centro = usuario.rol === 'Administrador' ? (payload.centro || usuario.centro) : usuario.centro;
  var mesa = usuario.rol === 'Administrador' ? (payload.mesa || usuario.mesa) : usuario.mesa;

  // Contar asistentes registrados en esa mesa
  var asist = ss.getSheetByName('Asistencia').getDataRange().getValues();
  var asistentesMesa = 0;
  for (var a = 1; a < asist.length; a++) {
    if (String(asist[a][1]) === centro && String(asist[a][2]) === mesa && String(asist[a][5]) === 'Registrado') {
      asistentesMesa++;
    }
  }

  var sumaPapeletas = (parseInt(payload.nulos, 10) || 0) + (parseInt(payload.noMarcados, 10) || 0);
  for (var i = 0; i < payload.votos.length; i++) {
    sumaPapeletas += (parseInt(payload.votos[i].cantidad, 10) || 0);
  }

  if (sumaPapeletas !== asistentesMesa && !String(payload.justificacion || '').trim()) {
    return {
      ok: false,
      requiereJustificacion: true,
      msg: 'Descuadre: papeletas (' + sumaPapeletas + ') no coinciden con asistentes registrados (' + asistentesMesa + '). Indique justificación.'
    };
  }

  var hojaEsc = ss.getSheetByName('Escrutinio');
  var ahora = ahoraStr();
  for (var j = 0; j < payload.votos.length; j++) {
    hojaEsc.appendRow([
      centro, mesa, payload.votos[j].nombre,
      parseInt(payload.votos[j].cantidad, 10) || 0,
      j === 0 ? (parseInt(payload.nulos, 10) || 0) : 0,
      j === 0 ? (parseInt(payload.noMarcados, 10) || 0) : 0,
      usuario.nombre, ahora, String(payload.justificacion || '')
    ]);
  }

  registrarBitacora(usuario.cedula, usuario.nombre, 'ESCRUTINIO_MESA', centro + ' ' + mesa + ' - Papeletas: ' + sumaPapeletas);
  return { ok: true, msg: 'Escrutinio de ' + centro + ' (' + mesa + ') guardado correctamente.' };
}

function obtenerTotalizacion(usuario) {
  if (usuario.rol !== 'Administrador' && usuario.rol !== 'Asistente') {
    return { ok: false, msg: 'Solo la Comisión Electoral puede ver la totalización.' };
  }
  var cfg = obtenerConfigMapa();
  if (cfg.ESTADO_PROCESO === 'Votacion') {
    return { ok: false, msg: 'Resultados ocultos hasta el cierre de la votación.' };
  }

  var hojaEsc = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Escrutinio');
  var datos = hojaEsc.getDataRange().getValues();
  var totales = {};
  var totalValidos = 0;

  for (var i = 1; i < datos.length; i++) {
    var proy = String(datos[i][2]);
    var cant = parseInt(datos[i][3], 10) || 0;
    totales[proy] = (totales[proy] || 0) + cant;
    totalValidos += cant;
  }

  return { ok: true, totalValidos: totalValidos, totales: totales };
}

function cambiarEstadoProceso(usuario, nuevoEstado) {
  if (usuario.rol !== 'Administrador') {
    return { ok: false, msg: 'Solo el Administrador puede cambiar el estado del proceso.' };
  }
  var validos = ['Preparacion', 'Votacion', 'Escrutinio', 'Cerrado'];
  if (validos.indexOf(nuevoEstado) === -1) {
    return { ok: false, msg: 'Estado no válido.' };
  }
  establecerConfig('ESTADO_PROCESO', nuevoEstado);
  registrarBitacora(usuario.cedula, usuario.nombre, 'CAMBIO_ESTADO', 'Nuevo estado: ' + nuevoEstado);
  return { ok: true, estadoProceso: nuevoEstado, msg: 'Estado actualizado a: ' + nuevoEstado };
}
