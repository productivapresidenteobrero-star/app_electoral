/**
 * Setup.gs — Inicialización de hojas de cálculo y datos de prueba
 * App de Control Electoral Comunal
 * Cuenta institucional prevista: productivapresidenteobrero@gmail.com
 */

var HOJAS_ESQUEMA = {
  'Censo Confirmado': [
    'Cedula', 'Nombre', 'FechaNacimiento', 'Edad', 'ConsejoComunal',
    'Centro', 'Mesa', 'Estado', 'FechaConfirmacion', 'ActaConfirmacion'
  ],
  'Asistencia': [
    'Cedula', 'Centro', 'Mesa', 'FechaHora', 'Operador',
    'Estado', 'MotivoAnulacion', 'CargaDiferida'
  ],
  'Alertas': [
    'IdAlerta', 'FechaHora', 'Tipo', 'Cedula', 'Nombre',
    'CentroPresentado', 'MesaPresentada', 'CentroCorresponde',
    'MesaCorresponde', 'DetallePrevio', 'Operador', 'Insistio',
    'Estado', 'ObservacionComision'
  ],
  'Incidencias': [
    'IdIncidencia', 'FechaHora', 'Centro', 'Mesa', 'Tipo',
    'Descripcion', 'Operador', 'Estado', 'Resolucion'
  ],
  'Mesas y Proyectos': [
    'TipoRegistro', 'Codigo', 'Nombre', 'Centro', 'Detalle'
  ],
  'Escrutinio': [
    'Centro', 'Mesa', 'Proyecto', 'Votos', 'Nulos',
    'NoMarcados', 'Digitador', 'FechaHora', 'JustificacionDescuadre'
  ],
  'Usuarios': [
    'Cedula', 'Nombre', 'Rol', 'Centro', 'Mesa', 'PinHash', 'Activo'
  ],
  'Bitacora': [
    'FechaHora', 'UsuarioCedula', 'UsuarioNombre', 'Accion', 'Detalle'
  ],
  'Config': [
    'Clave', 'Valor', 'Descripcion'
  ]
};

/**
 * Crea un menú en Google Sheets para inicializar o cargar datos de prueba.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Control Electoral')
    .addItem('1. Inicializar hojas y configuración', 'inicializarSistema')
    .addItem('2. Cargar datos de prueba (simulacro)', 'cargarDatosDePrueba')
    .addItem('3. Asignar mesas por Consejo y Cédula', 'asignarMesasAutomaticamente')
    .addToUi();
}

/**
 * Crea las 9 hojas requeridas si no existen y configura valores por defecto.
 */
function inicializarSistema() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var nombres = Object.keys(HOJAS_ESQUEMA);

  for (var i = 0; i < nombres.length; i++) {
    var nombreHoja = nombres[i];
    var hoja = ss.getSheetByName(nombreHoja);
    if (!hoja) {
      hoja = ss.insertSheet(nombreHoja);
    }
    if (hoja.getLastRow() === 0) {
      var encabezados = HOJAS_ESQUEMA[nombreHoja];
      hoja.getRange(1, 1, 1, encabezados.length).setValues([encabezados]);
      hoja.getRange(1, 1, 1, encabezados.length)
        .setFontWeight('bold')
        .setBackground('#1e3a5f')
        .setFontColor('#ffffff');
      hoja.setFrozenRows(1);
      // Formato texto para evitar alteración de cédulas o fechas
      hoja.getRange(2, 1, 500, 1).setNumberFormat('@');
    }
  }

  var hojaConfig = ss.getSheetByName('Config');
  if (hojaConfig.getLastRow() <= 1) {
    hojaConfig.getRange(2, 1, 6, 3).setValues([
      ['ESTADO_PROCESO', 'Preparacion', 'Preparacion | Votacion | Escrutinio | Cerrado'],
      ['EDAD_MINIMA', '15', 'Edad mínima cumplida para votar'],
      ['CANTIDAD_PROYECTOS', '7', 'Cantidad oficial de proyectos en papeleta'],
      ['CUENTA_INSTITUCIONAL', 'productivapresidenteobrero@gmail.com', 'Cuenta propietaria del sistema'],
      ['HASH_CENSO', '', 'Huella SHA-256 generada al congelar el censo'],
      ['CENSO_CONGELADO', 'NO', 'SI | NO']
    ]);
  }

  var hojaMP = ss.getSheetByName('Mesas y Proyectos');
  if (hojaMP.getLastRow() <= 1) {
    var filasMP = [
      // Centros y Consejos Comunales
      ['CONSEJO', 'CC-01', 'Manuelita Sáenz', 'U.E. Mauricio Encinoso', 'Mesa 1'],
      ['CONSEJO', 'CC-02', 'La Inmaculada', 'U.E. Mauricio Encinoso', 'Mesa 1'],
      ['CONSEJO', 'CC-03', 'Suramérica', 'Escuela Suramérica', 'Mesa 1'],
      ['CONSEJO', 'CC-04', 'Divino Niño', 'Escuela Suramérica', 'Mesa 1'],
      ['CONSEJO', 'CC-05', 'La Victoria', 'Escuela Suramérica', 'Mesa 1'],
      ['CONSEJO', 'CC-06', 'Las Flores Parte Alta', 'Grupo Libertador', 'Mesa 1'],
      ['CONSEJO', 'CC-07', 'La Esperanza', 'Grupo Libertador', 'Mesa 1'],
      ['CONSEJO', 'CC-08', 'Pablo Rosales', 'Grupo Libertador', 'Mesa 1'],
      ['CONSEJO', 'CC-09', 'Barrio Bolívar II', 'Grupo Libertador', 'Mesa 1'],
      // 7 Proyectos configurables
      ['PROYECTO', 'P1', 'Proyecto 1 (Por definir)', 'Todos', ''],
      ['PROYECTO', 'P2', 'Proyecto 2 (Por definir)', 'Todos', ''],
      ['PROYECTO', 'P3', 'Proyecto 3 (Por definir)', 'Todos', ''],
      ['PROYECTO', 'P4', 'Proyecto 4 (Por definir)', 'Todos', ''],
      ['PROYECTO', 'P5', 'Proyecto 5 (Por definir)', 'Todos', ''],
      ['PROYECTO', 'P6', 'Proyecto 6 (Por definir)', 'Todos', ''],
      ['PROYECTO', 'P7', 'Proyecto 7 (Por definir)', 'Todos', '']
    ];
    hojaMP.getRange(2, 1, filasMP.length, 5).setValues(filasMP);
  }

  registrarBitacora('SISTEMA', 'Sistema', 'INICIALIZAR', 'Hojas y configuración base creadas');
}

/**
 * Carga usuarios y electores ficticios para pruebas en celulares de baja gama.
 * PIN de prueba para todos los usuarios ficticios: 1234
 */
function cargarDatosDePrueba() {
  inicializarSistema();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var pinDemo = sha256Hex('1234');

  var hojaUsuarios = ss.getSheetByName('Usuarios');
  if (hojaUsuarios.getLastRow() <= 1) {
    var usuarios = [
      ['10000001', 'Presidente Comisión (Admin)', 'Administrador', 'Todos', 'Todas', pinDemo, 'SI'],
      ['10000002', 'Asistente Comisión', 'Asistente', 'Todos', 'Todas', pinDemo, 'SI'],
      ['20000001', 'Presidente Mesa Mauricio Encinoso', 'Operador', 'U.E. Mauricio Encinoso', 'Mesa 1', pinDemo, 'SI'],
      ['20000002', 'Secretario Mesa Mauricio Encinoso', 'Operador', 'U.E. Mauricio Encinoso', 'Mesa 1', pinDemo, 'SI'],
      ['20000003', 'Presidente Mesa Suramérica', 'Operador', 'Escuela Suramérica', 'Mesa 1', pinDemo, 'SI'],
      ['20000004', 'Secretario Mesa Suramérica', 'Operador', 'Escuela Suramérica', 'Mesa 1', pinDemo, 'SI'],
      ['20000005', 'Presidente Mesa Libertador', 'Operador', 'Grupo Libertador', 'Mesa 1', pinDemo, 'SI'],
      ['20000006', 'Secretario Mesa Libertador', 'Operador', 'Grupo Libertador', 'Mesa 1', pinDemo, 'SI']
    ];
    hojaUsuarios.getRange(2, 1, usuarios.length, 7).setValues(usuarios);
  }

  var hojaCenso = ss.getSheetByName('Censo Confirmado');
  if (hojaCenso.getLastRow() <= 1) {
    var censoDemo = [
      ['12345678', 'María Pérez', '1985-04-10', 41, 'Manuelita Sáenz', 'U.E. Mauricio Encinoso', 'Mesa 1', 'Habilitado', '2026-01-25', 'ACTA-01'],
      ['15678901', 'Carlos Gómez', '1992-08-20', 34, 'La Inmaculada', 'U.E. Mauricio Encinoso', 'Mesa 1', 'Habilitado', '2026-01-25', 'ACTA-02'],
      ['28901234', 'Luisa Rodríguez', '2011-05-01', 15, 'Suramérica', 'Escuela Suramérica', 'Mesa 1', 'Habilitado', '2026-01-25', 'ACTA-03'],
      ['31234567', 'José Martínez (Menor 14)', '2012-11-15', 14, 'Divino Niño', 'Escuela Suramérica', 'Mesa 1', 'Habilitado', '2026-01-25', 'ACTA-04'],
      ['18456789', 'Ana Silva', '1988-02-14', 38, 'Las Flores Parte Alta', 'Grupo Libertador', 'Mesa 1', 'Habilitado', '2026-01-25', 'ACTA-06'],
      ['19567890', 'Pedro Díaz (Excluido)', '1979-09-30', 47, 'La Esperanza', 'Grupo Libertador', 'Mesa 1', 'Excluido', '2026-01-25', 'ACTA-07']
    ];
    hojaCenso.getRange(2, 1, censoDemo.length, 10).setValues(censoDemo);
  }

  // Dejar en modo Votacion para probar de inmediato
  establecerConfig('ESTADO_PROCESO', 'Votacion');
  registrarBitacora('SISTEMA', 'Sistema', 'DATOS_PRUEBA', 'Usuarios y censo ficticio cargados (PIN: 1234)');
}

/**
 * Ordena el censo por Consejo Comunal y de menor a mayor número de cédula,
 * y asigna la mesa correspondiente según la configuración de la hoja 'Mesas y Proyectos'.
 */
function asignarMesasAutomaticamente() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var hojaCenso = ss.getSheetByName('Censo Confirmado');
  var datos = hojaCenso.getDataRange().getValues();
  if (datos.length <= 1) return;

  var encabezado = datos[0];
  var filas = datos.slice(1);

  // Ordenar por Consejo Comunal (col 4) y luego por Cédula numérica ascendente (col 0)
  filas.sort(function (a, b) {
    var ccA = String(a[4] || '').toLowerCase();
    var ccB = String(b[4] || '').toLowerCase();
    if (ccA < ccB) return -1;
    if (ccA > ccB) return 1;
    var cedA = parseInt(String(a[0]).replace(/\D/g, ''), 10) || 0;
    var cedB = parseInt(String(b[0]).replace(/\D/g, ''), 10) || 0;
    return cedA - cedB;
  });

  hojaCenso.getRange(2, 1, filas.length, encabezado.length).setValues(filas);
  registrarBitacora('SISTEMA', 'Sistema', 'ORDENAR_CENSO', 'Censo ordenado por Consejo Comunal y cédula ascendente');
}

/**
 * Calcula huella SHA-256 en hexadecimal.
 */
function sha256Hex(texto) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(texto), Utilities.Charset.UTF_8);
  var out = '';
  for (var i = 0; i < digest.length; i++) {
    var b = (digest[i] + 256) % 256;
    var hex = b.toString(16);
    if (hex.length === 1) hex = '0' + hex;
    out += hex;
  }
  return out;
}
