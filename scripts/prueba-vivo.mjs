// Prueba en vivo de un despliegue de la web (y, a través de ella, de su API).
// Solo acciones que NO crean datos ni envían correos: navegar, escribir en los
// formularios, logins fallidos y envíos que la validación corta antes de la API.
// No necesita contraseñas.
//
// Uso:  npm run qa:vivo -- <url-de-la-web> [carpeta-de-capturas] [--sin-envios]
//   npm run qa:vivo -- https://proyecto-eyesschool.vercel.app evidencias/despliegue-2026-12-09
//   npm run qa:vivo -- http://localhost:3100            (esta rama: next build && next start -p 3100)
// --sin-envios: para un despliegue con código anterior a la validación de
// formularios (PR #63), donde un envío podría llegar a la API y crear datos.
// Requiere Chromium de Playwright: npx playwright install chromium
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.cwd() + '/package.json')('playwright')

const BASE = process.argv[2] ?? 'http://localhost:3100'
const DIR = process.argv[3] ?? '.'
// --sin-envios: contra un despliegue con código viejo (sin la validación nueva)
// un envío podría llegar a la API y crear datos reales. Se omiten.
const SIN_ENVIOS = process.argv.includes('--sin-envios')
const resultados = []
const ok = (nombre, pasa, detalle = '') => resultados.push({ nombre, pasa, detalle })

const browser = await chromium.launch()
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } })
const page = await ctx.newPage()
const erroresConsola = []
page.on('pageerror', (e) => erroresConsola.push(String(e).slice(0, 200)))

async function paso(nombre, fn) {
  try {
    await fn()
  } catch (e) {
    ok(nombre, false, String(e).split('\n')[0].slice(0, 200))
    await page.screenshot({ path: `${DIR}/fallo-${nombre.replace(/[^a-z0-9]+/gi, '-')}.png` }).catch(() => {})
  }
}

// 1. Páginas públicas
await paso('páginas públicas', async () => {
  for (const p of ['/', '/home/nosotros', '/home/beneficios', '/home/support', '/forgot-password', '/reset-password']) {
    const r = await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    ok(`GET ${p}`, r?.status() === 200, `HTTP ${r?.status()}`)
  }
})

// 2. Rutas protegidas sin sesión → login
await paso('rutas protegidas', async () => {
  for (const p of ['/admin', '/general', '/usuarios', '/notas', '/perfil']) {
    const r = await page.goto(BASE + p, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    // La portada abre el modal y luego quita «?login=1» de la URL: se comprueba
    // que se salió de la ruta protegida y que el formulario de login está visible.
    await page.locator('[data-view="login"] input[type="email"]').waitFor({ state: 'visible', timeout: 30_000 })
    const dentro = new URL(page.url()).pathname
    ok(`${p} sin sesión → login`, dentro === '/', `terminó en ${dentro} (respuesta ${r?.request().redirectedFrom() ? '307' : r?.status()})`)
  }
})

// 3. Login
const vista = () => page.locator('[data-view="login"]')
const esperarFinLogin = () =>
  page.waitForFunction(
    () => !/ENTRANDO/.test(document.querySelector('[data-view="login"] button')?.textContent ?? ''),
    null, { timeout: 75_000, polling: 250 },
  )
const mensajeLogin = async () =>
  (await vista().locator('p').allTextContents()).map((t) => t.trim()).filter((t) => t && !/Ingresa a tu cuenta|No tienes cuenta/.test(t)).join(' | ')

await paso('login', async () => {
  await page.goto(`${BASE}/?login=1`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
  const correo = vista().locator('input[type="email"]')
  const clave = vista().locator('input[type="password"]')
  await correo.waitFor({ state: 'visible', timeout: 60_000 })

  await correo.pressSequentially('luz colegio<>@@x.co', { delay: 10 })
  ok('login: el correo filtra espacios, < > y la 2.ª @', (await correo.inputValue()) === 'luzcolegio@x.co', await correo.inputValue())
  ok('login: maxLength del correo = 100', (await correo.getAttribute('maxlength')) === '100')

  await correo.fill('luz@colegio')
  await clave.fill('Colegio#2026')
  await vista().locator('button').first().click()
  await page.waitForTimeout(300)
  const m1 = await mensajeLogin()
  ok('login: correo sin dominio se rechaza en el navegador', /correo válido/i.test(m1), m1)

  await correo.fill('nadie.prueba.vivo@example.com')
  const t0 = Date.now()
  await vista().locator('button').first().click()
  await esperarFinLogin()
  const m2 = await mensajeLogin()
  ok('login: cuenta inexistente → «Credenciales inválidas» de la API', /Credenciales inválidas/i.test(m2), `${m2} (${((Date.now() - t0) / 1000).toFixed(1)} s)`)
  await page.screenshot({ path: `${DIR}/login.png` })
})

// 4. Registro: filtros al escribir, cursos desde la API y validación del servidor
await paso('registro', async () => {
  await page.goto(`${BASE}/?login=1`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
  await vista().locator('input[type="email"]').waitFor({ state: 'visible', timeout: 60_000 })
  await page.locator('[data-go-signup]').first().click()
  const dlg = page.getByRole('dialog', { name: 'Crear cuenta' })
  await dlg.waitFor({ state: 'visible', timeout: 15_000 })

  const escribir = async (etiqueta, texto) => {
    const el = dlg.getByLabel(etiqueta, { exact: true })
    await el.fill('')
    await el.pressSequentially(texto, { delay: 10 })
    return el.inputValue()
  }
  const casos = [
    ['Nombre', 'Ana3$María', 'AnaMaría'],
    ['Apellido', 'Pérez<b>', 'Pérezb'],
    ['Número de documento', '1.234.567', '1234567'],
    ['Teléfono', '+57 300-123 4567', '+573001234567'],
    ['Dirección', 'Calle 10 # 5-23 !', 'Calle 10 # 5-23 '],
    ['Correo', 'ana @colegio.edu', 'ana@colegio.edu'],
    ['Contraseña', 'Clave 2026# ñ', 'Clave2026#'],
  ]
  for (const [etiqueta, entrada, esperado] of casos) {
    const v = await escribir(etiqueta, entrada)
    ok(`registro: ${etiqueta} «${entrada}» → «${esperado}»`, v === esperado, `quedó «${v}»`)
  }

  await dlg.getByLabel('Tipo de documento').selectOption('PAS')
  const pas = await escribir('Número de documento', 'ab-12345')
  ok('registro: pasaporte (PAS) admite letras en mayúscula', pas === 'AB12345', pas)
  await dlg.getByLabel('Tipo de documento').selectOption('CC')
  ok('registro: al volver a CC se quitan las letras', (await dlg.getByLabel('Número de documento').inputValue()) === '12345')
  await escribir('Número de documento', '1001234')

  // Rol estudiante: las jornadas salen de GET /cursos de la API real.
  await dlg.getByLabel('Rol').selectOption('2')
  const jornada = dlg.locator('select').filter({ hasText: 'Jornada' })
  await page.waitForFunction(
    () => [...document.querySelectorAll('[role="dialog"] select option')].some((o) => /Mañana|Tarde|Noche|Única/.test(o.textContent ?? '')),
    null, { timeout: 30_000 },
  )
  const jornadas = (await jornada.locator('option').allTextContents()).filter((t) => t !== 'Jornada')
  ok('registro: las jornadas se cargan desde la API (/cursos)', jornadas.length > 0, jornadas.join(', '))

  // Envío que la Server Action rechaza ANTES de llamar a la API (no crea nada):
  // dirección demasiado corta.
  if (SIN_ENVIOS) { ok('registro: envío (omitido con --sin-envios)', true, 'omitido'); return }
  await escribir('Dirección', 'Cl 1')
  const form = dlg.locator('form')
  await form.evaluate((f) => { f.noValidate = true; f.requestSubmit() })
  const alerta = dlg.locator('#registro-error-direccion')
  await alerta.waitFor({ state: 'visible', timeout: 30_000 })
  ok('registro: la Server Action rechaza la dirección y la señala en su campo', /dirección/i.test(await alerta.textContent()), await alerta.textContent())
  await page.screenshot({ path: `${DIR}/registro.png` })
})

// 5. Recuperar contraseña: correo mal escrito (no se envía nada)
await paso('recuperación', async () => {
  await page.goto(`${BASE}/forgot-password`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
  const correo = page.locator('#email')
  await correo.pressSequentially('luz @colegio', { delay: 10 })
  ok('recuperación: el correo filtra espacios', (await correo.inputValue()) === 'luz@colegio')
  if (SIN_ENVIOS) { ok('recuperación: envío (omitido con --sin-envios)', true, 'omitido'); return }
  await page.locator('form').evaluate((f) => { f.noValidate = true; f.requestSubmit() })
  await page.getByText(/correo válido/i).waitFor({ timeout: 30_000 })
  ok('recuperación: correo sin dominio se rechaza en la Server Action', true)
})

// 6. Soporte: filtros y validación (no se envía el correo)
await paso('soporte', async () => {
  await page.goto(`${BASE}/home/support`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
  await page.getByText(/correo|email/i).first().waitFor({ timeout: 30_000 })
  const abrir = page.getByRole('button', { name: 'Enviar email' })
  await abrir.click()
  const nombre = page.getByLabel('Nombre', { exact: true })
  await nombre.waitFor({ state: 'visible', timeout: 15_000 })
  await nombre.pressSequentially('Luz9<', { delay: 10 })
  ok('soporte: el nombre filtra números y < >', (await nombre.inputValue()) === 'Luz')
  const cedula = page.getByLabel('Cédula')
  await cedula.pressSequentially('1.001.234x', { delay: 10 })
  ok('soporte: la cédula solo admite dígitos', (await cedula.inputValue()) === '1001234')
  const mensaje = page.getByLabel('Mensaje')
  await mensaje.pressSequentially('Hola <script>', { delay: 5 })
  ok('soporte: el mensaje quita < >', (await mensaje.inputValue()) === 'Hola script')
  // Falta el tipo de ayuda y apellidos → alerta, sin enviar.
  let alerta = ''
  page.once('dialog', async (d) => { alerta = d.message(); await d.dismiss() })
  await page.getByRole('button', { name: 'Enviar', exact: true }).click()
  await page.waitForTimeout(800)
  ok('soporte: incompleto no se envía (alerta)', /obligatorios/i.test(alerta), alerta)
})

// 7. Cabeceras de seguridad en modo producción
await paso('cabeceras', async () => {
  const r = await page.request.get(BASE + '/')
  const h = r.headers()
  ok('cabeceras: Content-Security-Policy', Boolean(h['content-security-policy']))
  ok('cabeceras: X-Frame-Options / frame-ancestors', Boolean(h['x-frame-options']) || /frame-ancestors/.test(h['content-security-policy'] ?? ''))
})

await browser.close()
for (const r of resultados) console.log(`${r.pasa ? 'PASA ' : 'FALLA'}  ${r.nombre}${r.detalle ? `  — ${r.detalle}` : ''}`)
const fallan = resultados.filter((r) => !r.pasa).length
console.log(`\n${resultados.length - fallan} de ${resultados.length} pasan.` + (erroresConsola.length ? `\nErrores de JavaScript en la página: ${erroresConsola.join(' || ')}` : ''))
