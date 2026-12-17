/* Pruebas sobre los módulos reales; no escriben en la base de producción. */
/* eslint-disable @typescript-eslint/no-require-imports -- Harness CommonJS de node:test. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')
function cargar(ruta, mocks = {}) {
  const archivo = path.join(root, ruta)
  const source = ts.transpileModule(fs.readFileSync(archivo, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText
  const evaluado = { exports: {} }
  const req = id => {
    if (Object.hasOwn(mocks, id)) return mocks[id]
    if (id === 'server-only') return {}
    if (id.startsWith('@/')) return cargar(id.slice(2) + '.ts', mocks)
    if (id.startsWith('.')) return cargar(path.relative(root, path.resolve(path.dirname(archivo), id)) + '.ts', mocks)
    return require(id)
  }
  vm.runInThisContext('(function(require,module,exports,process,Buffer,AbortSignal){' + source + '\n})', { filename: archivo })(req, evaluado, evaluado.exports, process, Buffer, AbortSignal)
  return evaluado.exports
}
const v = cargar('lib/formulario-validacion.ts')
const fechas = cargar('lib/formularios-tipos.ts')
const exp = cargar('lib/exportaciones.ts')
const form = { campos: ['nombre', 'apellido', 'telefono', 'email'], email_opcional: true }
const datos = { nombre: ' Ana ', apellido: ' Pérez ', telefono: '+54 (261) 555-1234', email: '' }
test('Azul institucional unificado en portal, PWA, documentos y correos', () => {
  const archivos = ['app/portal.css', 'app/globals.css', 'app/layout.tsx', 'app/manifest.ts', 'app/actions/email.ts', 'components/GestorFormularios.tsx', 'app/interno/page.tsx', 'app/ventas/page.tsx']
  for (const archivo of archivos) assert.doesNotMatch(fs.readFileSync(path.join(root, archivo), 'utf8'), /#(?:0f206c|003087|1a3399)|rgba\(15,\s*32,\s*108,/i, archivo)
  const css = fs.readFileSync(path.join(root, 'app/portal.css'), 'utf8')
  assert.match(css, /--amp-blue:\s*#1F3855/)
  for (const clase of ['portal-home', 'registration-page', 'registration-loading', 'admin-login', 'admin-shell']) {
    assert.match(css, new RegExp('\\.' + clase + ' \\{[^}]*background: var\\(--amp-blue\\)'))
  }
  const manifest = cargar('app/manifest.ts').default()
  assert.equal(manifest.theme_color, '#1F3855')
  assert.equal(manifest.background_color, '#1F3855')
  assert.ok(manifest.icons.every(icon => icon.type === 'image/png' && icon.src === `/portal-icon-${icon.sizes.split('x')[0]}.png`))
  assert.match(fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8'), /themeColor: '#1F3855'/)
  const canales = [31, 56, 85].map(c => c / 255).map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const luminancia = canales[0] * 0.2126 + canales[1] * 0.7152 + canales[2] * 0.0722
  assert.ok(1.05 / (luminancia + 0.05) >= 7, 'Texto blanco con contraste alto sobre el azul institucional')
})

test('El portal usa el logo nuevo en blanco, sin fondo y con el mismo dibujo que la versión impresa', () => {
  const azul = fs.readFileSync(path.join(root, 'public/logo-andres-merino-impresion.svg'), 'utf8').trim().replace(/\r\n/g, '\n')
  const blanco = fs.readFileSync(path.join(root, 'public/logo-andres-merino-blanco.svg'), 'utf8').trim().replace(/\r\n/g, '\n')
  assert.equal(blanco, azul.replaceAll('fill="#1f3855"', 'fill="#ffffff"'))
  assert.ok(Buffer.byteLength(blanco) < 20000)
  for (const archivo of ['app/page.tsx', 'app/admin/page.tsx', 'app/form/[slug]/FormPublico.tsx']) {
    const fuente = fs.readFileSync(path.join(root, archivo), 'utf8')
    assert.doesNotMatch(fuente, /loog-amp\.jpg|logo-andres-merino-70\.png/)
    assert.match(fuente, /logo-andres-merino-blanco\.svg/)
  }
})

test('Favicon, Apple y acceso directo usan exactamente el fondo institucional', async () => {
  const sharp = require('sharp')
  for (const [archivo, size] of [['app/icon.png', 64], ['app/apple-icon.png', 180], ['public/portal-icon-192.png', 192], ['public/portal-icon-512.png', 512]]) {
    const { data, info } = await sharp(path.join(root, archivo)).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    assert.equal(info.width, size)
    assert.equal(info.height, size)
    assert.deepEqual(Array.from(data.subarray(0, 3)), [31, 56, 85], archivo)
  }
  const ico = fs.readFileSync(path.join(root, 'app/favicon.ico'))
  assert.equal(ico.readUInt16LE(2), 1)
  assert.equal(ico.readUInt16LE(4), 4)
  for (const [i, size] of [16, 32, 48, 64].entries()) {
    const entry = 6 + i * 16
    assert.equal(ico[entry], size)
    const offset = ico.readUInt32LE(entry + 12)
    assert.equal(ico[offset + 25], 6, 'PNG RGBA dentro del ICO, compatible con Turbopack')
  }
  assert.equal(fs.existsSync(path.join(root, 'app/icon.jpg')), false)
  assert.equal(fs.existsSync(path.join(root, 'app/apple-icon.jpg')), false)
})

test('La marca pública muestra sólo el logo y la agenda conserva el enlace de administración', () => {
  const mocks = { 'next/link': { default: () => null }, 'next/image': { default: () => null }, '@/app/actions/formularios': {}, '@/components/Toast': { Toast: () => null } }
  const { default: Home } = cargar('app/page.tsx', mocks)
  const { default: FormPublico } = cargar('app/form/[slug]/FormPublico.tsx', { ...mocks, react: { useState: inicial => [inicial, () => {}], useCallback: fn => fn } })
  for (const [pantalla, clase] of [[Home(), 'portal-brand'], [FormPublico({ slug: 'qa', inicial: { formulario: { id: 'qa', titulo: 'Evento', campos: ['nombre'] } } }), 'registration-brand']]) {
    const marca = nodosInscriptos(pantalla).find(n => n.props?.className === clase)
    const hijos = [].concat(marca.props.children)
    assert.equal(hijos.length, 1)
    assert.equal(hijos[0].props.src, '/logo-andres-merino-blanco.svg')
  }
  const pie = nodosInscriptos(Home()).find(n => n.type === 'footer')
  assert.ok(nodosInscriptos(pie).some(n => n.props.href === '/admin' && textoInscriptos(n) === 'Administración'))
  assert.equal(cargar('app/manifest.ts').default().short_name, 'Portal')
  for (const archivo of ['app/page.tsx', 'app/admin/page.tsx', 'app/form/[slug]/FormPublico.tsx', 'app/form/[slug]/page.tsx', 'app/layout.tsx', 'app/manifest.ts']) assert.doesNotMatch(fs.readFileSync(path.join(root, archivo), 'utf8'), /Portal AMP/)
})

test('Registro del regalo sólo disponible el 29 de octubre en Mendoza', () => {
  const horario = { fecha_apertura: '2026-10-29T00:00:00-03:00', fecha_cierre: '2026-10-30T00:00:00-03:00' }
  assert.ok(v.errorHorarioFormulario(horario, new Date('2026-10-29T02:59:59.999Z')))
  assert.equal(v.errorHorarioFormulario(horario, new Date('2026-10-29T03:00:00Z')), null)
  assert.equal(v.errorHorarioFormulario(horario, new Date('2026-10-30T02:59:59.999Z')), null)
  assert.ok(v.errorHorarioFormulario(horario, new Date('2026-10-30T03:00:00Z')))
  assert.equal(v.errorHorarioFormulario({}), null)
})
test('Pattern de teléfono compatible con validación HTML moderna', () => {
  const fuente = fs.readFileSync(path.join(root, 'app/form/[slug]/FormPublico.tsx'), 'utf8')
  const literal = fuente.match(/campoId === 'telefono' \? '([^']+)' : campoId === 'dni'/)[1]
  const pattern = literal.replace(/\\\\/g, '\\')
  const regex = new RegExp('^(?:' + pattern + ')$', 'v')
  assert.equal(regex.test('+54 (261) 555-1234'), true)
  assert.equal(regex.test('abc'), false)
})
test('Email opcional y teléfono normalizado, sin campos extra', () => {
  assert.deepEqual(v.validarDatosFormulario(form, { ...datos, admin: 'true' }).datos, { nombre: 'Ana', apellido: 'Pérez', telefono: '+542615551234', email: '' })
})
test('Email se normaliza para el índice anti-duplicado', () => {
  assert.equal(v.validarDatosFormulario(form, { ...datos, email: ' ANA@EJEMPLO.COM ' }).datos.email, 'ana@ejemplo.com')
})
for (const telefono of ['abc', '123', '1234567890123456', '261<script>1234567']) test('Rechaza teléfono inválido: ' + telefono, () => assert.ok(v.validarDatosFormulario(form, { ...datos, telefono }).error))
test('Email obligatorio y formato inválido se rechazan', () => {
  assert.ok(v.validarDatosFormulario({ ...form, email_opcional: false }, datos).error)
  assert.ok(v.validarDatosFormulario(form, { ...datos, email: 'ana@' }).error)
})
test('No acepta nombres vacíos, extensos ni objetos', () => {
  for (const nombre of ['', 'a'.repeat(501), { toString: () => 'Ana' }]) assert.ok(v.validarDatosFormulario(form, { ...datos, nombre }).error)
})
test('Valida DNI y opciones personalizadas en servidor', () => {
  assert.ok(v.validarDatosFormulario({ campos: ['dni'] }, { dni: 'abc' }).error)
  const config = { campos: [], campos_custom: [{ id: 'talle', label: 'Talle', tipo: 'opciones', opciones: ['M', 'L'] }] }
  assert.ok(v.validarDatosFormulario(config, { talle: 'XL' }).error)
  assert.equal(v.validarDatosFormulario(config, { talle: 'M' }).datos.talle, 'M')
})
test('Configuración no admite IDs duplicados o campos desconocidos', () => {
  assert.ok(v.validarCamposFormulario({ campos: ['nombre', 'nombre'] }))
  assert.ok(v.validarCamposFormulario({ campos: ['admin'] }))
  assert.ok(v.validarCamposFormulario({ campos: ['nombre'], campos_custom: [{ id: 'nombre', label: 'Otro', tipo: 'text' }] }))
})
test('Cierre Mendoza UTC-3, ida y vuelta', () => {
  assert.equal(fechas.fechaCierreUTC('2026-10-15T18:00'), '2026-10-15T21:00:00.000Z')
  assert.equal(fechas.fechaCierreLocal('2026-10-15T21:00:00.000Z'), '2026-10-15T18:00')
  assert.equal(fechas.fechaCierreUTC(''), null)
  assert.throws(() => fechas.fechaCierreUTC('sin fecha'))
})
test('Cartelera retira las capacitaciones al empezar, con horario de Mendoza e inicio del rango', () => {
  assert.equal(fechas.eventoVigenteEnCartelera('2026-10-29', '18:00 a 20:00 hs', new Date('2026-10-29T20:59:59.999Z')), true)
  assert.equal(fechas.eventoVigenteEnCartelera('2026-10-29', '18:00 a 20:00 hs', new Date('2026-10-29T21:00:00Z')), false)
  assert.equal(fechas.eventoVigenteEnCartelera('2026-11-17', '18:00 hs', new Date('2026-11-18T17:00:00Z')), false)
  assert.equal(v.errorHorarioFormulario({ fecha_evento: '2026-11-17', hora_evento: '18:00 hs' }, new Date('2026-11-18T17:00:00Z')), null)
  assert.equal(fechas.eventoVigenteEnCartelera('2026-10-29', '', new Date('2026-10-30T02:58:59Z')), true)
  assert.equal(fechas.eventoVigenteEnCartelera('2026-10-29', '', new Date('2026-10-30T02:59:00Z')), false)
  assert.equal(fechas.eventoVigenteEnCartelera('2026-10-29', '18:00 hs', new Date('2026-10-20T20:00:00Z')), true)
  assert.equal(fechas.eventoVigenteEnCartelera(null, null), true)
  assert.equal(fechas.eventoVigenteEnCartelera('fecha pendiente', '18:00 hs'), true)
  assert.equal(fechas.eventoVigenteEnCartelera('2026-13-29', '18:00 hs'), true)
})

test('Cierre automático contempla cambio de mes/año, fecha inválida y hora no especificada', () => {
  for (const [fecha, hora, esperado] of [
    ['2026-11-12', '18:00 hs', '2026-11-13T21:00:00.000Z'],
    ['2026-10-29', '18:00 a 20:00 hs', '2026-10-30T23:00:00.000Z'],
    ['2026-12-31', '9:05 hs', '2027-01-01T12:05:00.000Z'],
    ['2028-02-29', '18:00', '2028-03-01T21:00:00.000Z'],
    ['2026-10-29', '', '2026-10-31T02:59:00.000Z'],
  ]) assert.equal(fechas.cierreAutomaticoEvento(fecha, hora).toISOString(), esperado)
  for (const fecha of [null, '', 'fecha pendiente', '2026-02-30', '2026-13-01']) assert.equal(fechas.cierreAutomaticoEvento(fecha, '18:00'), null)
})

test('Inscripción cierra exactamente a las 24 horas y conserva un cierre manual anterior', () => {
  const evento = { fecha_evento: '2026-11-12', hora_evento: '18:00 hs' }
  assert.equal(v.errorHorarioFormulario(evento, new Date('2026-11-13T20:59:59.999Z')), null)
  assert.match(v.errorHorarioFormulario(evento, new Date('2026-11-13T21:00:00Z')), /finalizó/)
  assert.match(v.errorHorarioFormulario({ ...evento, fecha_cierre: '2026-11-12T21:00:00Z' }, new Date('2026-11-12T21:00:00Z')), /plazo/)
  assert.ok(v.errorHorarioFormulario({ ...evento, fecha_cierre: '2026-11-20T21:00:00Z' }, new Date('2026-11-13T21:00:00Z')))
})

test('CSV neutraliza fórmulas y escapa comillas', () => {
  for (const s of ['=1+1', ' @SUM(A1)', '+123', '-2']) assert.ok(exp.celdaCSV(s).startsWith('"\''))
  assert.equal(exp.celdaCSV('Ana "Pérez"'), '"Ana ""Pérez"""')
})
test('PDF y mails escapan HTML', () => assert.equal(exp.escaparHTML('<script a="x">&\'</script>'), '&lt;script a=&quot;x&quot;&gt;&amp;&#39;&lt;/script&gt;'))
test('Paginar supera el límite de 1.000 sin perder registros', async () => {
  const { leerPaginas } = cargar('lib/paginacion.ts')
  const rows = Array.from({ length: 1201 }, (_, id) => ({ id }))
  assert.equal((await leerPaginas(async (d, h) => ({ data: rows.slice(d, h + 1), error: null }))).length, 1201)
  await assert.rejects(leerPaginas(async () => ({ data: null, error: new Error('offline') })))
})
test('Cookie administrativa firmada, alterada, ausente y logout', async () => {
  const previoPass = process.env.ADMIN_PASSWORD, previoMail = process.env.ADMIN_EMAIL
  process.env.ADMIN_PASSWORD = 'test-sin-credenciales-reales'
  process.env.ADMIN_EMAIL = 'test@example.test'
  let cookie, options
  const sesion = cargar('lib/admin-session.ts', { 'next/headers': { cookies: async () => ({ set: (_n, valor, opts) => { cookie = valor; options = opts }, get: () => cookie ? { value: cookie } : undefined, delete: () => { cookie = undefined } }) } })
  try {
    assert.equal(await sesion.haySesionAdmin(), false)
    await assert.rejects(sesion.exigirAdmin())
    await sesion.crearSesionAdmin()
    assert.equal(await sesion.haySesionAdmin(), true)
    assert.equal(options.httpOnly, true)
    cookie += 'alterada'; assert.equal(await sesion.haySesionAdmin(), false)
    await sesion.eliminarSesionAdmin(); assert.equal(await sesion.haySesionAdmin(), false)
  } finally {
    if (previoPass === undefined) delete process.env.ADMIN_PASSWORD; else process.env.ADMIN_PASSWORD = previoPass
    if (previoMail === undefined) delete process.env.ADMIN_EMAIL; else process.env.ADMIN_EMAIL = previoMail
  }
})
const baseMocks = { 'next/cache': { unstable_noStore() {}, revalidatePath() {}, revalidateTag() {} }, '@/lib/admin-session': { exigirAdmin: async () => {} }, '@/lib/supabase': { supabase: { from: () => { throw new Error('No debe consultar DB') } } } }

test('Cartelera conserva eventos completos, distingue espera y oculta invitaciones privadas', async () => {
  const eventos = [
    { id: 'completo', slug: 'completo', cupo_maximo: 55, lista_espera: false },
    { id: 'espera', slug: 'espera', cupo_maximo: 55, lista_espera: true },
    { id: 'abierto', slug: 'abierto', cupo_maximo: 55, lista_espera: false },
    { id: 'oculto', slug: 'invitacion-privada', mostrar_en_cartelera: false },
    { id: 'codigo', slug: 'con-invitacion', codigo_acceso: 'privado' },
    { id: 'pasado', slug: 'evento-pasado', fecha_evento: '2000-01-01', hora_evento: '18:00 hs' },
    { id: 'programado', slug: 'programado', fecha_apertura: '2099-01-01T23:00:00Z' },
  ].map(f => ({ ...f, estado: 'abierto', inscripciones: [{ count: f.id === 'abierto' ? 54 : 55 }] }))
  const supabase = { from: tabla => {
    let id
    let candidatas = eventos
    const query = {
      select: () => query, eq: (campo, valor) => { if (campo === 'formulario_id') id = valor; return query }, order: () => query,
      not(campo, op, valor) {
        assert.deepEqual([campo, op, valor], ['mostrar_en_cartelera', 'is', false])
        candidatas = candidatas.filter(f => f.mostrar_en_cartelera !== false)
        return query
      },
      or(filtro) {
        assert.equal(filtro, 'codigo_acceso.is.null,codigo_acceso.eq.""')
        candidatas = candidatas.filter(f => !f.codigo_acceso)
        return query
      },
      abortSignal: async () => tabla === 'formularios_config' ? { data: candidatas, error: null } : { count: id === 'abierto' ? 54 : 55, error: null },
    }
    return query
  } }
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': { supabase }, '@/lib/formulario-config': {}, 'next/server': { after() {} } })
  const cartelera = await actions.listarCartelera()
  assert.equal(cartelera.length, 4)
  assert.deepEqual(cartelera.map(e => e.estado), ['completo', 'espera', 'abierto', 'programado'])
  assert.ok(cartelera.every(e => !('confirmados' in e) && !('cupo_maximo' in e)))

  const Link = () => null
  const { default: Home } = cargar('app/page.tsx', { 'next/link': { default: Link }, 'next/image': { default: () => null }, '@/app/actions/formularios': { listarCartelera: async () => cartelera } })
  assert.equal(nodosInscriptos(Home()).find(n => n.props?.id === 'agenda-titulo').props.children, 'Próximas capacitaciones')
  function buscarAgenda(elemento) {
    if (!elemento || typeof elemento !== 'object') return null
    if (typeof elemento.type === 'function' && elemento.type.name === 'Agenda') return elemento
    for (const hijo of [].concat(elemento.props?.children ?? [])) { const encontrado = buscarAgenda(hijo); if (encontrado) return encontrado }
    return null
  }
  const agenda = await buscarAgenda(Home()).type()
  const tarjetas = agenda.props.children
  function texto(elemento) { return typeof elemento === 'string' ? elemento : [].concat(elemento?.props?.children ?? []).map(texto).join(' ') }
  assert.equal(tarjetas[0].type, 'article')
  assert.equal(tarjetas[0].props.href, undefined)
  assert.match(texto(tarjetas[0]), /Cupos completados/)
  assert.doesNotMatch(texto(tarjetas[0]), /Reservar mi lugar/)
  assert.equal(tarjetas[1].type, Link)
  assert.match(texto(tarjetas[1]), /Anotarme en lista de espera/)
  assert.equal(tarjetas[2].type, Link)
  assert.match(texto(tarjetas[2]), /Reservar mi lugar/)
  assert.match(texto(tarjetas[2]), /Cupos limitados/)
  assert.doesNotMatch(texto(tarjetas[2]), /\d+ lugares disponibles/)
  assert.equal(tarjetas[3].type, 'article')
  assert.match(texto(tarjetas[3]), /Inscripciones próximamente/)
})
test('Mundial cerrado rechaza todas las cargas sin tocar DB', async () => {
  const actions = cargar('app/actions/sorteos.ts', baseMocks)
  for (const fn of ['registrarVenta', 'registrarInterno', 'registrarCharla']) assert.ok((await actions[fn](new FormData())).error)
})
function dbMock(formulario, errorInsert = null, enEspera = false) {
  let insertado
  const resultado = { data: formulario, error: null }
  const query = { select: () => query, eq: () => query, single: async () => resultado, limit: async () => ({ data: [], error: null }), insert: d => { insertado = d; resultado.data = { id: 'respuesta-prueba', creado_at: '2026-11-18T21:00:00Z', presente: false, en_espera: enEspera }; resultado.error = errorInsert; return query } }
  return { supabase: { from: () => query }, insertado: () => insertado }
}

test('Apertura y cierre bloquean lectura y POST antes de escribir en DB', async () => {
  for (const horario of [{ fecha_apertura: '2080-10-29T03:00:00Z' }, { fecha_cierre: '2000-10-30T03:00:00Z' }, { fecha_evento: '2000-10-29', hora_evento: '18:00 hs' }]) {
    const config = { ...form, id: 'regalo', titulo: 'Octubre Rosa', estado: 'abierto', mostrar_en_cartelera: false, ...horario }
    const db = dbMock(config)
    const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': { leerConfiguracionPublica: async () => config }, 'next/server': { after() {} } })
    const publico = await actions.obtenerFormularioPorSlug('regalo')
    assert.ok(publico.error)
    assert.equal(publico.privado, true)
    assert.equal(publico.titulo, 'Octubre Rosa')
    assert.equal(publico.formulario, undefined)
    assert.ok((await actions.registrarFormulario('regalo', datos)).error)
    assert.equal(db.insertado(), undefined)
  }
})

test('Regalo exige email y empresa/estudio sin pedir dirección', () => {
  const config = { campos: ['nombre', 'apellido', 'telefono', 'email'], campos_custom: [{ id: 'empresa_estudio', label: 'Empresa / Estudio de arquitectura', tipo: 'text' }], email_opcional: false }
  const completos = { ...datos, email: 'ana@example.test', empresa_estudio: 'Estudio Ana' }
  assert.equal(v.validarDatosFormulario(config, completos).error, undefined)
  for (const campo of ['email', 'empresa_estudio']) assert.ok(v.validarDatosFormulario(config, { ...completos, [campo]: '' }).error)
  assert.equal(v.validarDatosFormulario(config, { ...completos, direccion: 'No conservar' }).datos.direccion, undefined)
})
test('Invitación sólo por enlace permite nombre y apellido sin pedir código', async () => {
  const invitacion = { id: 'evento-privado', campos: ['nombre', 'apellido'], estado: 'abierto', mostrar_en_cartelera: false, codigo_acceso: null }
  const db = dbMock(invitacion)
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': { leerConfiguracionPublica: async () => invitacion }, 'next/server': { after() {} } })
  const publico = await actions.obtenerFormularioPorSlug('enlace-privado')
  assert.equal(publico.formulario.mostrar_en_cartelera, false)
  assert.deepEqual(publico.formulario.campos, ['nombre', 'apellido'])
  assert.equal(publico.requiereCodigo, undefined)
  assert.equal((await actions.registrarFormulario(invitacion.id, { nombre: 'Ana', apellido: 'Pérez' })).success, true)
  assert.deepEqual(db.insertado().datos, { nombre: 'Ana', apellido: 'Pérez' })
})

test('Invitación por enlace no muestra accesos a la agenda antes ni después del registro', () => {
  const Link = () => null
  const invitacion = { id: 'privado', titulo: 'Aniversario', campos: ['nombre', 'apellido'], mostrar_en_cartelera: false }
  function enlaces(elemento) {
    if (!elemento || typeof elemento !== 'object') return []
    return (elemento.type === Link ? [elemento] : []).concat([].concat(elemento.props?.children ?? []).flatMap(enlaces))
  }
  function pantalla(formulario, enviado = false) {
    let estado = 0
    const { default: FormPublico } = cargar('app/form/[slug]/FormPublico.tsx', {
      react: { useState: inicial => [estado++ === 4 ? enviado : inicial, () => {}], useCallback: fn => fn },
      'next/link': { default: Link }, 'next/image': { default: () => null },
      '@/app/actions/formularios': {}, '@/components/Toast': { Toast: () => null },
    })
    return FormPublico({ slug: 'privado', inicial: { formulario } })
  }
  assert.equal(enlaces(pantalla(invitacion)).length, 0)
  assert.equal(enlaces(pantalla(invitacion, true)).length, 0)
  assert.equal(enlaces(pantalla({ ...invitacion, mostrar_en_cartelera: true })).length, 1)
})

test('Octubre Rosa exige nombre, apellido, teléfono y mail antes de guardar', async () => {
  const db = dbMock({ ...form, id: 'octubre-rosa', estado: 'abierto', email_opcional: false, cupo_maximo: 36 })
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': {}, 'next/server': { after() {} } })
  for (const campo of form.campos) {
    const incompleto = { ...datos, email: 'prueba@example.test', [campo]: '' }
    assert.ok((await actions.registrarFormulario('octubre-rosa', incompleto)).error)
    assert.equal(db.insertado(), undefined)
  }
})

test('Registro aplica whitelist y valida sin email', async () => {
  const db = dbMock({ ...form, id: 'evento-prueba', estado: 'abierto' })
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': {}, 'next/server': { after() {} } })
  assert.equal((await actions.registrarFormulario('evento-prueba', { ...datos, intruso: 'valor' })).success, true)
  assert.equal(db.insertado().datos.intruso, undefined)
})
for (const err of [{ code: '23505', message: 'duplicate' }, { code: 'P0001', message: 'Cupos agotados.' }]) test('No confirma si DB rechaza: ' + err.code, async () => {
  const db = dbMock({ ...form, estado: 'abierto' }, err)
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': {}, 'next/server': { after() {} } })
  assert.ok((await actions.registrarFormulario('id', datos)).error)
})

test('Aniversario informa duplicado de nombre y apellido sin confundirlo con email', async () => {
  for (const [constraint, esperado] of [
    ['amp_aniversario_nombre_apellido_unico', 'Ya estás inscripto con ese nombre y apellido.'],
    ['formularios_respuestas_email_unico', 'Este mail ya está registrado en este evento.'],
  ]) {
    const db = dbMock({ campos: ['nombre', 'apellido'], estado: 'abierto' }, { code: '23505', message: `duplicate key value violates unique constraint "${constraint}"` })
    const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': {}, 'next/server': { after() { throw new Error('No se debe confirmar ni enviar correo') } } })
    const res = await actions.registrarFormulario('invitacion-qa', { nombre: 'Ana', apellido: 'Pérez' })
    assert.equal(res.error, esperado)
    assert.equal(res.success, undefined)
  }
})
test('Alta manual requiere sesión y sólo el admin puede cargar sin código público', async () => {
  const config = { campos: ['nombre', 'apellido'], estado: 'abierto', codigo_acceso: 'qa-privado' }
  const db = dbMock(config)
  const mocks = { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': {}, 'next/server': { after() { throw new Error('No hay correo para enviar') } } }
  const envio = { nombre: ' Ana ', apellido: 'Pérez', presente: 'true', email: 'no-se-guarda@example.test' }
  const sinSesion = cargar('app/actions/formularios.ts', { ...mocks, '@/lib/admin-session': { exigirAdmin: async () => { throw new Error('Sin sesión') } } })
  assert.match((await sinSesion.agregarInscriptoFormulario('evento-qa', envio)).error, /sesión venció/)
  const actions = cargar('app/actions/formularios.ts', mocks)
  assert.match((await actions.registrarFormulario('evento-qa', envio)).error, /Código de acceso incorrecto/)
  assert.match((await actions.agregarInscriptoFormulario('evento-qa', { nombre: 'Ana' })).error, /campos obligatorios/)
  assert.equal(db.insertado(), undefined)
  const res = await actions.agregarInscriptoFormulario('evento-qa', envio)
  assert.deepEqual(db.insertado(), { formulario_id: 'evento-qa', datos: { nombre: 'Ana', apellido: 'Pérez' } })
  assert.equal(res.success, true)
  assert.deepEqual(res.inscripto, { id: 'respuesta-prueba', creado_at: '2026-11-18T21:00:00Z', presente: false, en_espera: false, datos: { nombre: 'Ana', apellido: 'Pérez' } })
  const publico = cargar('app/actions/formularios.ts', { ...mocks, '@/lib/supabase': dbMock(config) })
  assert.deepEqual(await publico.registrarFormulario('evento-qa', envio, config.codigo_acceso), { success: true, enEspera: false })
})

test('Alta manual respeta el cierre, los cupos y el rechazo de duplicados', async () => {
  const config = { campos: ['nombre', 'apellido'], estado: 'abierto' }
  const envio = { nombre: 'Ana', apellido: 'Pérez' }
  const mocks = { ...baseMocks, '@/lib/formulario-config': {}, 'next/server': { after() {} } }
  for (const restriccion of [{ estado: 'cerrado' }, { archivado: true }, { fecha_cierre: '2000-01-01T00:00:00Z' }]) {
    const db = dbMock({ ...config, ...restriccion })
    const actions = cargar('app/actions/formularios.ts', { ...mocks, '@/lib/supabase': db })
    assert.ok((await actions.agregarInscriptoFormulario('evento-qa', envio)).error)
    assert.equal(db.insertado(), undefined)
  }
  for (const [err, mensaje] of [
    [{ code: 'P0001', message: 'Cupos agotados.' }, /Cupos completados/],
    [{ code: '23505', message: 'amp_aniversario_nombre_apellido_unico' }, /nombre y apellido/],
    [{ code: '23505', message: 'formularios_respuestas_email_unico' }, /mail ya está registrado/],
  ]) {
    const actions = cargar('app/actions/formularios.ts', { ...mocks, '@/lib/supabase': dbMock(config, err) })
    const res = await actions.agregarInscriptoFormulario('evento-qa', envio)
    assert.match(res.error, mensaje)
    assert.equal(res.inscripto, undefined)
  }
  const espera = cargar('app/actions/formularios.ts', { ...mocks, '@/lib/supabase': dbMock(config, null, true) })
  assert.equal((await espera.agregarInscriptoFormulario('evento-qa', envio)).inscripto.en_espera, true)
})

test('Evento cerrado y privado rechazan por servidor', async () => {
  for (const config of [{ estado: 'cerrado' }, { estado: 'abierto', codigo_acceso: 'privado' }, { estado: 'abierto', archivado: true }]) {
    const db = dbMock({ ...form, ...config })
    const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/supabase': db, '@/lib/formulario-config': {}, 'next/server': { after() {} } })
    assert.ok((await actions.registrarFormulario('id', datos)).error)
    assert.equal(db.insertado(), undefined)
  }
})
test('Sorteo revela un ganador sólo después de guardar el acta', async () => {
  let guardado = false
  for (const falla of [true, false]) {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { valor: true } }), insert: async () => { guardado = !falla; return { error: falla ? { message: 'offline' } : null } } }
    const actions = cargar('app/actions/sorteos.ts', { ...baseMocks, '@/lib/supabase': { supabase: { from: () => query } }, '@/lib/paginacion': { leerPaginas: async () => [{ id: 'factura-1', nombre: 'QA', monto: 150000 }] } })
    const resultado = await actions.sortearVentasPodio()
    if (falla) { assert.ok(resultado.error); assert.equal(resultado.ganador, undefined) }
    else { assert.equal(guardado, true); assert.equal(resultado.ganador.id, 'factura-1') }
  }
})
test('Archivo de Mundial cerrado impide nuevos sorteos', async () => {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { valor: false } }) }
  const actions = cargar('app/actions/sorteos.ts', { ...baseMocks, '@/lib/supabase': { supabase: { from: () => query } } })
  assert.ok((await actions.sortearVentasPodio()).error)
})
function nodosInscriptos(arbol) {
  if (Array.isArray(arbol)) return arbol.flatMap(nodosInscriptos)
  if (!arbol || typeof arbol !== 'object') return []
  return [arbol, ...nodosInscriptos(arbol.props?.children)]
}
function textoInscriptos(arbol) {
  if (Array.isArray(arbol)) return arbol.map(textoInscriptos).join('')
  if (typeof arbol === 'string' || typeof arbol === 'number') return String(arbol)
  return textoInscriptos(arbol?.props?.children ?? [])
}
function tablaInscriptosQA(filas, config = {}, acciones = {}) {
  let cursor = 0
  const estados = { 0: 'inscriptos', 12: { id: 'evento-qa', titulo: 'Evento QA', estado: 'abierto', campos: ['nombre', 'apellido', 'telefono', 'email'], campos_custom: [{ id: 'empresa_estudio', label: 'Empresa / Estudio de arquitectura' }], ...config }, 13: filas, 24: { habilitado: config.cupo_maximo != null, cantidad: String(config.cupo_maximo ?? '') } }
  const { GestorFormularios } = cargar('components/GestorFormularios.tsx', {
    react: { useEffect() {}, useState(inicial) {
      const i = cursor++
      if (!Object.hasOwn(estados, i)) estados[i] = inicial
      return [estados[i], valor => { estados[i] = typeof valor === 'function' ? valor(estados[i]) : valor }]
    } },
    '@/app/actions/formularios': acciones, '@/app/actions/email': { estadoCorreosFormulario: async () => ({ pendientes: 0, configurado: false }) },
  })
  return { render: (props = { listado: 'inscripciones', onAbrirCharla() {} }) => { cursor = 0; return GestorFormularios(props) }, estados }
}
const inscritoQA = { id: 'inscrito-qa', creado_at: '2026-11-03T02:30:00Z', presente: false, en_espera: false, datos: { nombre: 'Ana', apellido: 'Pérez', telefono: '2615551234', email: 'ana@example.test', empresa_estudio: 'Estudio QA' } }

test('Los dos PDF abren la ventana al hacer clic, incrustan el logo azul y conservan las filas', async () => {
  const svg = fs.readFileSync(path.join(root, 'public/logo-andres-merino-impresion.svg'), 'utf8').trim().replace(/\r\n/g, '\n')
  assert.match(svg, /<path fill="#1f3855"/)
  assert.doesNotMatch(svg, /<rect|<image|<script|background/)
  const lista = [inscritoQA, { ...inscritoQA, datos: { nombre: 'Iris', apellido: 'Arce' } }, { ...inscritoQA, en_espera: true, datos: { nombre: 'No figura', apellido: 'Espera' } }]
  const qa = tablaInscriptosQA(lista, { titulo: 'Capacitación <QA>' })
  const botones = nodosInscriptos(qa.render()).filter(n => n.type === 'button')
  let html, carga, impresiones = 0, aperturas = 0
  const ventanaPrevia = global.window
  global.window = {
    location: { origin: 'https://portal.example.test' },
    open: () => { aperturas++; return {
      document: { open() {}, write: contenido => { html = contenido }, close() {}, readyState: 'loading' },
      focus() {}, print() { impresiones++ },
      addEventListener: (evento, fn, opciones) => { assert.equal(evento, 'load'); assert.deepEqual(opciones, { once: true }); carga = fn },
    } },
  }
  try {
    const primera = botones.find(n => textoInscriptos(n) === 'Lista de asistencia').props.onClick()
    assert.equal(aperturas, 1, 'La ventana abre antes de esperar la plantilla de impresión')
    await primera
    assert.match(html, /<header class="asistencia-encabezado">[\s\S]*Capacitación &lt;QA&gt;[\s\S]*<svg class="asistencia-logo"/)
    assert.ok(html.includes(svg.replace('<svg ', '<svg class="asistencia-logo" role="img" aria-label="Andrés Merino" ')))
    assert.doesNotMatch(html, /<img|https?:\/\/portal/)
    assert.match(html, /<td>Arce<\/td>[\s\S]*<td>Pérez<\/td>/)
    assert.match(html, /class="box"/)
    assert.doesNotMatch(html, /ana@example\.test|No figura/)
    assert.equal(impresiones, 0)
    carga()
    assert.equal(impresiones, 1)
    await botones.find(n => textoInscriptos(n) === 'PDF de inscriptos').props.onClick()
    assert.match(html, /<svg class="asistencia-logo"/)
    assert.match(html, /ana@example\.test|No figura/)
    assert.doesNotMatch(html, /class="box"/)
  } finally {
    if (ventanaPrevia === undefined) delete global.window
    else global.window = ventanaPrevia
  }
})

test('Agregar inscripto usa los campos del evento y actualiza la tabla sin recargar', async () => {
  let alta
  const qa = tablaInscriptosQA([], { campos: ['nombre', 'apellido'], campos_custom: [] }, {
    agregarInscriptoFormulario: async (id, datos) => { alta = { id, datos }; return { inscripto: { ...inscritoQA, datos } } },
  })
  const nodos = () => nodosInscriptos(qa.render())
  const boton = () => nodos().find(n => n.type === 'button' && textoInscriptos(n) === 'Agregar inscripto')
  assert.equal(boton().props['aria-expanded'], false)
  boton().props.onClick()
  const formulario = nodos().find(n => n.props.id === 'alta-inscripto')
  const campos = nodosInscriptos(formulario).filter(n => n.type === 'input')
  assert.deepEqual(campos.map(n => n.props.id), ['alta-nombre', 'alta-apellido'])
  assert.ok(campos.every(n => n.props.required))
  campos[0].props.onChange({ target: { value: 'Ada' } })
  campos[1].props.onChange({ target: { value: 'Vega' } })
  await nodos().find(n => n.props.id === 'alta-inscripto').props.onSubmit({ preventDefault() {} })
  assert.deepEqual(alta, { id: 'evento-qa', datos: { nombre: 'Ada', apellido: 'Vega' } })
  assert.equal(boton().props['aria-expanded'], false)
  assert.match(textoInscriptos(qa.render()), /Inscripto agregado/)
  assert.match(textoInscriptos(nodos().find(n => n.type === 'table')), /VegaAda/)
})

test('Alta manual conserva los datos ante errores; no aparece en eventos cerrados o archivados', async () => {
  const buscarAlta = qa => nodosInscriptos(qa.render()).find(n => n.type === 'button' && textoInscriptos(n) === 'Agregar inscripto')
  for (const config of [{ estado: 'cerrado' }, { archivado: true }]) assert.equal(buscarAlta(tablaInscriptosQA([], config)), undefined)
  const qa = tablaInscriptosQA([], { email_opcional: true, campos_custom: [{ id: 'turno', label: 'Turno', tipo: 'opciones', opciones: ['Mañana'] }] }, {
    agregarInscriptoFormulario: async () => ({ error: 'Cupos agotados.' }),
  })
  const buscar = id => nodosInscriptos(qa.render()).find(n => n.props?.id === id)
  buscarAlta(qa).props.onClick()
  assert.equal(buscar('alta-email').props.required, false)
  assert.equal(buscar('alta-turno').type, 'select')
  buscar('alta-nombre').props.onChange({ target: { value: 'Ada' } })
  await buscar('alta-inscripto').props.onSubmit({ preventDefault() {} })
  assert.equal(buscar('alta-nombre').props.value, 'Ada')
  assert.match(textoInscriptos(buscar('alta-inscripto')), /Cupos agotados/)
  assert.equal(qa.estados[13].length, 0)
})

async function panelAdminQA() {
  const estados = []
  let cursor = 0
  const { default: Admin } = cargar('app/admin/page.tsx', {
    react: { useEffect() {}, useState(inicial) {
      const i = cursor++
      if (!Object.hasOwn(estados, i)) estados[i] = inicial
      return [estados[i], valor => { estados[i] = typeof valor === 'function' ? valor(estados[i]) : valor }]
    } },
    '@/app/actions/sorteos': { verificarAdmin: async () => ({ ok: true }) },
    'next/navigation': { useRouter: () => ({ push() {} }) }, 'next/image': { default: () => null },
    'next/dynamic': { default: () => function Seccion() { return null } },
  })
  const render = () => { cursor = 0; return Admin() }
  await nodosInscriptos(render()).find(n => n.type === 'form').props.onSubmit({ preventDefault() {} })
  return render
}

test('Eventos da acceso directo a capacitaciones, sorteos y actas; la Charla UM vuelve a Anteriores', async () => {
  const render = await panelAdminQA()
  const nodos = () => nodosInscriptos(render())
  const boton = texto => nodos().find(n => n.type === 'button' && textoInscriptos(n) === texto)
  const nav = nodos().find(n => n.type === 'nav' && n.props['aria-label'] === 'Secciones de Eventos')
  const grupos = nodosInscriptos(nav).filter(n => n.props.role === 'group')
  assert.deepEqual(grupos.map(n => n.props['aria-label']), ['Capacitaciones', 'Sorteos'])
  const nombres = grupo => nodosInscriptos(grupo).filter(n => n.type === 'button' || n.props.href).map(textoInscriptos)
  assert.deepEqual(nombres(grupos[0]), ['Inscripciones', 'Anteriores'])
  assert.deepEqual(nombres(grupos[1]), ['Ventas', 'Interno', 'Redes', 'Actas', 'Desafío interno'])
  assert.equal(nodos().filter(n => n.props.href === '/admin/desafio').length, 1)
  assert.equal(nodosInscriptos(grupos[1]).find(n => n.props.href === '/admin/desafio').props.children, 'Desafío interno')
  assert.equal(boton('Inscripciones').props['aria-pressed'], true)
  assert.ok(nodos().some(n => n.props.listado === 'inscripciones'))
  boton('Anteriores').props.onClick()
  nodos().find(n => n.props.listado === 'anteriores').props.onAbrirCharla()
  assert.ok(nodos().some(n => n.props.modulo === 'charla'))
  assert.equal(boton('Anteriores').props['aria-pressed'], true)
  boton('← Volver a capacitaciones anteriores').props.onClick()
  assert.ok(nodos().some(n => n.props.listado === 'anteriores'))
  for (const [nombre, modulo] of [['Ventas', 'ventas'], ['Interno', 'interno'], ['Redes', 'redes']]) {
    boton(nombre).props.onClick()
    assert.ok(nodos().some(n => n.props.modulo === modulo))
  }
  boton('Actas').props.onClick()
  assert.ok(nodos().some(n => n.type.name === 'ActasSorteos'))
  assert.doesNotMatch(textoInscriptos(render()), /Mundial 2026|70 años|Promoción interna/)
})

test('Anteriores reúne los eventos finalizados, los archivados y la trivia; una inscripción cerrada con fecha futura sigue en la agenda de trabajo', () => {
  const donde = (f, fecha) => fechas.esCapacitacionAnterior(f, new Date(fecha))
  const evento = { fecha_evento: '2026-12-03', hora_evento: '18:00' }
  assert.equal(donde(evento, '2026-12-04T20:59:59Z'), false)
  assert.equal(donde(evento, '2026-12-04T21:00:00Z'), true)
  const qa = tablaInscriptosQA([])
  qa.estados[0] = 'lista'
  qa.estados[1] = [
    { id: '1', titulo: 'Taller futuro', estado: 'cerrado', fecha_evento: '2099-01-01' },
    { id: '2', titulo: 'Taller finalizado', estado: 'abierto', fecha_evento: '2000-01-01' },
    { id: '3', titulo: 'Taller archivado', archivado: true },
    { id: '4', titulo: 'Taller sin fecha', estado: 'cerrado' },
  ]
  qa.estados[9] = false
  assert.match(textoInscriptos(qa.render()), /Taller futuro/)
  assert.match(textoInscriptos(qa.render()), /Taller sin fecha/)
  assert.doesNotMatch(textoInscriptos(qa.render()), /Taller finalizado|Taller archivado|Charla UM/)
  let abierta = false
  const archivo = qa.render({ listado: 'anteriores', onAbrirCharla() { abierta = true } })
  const titulos = nodosInscriptos(archivo).filter(n => n.type === 'h3').map(textoInscriptos)
  assert.deepEqual(titulos, ['Taller finalizado', 'Taller archivado', 'Charla UM'])
  nodosInscriptos(archivo).find(n => n.type === 'button' && textoInscriptos(n) === 'Ver trivia').props.onClick()
  assert.equal(abierta, true)
})

test('Gráfico diario compacto queda plegado sin ocultar la tabla de inscriptos', () => {
  const pantalla = tablaInscriptosQA([inscritoQA, { ...inscritoQA, id: 'otro', creado_at: '2026-11-04T12:00:00Z' }]).render()
  const nodos = nodosInscriptos(pantalla)
  const grafico = nodos.find(n => n.type === 'details' && n.props.className === 'inscriptos-chart')
  assert.equal(grafico.props.open, undefined)
  assert.match(textoInscriptos(grafico), /Inscriptos por día/)
  const barras = nodosInscriptos(grafico).filter(n => n.type === 'div' && n.props.title)
  assert.equal(barras.length, 2)
  assert.ok(barras.every(n => parseFloat(n.props.style.height) <= 36))
  assert.ok(nodos.some(n => n.type === 'table'))
  assert.equal(nodosInscriptos(tablaInscriptosQA([inscritoQA]).render()).some(n => n.props?.className === 'inscriptos-chart'), false)
})

test('Límite de participantes es opcional, se guarda sin sobrescribir el evento y se puede quitar', async () => {
  const solicitudes = []
  const qa = tablaInscriptosQA([inscritoQA], {}, { actualizarCupoFormulario: async (id, limite) => {
    solicitudes.push([id, limite])
    return { success: true, formulario: { ...qa.estados[12], cupo_maximo: limite, lista_espera: false } }
  } })
  const buscar = criterio => nodosInscriptos(qa.render()).find(criterio)
  const checkbox = () => buscar(n => n.type === 'input' && n.props.type === 'checkbox')
  const cantidad = () => buscar(n => n.props?.id === 'limite-participantes')
  const guardar = () => buscar(n => n.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(buscar(n => n.type === 'details' && n.props.className === 'cupo-panel').props.open, undefined)
  assert.equal(checkbox().props.checked, false)
  assert.equal(cantidad(), undefined)
  checkbox().props.onChange({ target: { checked: true } })
  assert.equal(solicitudes.length, 0, 'Activar la opción no modifica DB antes de guardar')
  assert.equal(cantidad().props.required, true)
  assert.equal(cantidad().props.inputMode, 'numeric')
  cantidad().props.onChange({ target: { value: '30' } })
  await guardar()
  assert.deepEqual(solicitudes, [['evento-qa', 30]])
  assert.equal(qa.estados[12].cupo_maximo, 30)
  assert.match(textoInscriptos(qa.render()), /Límite actualizado/)
  checkbox().props.onChange({ target: { checked: false } })
  await guardar()
  assert.equal(qa.estados[12].cupo_maximo, null)
  assert.equal(cantidad(), undefined)
  assert.deepEqual(qa.estados[13], [inscritoQA])
})

test('El límite conserva la edición ante un error y avisa si la cantidad ya está alcanzada', async () => {
  const qa = tablaInscriptosQA([inscritoQA], { cupo_maximo: 30 }, { actualizarCupoFormulario: async () => ({ error: 'Sin conexión' }) })
  const buscar = criterio => nodosInscriptos(qa.render()).find(criterio)
  buscar(n => n.props?.id === 'limite-participantes').props.onChange({ target: { value: '1' } })
  assert.match(textoInscriptos(qa.render()), /El límite ya está alcanzado/)
  await buscar(n => n.type === 'form').props.onSubmit({ preventDefault() {} })
  assert.equal(qa.estados[12].cupo_maximo, 30)
  assert.equal(buscar(n => n.props?.id === 'limite-participantes').props.value, '1')
  assert.match(textoInscriptos(qa.render()), /Sin conexión/)
  assert.doesNotMatch(textoInscriptos(qa.render()), /Límite actualizado/)
  const archivado = tablaInscriptosQA([], { archivado: true }).render()
  assert.equal(nodosInscriptos(archivado).find(n => n.type === 'fieldset').props.disabled, true)
})

test('Actualizar inscriptos recupera el límite guardado en el servidor, no el formulario viejo', async () => {
  const fresco = { id: 'evento-qa', titulo: 'Evento actualizado', campos: ['nombre'], cupo_maximo: 42 }
  const qa = tablaInscriptosQA([], { cupo_maximo: 30 }, { obtenerRespuestasFormulario: async () => ({ data: [inscritoQA], formulario: fresco }) })
  const actualizar = nodosInscriptos(qa.render()).find(n => n.type === 'button' && textoInscriptos(n).includes('Actualizar'))
  await actualizar.props.onClick()
  assert.equal(qa.estados[12].cupo_maximo, 42)
  assert.equal(qa.estados[24].cantidad, '42')
  assert.equal(qa.estados[13].length, 1)
})

test('Backend valida cupos, autorización y archivo sin cambiar la lista de espera', async () => {
  const cambios = [], filtros = [], rutas = []
  let respuesta = { data: { id: 'evento', slug: 'evento', cupo_maximo: 30 }, error: null }
  const query = { update: datos => { cambios.push(datos); return query }, eq: (c, v) => { filtros.push([c, v]); return query }, select: () => query, maybeSingle: async () => respuesta }
  const mocks = { ...baseMocks, 'next/server': { after() {} }, '@/lib/formulario-config': {},
    'next/cache': { unstable_noStore() {}, revalidatePath: p => rutas.push(p) },
    '@/lib/supabase': { supabase: { from: tabla => { assert.equal(tabla, 'formularios_config'); return query } } },
  }
  const actions = cargar('app/actions/formularios.ts', mocks)
  for (const limite of [undefined, '30', true, 0, -1, 1.5, NaN, Infinity, 2147483648]) assert.ok((await actions.actualizarCupoFormulario('evento', limite)).error)
  assert.equal(cambios.length, 0)
  assert.equal((await actions.actualizarCupoFormulario('evento', 30)).success, true)
  assert.deepEqual(cambios[0], { cupo_maximo: 30 })
  assert.deepEqual(filtros, [['id', 'evento'], ['archivado', false]])
  assert.deepEqual(rutas, ['/', '/form/evento'])
  await actions.actualizarCupoFormulario('evento', null)
  assert.deepEqual(cambios[1], { cupo_maximo: null })
  respuesta = { data: null, error: null }
  assert.ok((await actions.actualizarCupoFormulario('evento', 5)).error)
  respuesta = { data: null, error: { message: 'offline' } }
  assert.ok((await actions.actualizarCupoFormulario('evento', 5)).error)
  const sinSesion = cargar('app/actions/formularios.ts', { ...mocks, '@/lib/admin-session': { exigirAdmin: async () => { throw new Error('No autorizado') } } })
  const total = cambios.length
  await assert.rejects(sinSesion.actualizarCupoFormulario('evento', 5), /No autorizado/)
  assert.equal(cambios.length, total)
})

test('Consulta de inscriptos devuelve la configuración fresca y falla sin borrar datos si no se pudo leer', async () => {
  const formulario = { id: 'evento', cupo_maximo: 42 }
  let config = { data: formulario, error: null }
  const query = { select: () => query, eq: () => query, maybeSingle: async () => config }
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, 'next/server': { after() {} }, '@/lib/formulario-config': {},
    '@/lib/supabase': { supabase: { from: () => query } }, '@/lib/paginacion': { leerPaginas: async () => [inscritoQA] },
  })
  const res = await actions.obtenerRespuestasFormulario('evento')
  assert.equal(res.formulario.cupo_maximo, 42)
  assert.deepEqual(res.data, [inscritoQA])
  config = { data: null, error: { message: 'offline' } }
  await assert.rejects(actions.obtenerRespuestasFormulario('evento'))
})

test('Tabla interna ordena apellido/nombre, rotula columnas y muestra fecha en Mendoza', () => {
  const pantalla = tablaInscriptosQA([inscritoQA]).render()
  const tabla = nodosInscriptos(pantalla).find(n => n.type === 'table')
  const nodos = nodosInscriptos(tabla)
  const encabezados = nodos.filter(n => n.type === 'th')
  assert.deepEqual(encabezados.map(textoInscriptos), ['Inscripto', 'Check-in', 'Apellido', 'Nombre', 'Teléfono', 'Email', 'Empresa / Estudio de arquitectura', 'Fecha de inscripción', 'Acciones'])
  assert.ok(encabezados.every(n => n.props.scope === 'col'))
  const fecha = nodos.find(n => n.type === 'time')
  assert.equal(fecha.props.dateTime, '2026-11-03T02:30:00.000Z')
  assert.match(textoInscriptos(fecha), /02\/11\/2026.*23:30/)
  assert.equal(nodos.filter(n => n.type === 'td').length, encabezados.length)
  assert.ok(nodos.filter(n => n.type === 'td').every(n => !n.props.style?.display))
})

test('Check-in accesible distingue presencia, espera y eventos archivados', () => {
  for (const [fila, etiqueta, pulsado] of [[inscritoQA, 'Marcar presente a Ana Pérez', false], [{ ...inscritoQA, presente: true }, 'Quitar presencia de Ana Pérez', true], [{ ...inscritoQA, en_espera: true }, 'Confirmar cupo de Ana Pérez', undefined]]) {
    const nodos = nodosInscriptos(tablaInscriptosQA([fila], { archivado: true }).render())
    const boton = nodos.find(n => n.type === 'button' && n.props['aria-label'] === etiqueta)
    assert.equal(boton.props['aria-pressed'], pulsado)
    assert.equal(boton.props.disabled, true)
    for (const accion of ['Editar', 'Eliminar']) assert.equal(nodos.find(n => n.type === 'button' && n.props['aria-label'] === `${accion} inscripción de Ana Pérez`).props.disabled, true)
  }
})

test('Editar conserva la fecha original y no la envía como dato editable', async () => {
  let guardado
  const qa = tablaInscriptosQA([inscritoQA], {}, { actualizarRespuestaFormulario: async (id, datos) => { guardado = { id, datos }; return { success: true } } })
  const buscar = etiqueta => nodosInscriptos(qa.render()).find(n => n.props?.['aria-label'] === etiqueta)
  buscar('Editar inscripción de Ana Pérez').props.onClick()
  buscar('Nombre de Ana Pérez').props.onChange({ target: { value: 'Anabel' } })
  assert.equal(nodosInscriptos(qa.render()).filter(n => n.type === 'input' && String(n.props['aria-label']).includes('Fecha')).length, 0)
  await buscar('Guardar inscripción').props.onClick()
  assert.equal(guardado.id, inscritoQA.id)
  assert.equal(guardado.datos.nombre, 'Anabel')
  assert.equal(guardado.datos.creado_at, undefined)
  assert.equal(qa.estados[13][0].creado_at, inscritoQA.creado_at)
  assert.equal(qa.estados[17], '')
  const sinFecha = nodosInscriptos(tablaInscriptosQA([{ ...inscritoQA, creado_at: null }]).render()).find(n => n.type === 'td' && n.props.className === 'inscriptos-fecha')
  assert.equal(textoInscriptos(sinFecha), '—')
})

test('Correo diferencia espera y conserva fallos para reintentar', async () => {
  const anterior = process.env.RESEND_API_KEY
  const remitenteAnterior = process.env.EMAIL_FROM
  process.env.RESEND_API_KEY = 'valor-sintetico-sin-acceso'
  process.env.EMAIL_FROM = 'Portal QA <portal@example.test>'
  try {
    for (const falla of [false, true]) {
      let intentos = 0, contenido, estado = 'pendiente'
      const query = { select: () => query, eq: () => query, single: async () => ({ data: { estado: 'pendiente', intentos: 0 } }), update: valores => { estado = valores.estado ?? estado; return query }, then: resolve => resolve({ error: null }) }
      class ResendMock { emails = { send: async p => { intentos++; contenido = p; return { error: falla ? { message: 'offline' } : null } } } }
      const correo = cargar('lib/email-confirmacion.ts', { resend: { Resend: ResendMock }, './supabase': { supabase: { from: () => query } } })
      const resultado = await correo.enviarConfirmacionInscripcion({ titulo: 'QA' }, 'qa@example.test', true, 'id-qa')
      assert.match(contenido.subject, /lista de espera/)
      assert.match(contenido.text, /no confirma un cupo/)
      if (falla) { assert.ok(resultado.error); assert.equal(intentos, 3); assert.equal(estado, 'pendiente') }
      else { assert.equal(resultado.success, true); assert.equal(estado, 'enviado') }
    }
  } finally {
    if (anterior === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = anterior
    if (remitenteAnterior === undefined) delete process.env.EMAIL_FROM; else process.env.EMAIL_FROM = remitenteAnterior
  }
})

test('Evento lleno por enlace no muestra cupo interno, mantiene noindex y conserva el título', async () => {
  const f = { id: 'qa', titulo: 'Invitación QA', campos: ['nombre'], estado: 'abierto', mostrar_en_cartelera: false, cupo_maximo: 205, inscripciones: [{ count: 205 }] }
  const actions = cargar('app/actions/formularios.ts', { ...baseMocks, '@/lib/formulario-config': { leerConfiguracionPublica: async () => f }, 'next/server': { after() {} } })
  const resultado = await actions.obtenerFormularioPorSlug('qa')
  assert.equal(resultado.estado, 'Cupos completados')
  assert.equal(resultado.titulo, 'Invitación QA')
  assert.equal(resultado.privado, true)
  assert.ok(!JSON.stringify(resultado).includes('205'))
  const page = cargar('app/form/[slug]/page.tsx', { '@/app/actions/formularios': actions, './FormPublico': { default: () => null } })
  assert.deepEqual((await page.generateMetadata({ params: Promise.resolve({ slug: 'qa' }) })).robots, { index: false, follow: false })
})

test('Búsqueda y check-in quedan por delante de la tabla y funcionan con apellidos acentuados', async () => {
  let actualizacion
  const qa = tablaInscriptosQA([inscritoQA, { ...inscritoQA, id: 'otro', datos: { nombre: 'Iris', apellido: 'Arce' } }], {}, {
    marcarPresente: async (...args) => { actualizacion = args; return { success: true } },
  })
  const nodosIniciales = nodosInscriptos(qa.render())
  const buscador = nodosIniciales.find(n => n.props?.['aria-label'] === 'Buscar inscriptos')
  assert.ok(nodosIniciales.indexOf(buscador) < nodosIniciales.findIndex(n => n.type === 'table'))
  buscador.props.onChange({ target: { value: 'PEREZ ANA' } })
  const nodos = nodosInscriptos(qa.render())
  const marcar = nodos.find(n => n.props?.['aria-label'] === 'Marcar presente a Ana Pérez')
  assert.ok(marcar)
  assert.equal(nodos.filter(n => n.type === 'tr').length, 2)
  await marcar.props.onClick()
  assert.deepEqual(actualizacion, ['inscrito-qa', true])
  assert.equal(qa.estados[13].length, 2)
  assert.equal(qa.estados[13][0].presente, true)
})

test('El PDF de asistencia no pagina ni modifica las 205 filas completas', () => {
  const { documentoInscriptos } = cargar('lib/impresion-inscriptos.ts')
  const filas = Array.from({ length: 205 }, (_, i) => ({ id: String(i), datos: { nombre: 'QA ' + i, apellido: 'Prueba' } }))
  const html = documentoInscriptos({ titulo: 'QA' }, filas, 'asistencia')
  assert.equal((html.match(/class="box"/g) || []).length, 205)
  assert.equal(filas[0].datos.nombre, 'QA 0')
})

test('Desafío interno valida ocho respuestas, identidad y los cinco límites de la rúbrica', () => {
  const { CRITERIOS, leerEvaluacion, leerPropuesta } = cargar('lib/desafio-tecnico.ts')
  const datos = new FormData()
  datos.set('envio', 'b69f842d-ba53-4f00-98c0-372cf4931501')
  datos.set('nombre', ' Vendedora de prueba ')
  datos.set('sucursal', 'Sucursal A')
  for (let i = 0; i < 8; i++) datos.set('respuesta-' + i, 'Respuesta ' + i)
  assert.equal(leerPropuesta(datos).valor.nombre, 'Vendedora de prueba')
  datos.set('nombre', 'María')
  assert.match(leerPropuesta(datos).error, /nombre y apellido/)
  datos.set('nombre', 'María del Carmen')
  datos.set('respuesta-3', ' ')
  assert.ok(leerPropuesta(datos).error)
  assert.deepEqual(CRITERIOS.map(c => c.maximo), [30, 25, 20, 15, 10])
  const notas = new FormData()
  CRITERIOS.forEach((c, i) => notas.set('puntos-' + i, String(c.maximo)))
  assert.equal(leerEvaluacion(notas).valor.puntos.reduce((s, n) => s + n, 0), 100)
  for (const invalida of ['26', '-1', '1.5', '', 'abc']) {
    notas.set('puntos-1', invalida)
    assert.ok(leerEvaluacion(notas).error)
  }
  CRITERIOS.forEach((_, i) => notas.set('puntos-' + i, '0'))
  assert.equal(leerEvaluacion(notas).valor.puntos.reduce((s, n) => s + n, 0), 0)
})

test('Desafío interno comprueba el permiso correspondiente antes de consultar propuestas o notas', async () => {
  const roles = []
  const acciones = cargar('app/actions/desafio.ts', {
    'next/cache': {}, 'next/navigation': {}, 'next/headers': {},
    '@/lib/supabase': { supabase: { from() { throw new Error('No debería consultar datos') } } },
    '@/lib/desafio-interno': {
      configuracionConAcceso: async rol => { roles.push(rol); return null },
      tieneAccesoDesafio: async rol => { roles.push(rol); return false },
    },
  })
  assert.ok((await acciones.comprobarParticipacion('Vendedora de prueba')).error)
  assert.ok((await acciones.enviarPropuesta(new FormData())).error)
  assert.ok((await acciones.guardarEvaluacion(1, 0, new FormData())).error)
  assert.deepEqual(roles, ['vendedores', 'vendedores', 'jurado'])
})

test('El plazo incluye el último minuto del día en Mendoza y cierra exactamente a medianoche', () => {
  const { plazoTerminado, ultimoMinutoParaParticipar } = cargar('lib/desafio-tecnico.ts')
  const cierre = '2026-12-12T03:00:00Z'
  const medianoche = Date.parse(cierre)
  assert.equal(ultimoMinutoParaParticipar(cierre), '11 de diciembre a las 23:59')
  assert.equal(plazoTerminado(cierre, medianoche - 1), false)
  assert.equal(plazoTerminado(cierre, medianoche), true)
  assert.equal(plazoTerminado(null, medianoche + 1), false)
})

test('Un reintento recupera su comprobante; otro envío con el mismo nombre o fuera de plazo queda rechazado', async () => {
  let codigo = '23505'
  let recibo = null
  const envio = 'b69f842d-ba53-4f00-98c0-372cf4931501'
  const query = {
    insert: () => query, select: () => query,
    eq(campo, valor) {
      assert.equal(valor, { desafio: 'tecnico-01', envio }[campo])
      return query
    },
    single: async () => ({ error: { code: codigo } }),
    maybeSingle: async () => ({ data: recibo }),
  }
  const { enviarPropuesta } = cargar('app/actions/desafio.ts', {
    'next/cache': {}, 'next/navigation': {}, 'next/headers': {},
    '@/lib/desafio-interno': { tieneAccesoDesafio: async rol => rol === 'vendedores' },
    '@/lib/supabase': { supabase: { from: () => query } },
  })
  const datos = new FormData()
  datos.set('nombre', 'Vendedora de Prueba')
  datos.set('sucursal', 'Sucursal A')
  datos.set('envio', envio)
  for (let i = 0; i < 8; i++) datos.set('respuesta-' + i, 'Respuesta ' + i)
  assert.match((await enviarPropuesta(datos)).error, /Ya recibimos una propuesta/)
  recibo = { id: 7 }
  assert.deepEqual(await enviarPropuesta(datos), { numero: 7 })
  codigo = 'P0D01'
  assert.deepEqual(await enviarPropuesta(datos), { numero: 7 })
  recibo = null
  assert.match((await enviarPropuesta(datos)).error, /Terminó el plazo/)
})

test('Desafío interno distingue las invitaciones y limita las cookies a su ruta', async () => {
  const vendedor = '9cc4cd2f-ce5b-4979-91b7-46fa938f6c79'
  const jurado = 'ce243a57-1b5c-47f0-8504-41c453caca50'
  const config = { clave_vendedores: vendedor, clave_jurado: jurado }
  const query = { select: () => query, eq: () => query, single: async () => ({ data: config }) }
  const cookies = new Map()
  const cabeceras = { cookies: async () => ({ get: clave => cookies.get(clave), set: (k, value, opts) => cookies.set(k, { value, opts }) }) }
  const privado = cargar('lib/desafio-interno.ts', {
    react: { cache: fn => fn }, 'next/headers': cabeceras, './admin-session': { haySesionAdmin: async () => false },
    './supabase': { supabase: { from: () => query } },
  })
  const acciones = cargar('app/actions/desafio.ts', {
    'next/cache': {}, 'next/navigation': {}, 'next/headers': cabeceras, '@/lib/supabase': {}, '@/lib/desafio-interno': privado,
  })
  assert.equal(await privado.tieneAccesoDesafio('jurado'), false)
  assert.ok((await acciones.ingresarDesafio('jurado', vendedor)).error)
  assert.ok((await acciones.ingresarDesafio('vendedores', vendedor)).ok)
  assert.equal(cookies.get('amp_desafio_vendedores').opts.httpOnly, true)
  assert.equal(cookies.get('amp_desafio_vendedores').opts.path, '/equipo/desafio')
  assert.equal(await privado.tieneAccesoDesafio('vendedores'), true)
  assert.equal(await privado.tieneAccesoDesafio('jurado'), false)
  assert.ok((await acciones.ingresarDesafio('jurado', jurado)).ok)
  assert.equal(await privado.tieneAccesoDesafio('jurado'), true)
  config.clave_jurado = '8ed12964-6aa4-4371-b1c5-7fbd36671fb3'
  assert.equal(await privado.tieneAccesoDesafio('jurado'), false)
})

test('El ranking del desafío ordena de mayor a menor, comparte puesto en empates y separa lo pendiente', () => {
  const { rankingPropuestas } = cargar('lib/desafio-tecnico.ts')
  const { ranking, pendientes } = rankingPropuestas([
    { id: 1, total: 70 }, { id: 2, total: null }, { id: 3, total: 99 }, { id: 4, total: 85 }, { id: 5, total: 85 }, { id: 6, total: 100 }, { id: 7, total: null },
  ])
  assert.deepEqual(ranking.map(p => [p.puesto, p.id, p.total]), [[1, 6, 100], [2, 3, 99], [3, 4, 85], [3, 5, 85], [5, 1, 70]])
  assert.deepEqual(pendientes.map(p => p.id), [2, 7])
})

test('El enlace directo del jurado guarda el acceso sólo con la clave correcta y vuelve a la evaluación', async () => {
  const jurado = 'ce243a57-1b5c-47f0-8504-41c453caca50'
  const config = { clave_vendedores: '9cc4cd2f-ce5b-4979-91b7-46fa938f6c79', clave_jurado: jurado }
  const query = { select: () => query, eq: () => query, single: async () => ({ data: config }) }
  const cookies = new Map()
  const cabeceras = { cookies: async () => ({ get: clave => cookies.get(clave), set: (k, value, opts) => cookies.set(k, { value, opts }) }) }
  const privado = cargar('lib/desafio-interno.ts', {
    react: { cache: fn => fn }, 'next/headers': cabeceras, './admin-session': { haySesionAdmin: async () => false },
    './supabase': { supabase: { from: () => query } },
  })
  const destinos = []
  const ruta = cargar('app/equipo/desafio/jurado/entrar/[clave]/route.ts', {
    'next/headers': cabeceras, 'next/navigation': { redirect: url => { destinos.push(url) } }, '@/lib/desafio-interno': privado,
  })
  await ruta.GET(new Request('https://portal.test/x'), { params: Promise.resolve({ clave: config.clave_vendedores }) })
  assert.equal(cookies.size, 0)
  assert.equal(await privado.tieneAccesoDesafio('jurado'), false)
  await ruta.GET(new Request('https://portal.test/x'), { params: Promise.resolve({ clave: jurado.toUpperCase() }) })
  assert.equal(cookies.get('amp_desafio_jurado').value, jurado)
  assert.equal(cookies.get('amp_desafio_jurado').opts.path, '/equipo/desafio')
  assert.equal(cookies.get('amp_desafio_jurado').opts.httpOnly, true)
  assert.equal(await privado.tieneAccesoDesafio('jurado'), true)
  assert.equal(await privado.tieneAccesoDesafio('vendedores'), false)
  assert.deepEqual(destinos, ['/equipo/desafio/jurado', '/equipo/desafio/jurado'])
})

test('El vendedor comprueba su nombre antes de las preguntas y conserva las respuestas al avanzar y volver', async () => {
  const estados = []
  let cursor = 0
  let verificacion
  let registrado = true
  let consultasDeNombre = 0
  const { Propuesta } = cargar('app/equipo/desafio/Propuesta.tsx', {
    react: { useRef: () => ({ current: null }), useEffect() {}, useTransition: () => [false, fn => { verificacion = fn() }],
      useState(inicial) {
        const i = cursor++
        if (!Object.hasOwn(estados, i)) estados[i] = inicial
        return [estados[i], valor => { estados[i] = valor }]
      } },
    '@/app/actions/desafio': { comprobarParticipacion: async nombre => {
      assert.equal(nombre, 'Ana Pérez')
      consultasDeNombre++
      return registrado ? { error: 'Nombre registrado' } : { ok: true }
    } },
  })
  const preguntas = Array.from({ length: 8 }, (_, i) => 'Pregunta ' + (i + 1))
  const render = () => { cursor = 0; return Propuesta({ preguntas, envio: 'prueba' }) }
  const avanzar = async (anticipar = false) => {
    const formulario = render()
    if (anticipar) {
      const nombre = nodosInscriptos(formulario).find(n => n.props.name === 'nombre')
      nombre.props.onBlur({ currentTarget: { value: 'Ana Pérez' } })
    }
    formulario.props.onSubmit({ preventDefault() {}, currentTarget: {
      querySelectorAll: () => [], elements: { namedItem: () => ({ value: 'Ana Pérez' }) },
    } })
    await verificacion
  }
  const requeridos = () => nodosInscriptos(render()).filter(n => n.props.required).map(n => n.props.name)
  assert.deepEqual(requeridos(), ['nombre', 'sucursal'])
  await avanzar(true)
  assert.equal(consultasDeNombre, 1, 'Completar la sucursal y tocar Continuar comparten la consulta de nombre')
  assert.deepEqual(requeridos(), ['nombre', 'sucursal'])
  assert.equal(textoInscriptos(nodosInscriptos(render()).find(n => n.props.role === 'alert')), 'Nombre registrado')
  registrado = false
  await avanzar()
  assert.deepEqual(requeridos(), ['respuesta-0', 'respuesta-1', 'respuesta-2'])
  nodosInscriptos(render()).find(n => n.type === 'button' && textoInscriptos(n) === 'Atrás').props.onClick()
  assert.deepEqual(requeridos(), ['nombre', 'sucursal'])
  await avanzar()
  await avanzar()
  assert.deepEqual(requeridos(), ['respuesta-3', 'respuesta-4'])
  await avanzar()
  assert.deepEqual(requeridos(), ['respuesta-5', 'respuesta-6', 'respuesta-7'])
  const campos = nodosInscriptos(render())
  assert.equal(campos.filter(n => n.type === 'textarea').length, 8)
  assert.ok(campos.filter(n => ['input', 'textarea', 'fieldset'].includes(n.type)).every(n => !n.props.disabled))
  assert.ok(campos.some(n => n.type === 'button' && textoInscriptos(n) === 'Enviar propuesta'))
})

test('Las miniaturas del desafío respetan el acceso privado y las fotos anteriores siguen disponibles', async () => {
  let acceso = false
  const foto = { archivo: 'foto.webp', miniatura: 'mini-foto.webp' }
  const archivos = new Map([['foto.webp', 'completa'], ['mini-foto.webp', 'pequeña']])
  const descargas = []
  const { GET } = cargar('app/equipo/desafio/fotos/[numero]/route.ts', {
    '@/lib/desafio-interno': {
      BUCKET_DESAFIO: 'prueba',
      configuracionConAcceso: async (...roles) => {
        assert.deepEqual(roles, ['vendedores', 'jurado'])
        return acceso ? { ficha: { fotos: Array(5).fill(foto) } } : null
      },
    },
    '@/lib/supabase': { supabase: { storage: { from: () => ({ download: async ruta => {
      const archivo = ruta.split('/').pop()
      descargas.push(archivo)
      return archivos.has(archivo) ? { data: new Blob([archivos.get(archivo)]) } : { error: 'Ausente' }
    } }) } } },
  })
  const leer = (vista = '', numero = '1') => GET(new Request('https://portal.test/equipo/desafio/fotos/' + numero + vista), { params: Promise.resolve({ numero }) })
  assert.equal((await leer('?vista=miniatura')).status, 403)
  assert.deepEqual(descargas, [])
  acceso = true
  const mini = await leer('?vista=miniatura')
  assert.match(mini.headers.get('Cache-Control'), /private, no-store/)
  assert.equal(await mini.text(), 'pequeña')
  assert.equal(await (await leer()).text(), 'completa')
  assert.equal(await (await leer('?vista=miniatura', '5')).text(), 'pequeña')
  for (const invalido of ['6', '0', '01', '1.5', 'texto']) assert.equal((await leer('', invalido)).status, 404)
  archivos.delete(foto.miniatura)
  assert.equal(await (await leer('?vista=miniatura')).text(), 'completa')
  delete foto.miniatura
  assert.equal(await (await leer('?vista=miniatura')).text(), 'completa')
  assert.deepEqual(descargas, ['mini-foto.webp', 'foto.webp', 'mini-foto.webp', 'mini-foto.webp', 'foto.webp', 'foto.webp'])
})
