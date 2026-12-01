// Captura as telas do sistema em ../capturas (app rodando em localhost:3000 com o seed aplicado).
// Depois rode recortes.js, que grava as versoes recortadas em ../figuras.
// Uso: NODE_PATH=<pasta com node_modules de puppeteer-core> node capturas.js
const path = require('path');
const puppeteer = require('puppeteer-core');

const B = 'http://localhost:3000';
const FIGS = path.resolve(__dirname, '..', 'capturas');
const wait = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
  const mk = async () => {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width: 1280, height: 760, deviceScaleFactor: 1.5 });
    // esconde o indicador de desenvolvimento do Next.js
    await p.evaluateOnNewDocument(() => {
      const s = () => { const st = document.createElement('style'); st.textContent = 'nextjs-portal{display:none!important}'; document.documentElement.appendChild(st); };
      document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', s) : s();
    });
    p.on('dialog', d => d.accept());
    return p;
  };
  const clickText = async (p, text, exact = false) => {
    const ok = await p.evaluate((t, ex) => { const el = [...document.querySelectorAll('button')].find(e => ex ? e.textContent.trim() === t : e.textContent.trim().startsWith(t)); if (el) el.click(); return !!el; }, text, exact);
    if (!ok) console.log('NAO ENCONTRADO', text);
    await wait(900);
  };
  const shot = async (p, name, full = false) => { await wait(900); await p.screenshot({ path: path.join(FIGS, `${name}.png`), fullPage: full }); console.log('ok', name); };
  const login = async (p, email, submit = true) => {
    await p.goto(B + '/login', { waitUntil: 'networkidle0' });
    await p.type('input[type=email]', email); await p.type('input[type=password]', 'agennix123');
    if (submit) await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), p.keyboard.press('Enter')]);
  };
  // so os agendamentos de exemplo (celulares +55849981100xx) aparecem nos prints
  const keepOnlySamples = p => p.evaluate(() => {
    document.querySelectorAll('nextjs-portal').forEach(e => e.remove());
    let removed = 0;
    for (const h of [...document.querySelectorAll('*')].filter(e => /^Segunda-feira,\s*23/i.test(e.textContent.trim()) && e.textContent.trim().length < 40)) {
      if (h.nextElementSibling) h.nextElementSibling.remove(); h.remove(); removed++;
    }
    return { removed, leak: document.body.innerText.includes('81312108') };
  });

  let p = await mk();
  await login(p, 'admin@agennix.dev', false);
  await shot(p, 'login');
  await Promise.all([p.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {}), p.keyboard.press('Enter')]);
  await p.goto(B + '/agendamentos', { waitUntil: 'networkidle0' }); await wait(800);
  await clickText(p, 'Concluir');
  await shot(p, 'agenda-dia');
  await clickText(p, 'Semana', true); await wait(800);
  console.log('semana', await keepOnlySamples(p));
  await shot(p, 'agenda-semana', true);
  await clickText(p, 'Dia', true);
  await clickText(p, 'Novo agendamento'); await shot(p, 'novo-agendamento');
  await p.goto(B + '/servicos', { waitUntil: 'networkidle0' }); await shot(p, 'servicos');
  await p.goto(B + '/profissionais', { waitUntil: 'networkidle0' }); await clickText(p, 'Editar'); await shot(p, 'profissional-expediente');
  await p.goto(B + '/configuracoes', { waitUntil: 'networkidle0' }); await shot(p, 'usuarios');

  p = await mk();
  await login(p, 'carlos@agennix.dev');
  await p.goto(B + '/agendamentos', { waitUntil: 'networkidle0' }); await shot(p, 'agenda-profissional');

  p = await mk();
  await p.goto(B + '/agendar/demo', { waitUntil: 'networkidle0' });
  await clickText(p, 'Corte + Barba'); await clickText(p, 'Marina');
  await p.evaluate(() => {
    const i = document.querySelector('input[type=date]'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    set.call(i, '2026-11-25'); i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await wait(1500);
  await clickText(p, '14:00');
  await p.type('#name', 'Ana Ribeiro'); await p.type('#whatsapp', '(84) 99811-0009');
  await shot(p, 'publico', true);
  await browser.close();
})();
