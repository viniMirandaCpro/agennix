// Gera as figuras de diagrama do relatorio em ../figuras.
// Uso: NODE_PATH=<pasta com node_modules de puppeteer-core e mermaid> node diagramas.js
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const ROOT = path.resolve(__dirname, '..');
const FONTES = path.join(ROOT, 'fontes');
const FIGS = path.join(ROOT, 'figuras');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const F = 'font-family="Arial, Helvetica, sans-serif"';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const svgDoc = (w, h, out) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#fff"/>${out.join('\n')}</svg>`;

// caixa UML de classe
function umlBox(out, x, y, w, stereo, name, attrs = [], ops = []) {
  const head = stereo ? 40 : 28; const ah = Math.max(attrs.length * 18 + 8, 12); const oh = Math.max(ops.length * 18 + 8, 12);
  const h = head + ah + oh;
  out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#f2f2f2" stroke="#333" stroke-width="1.2"/>`);
  if (stereo) out.push(`<text x="${x + w / 2}" y="${y + 16}" text-anchor="middle" font-size="12" ${F}>«${stereo}»</text>`);
  out.push(`<text x="${x + w / 2}" y="${y + head - 9}" text-anchor="middle" font-size="14" font-weight="bold" ${F}>${name}</text>`);
  out.push(`<line x1="${x}" y1="${y + head}" x2="${x + w}" y2="${y + head}" stroke="#333"/>`);
  attrs.forEach((a, i) => out.push(`<text x="${x + 8}" y="${y + head + 18 + i * 18}" font-size="13" ${F}>${esc(a)}</text>`));
  out.push(`<line x1="${x}" y1="${y + head + ah}" x2="${x + w}" y2="${y + head + ah}" stroke="#333"/>`);
  ops.forEach((a, i) => out.push(`<text x="${x + 8}" y="${y + head + ah + 18 + i * 18}" font-size="13" ${F}>${esc(a)}</text>`));
  return { x, y, w, h, b: y + h, r: x + w, cx: x + w / 2 };
}
const dir = (p, q) => { const L = Math.hypot(p[0] - q[0], p[1] - q[1]); const d = [(p[0] - q[0]) / L, (p[1] - q[1]) / L]; return [d, [-d[1], d[0]]]; };

/* ---------- DER das tabelas implementadas (pe de galinha) ---------- */
function derNucleo() {
  const W = 230, H0 = 28, RH = 22, out = [];
  const table = (name, x, y, rows) => {
    const h = H0 + rows.length * RH;
    out.push(`<rect x="${x}" y="${y}" width="${W}" height="${h}" fill="#fff" stroke="#333" stroke-width="1.2"/>`);
    out.push(`<rect x="${x}" y="${y}" width="${W}" height="${H0}" fill="#e6e6e6" stroke="#333" stroke-width="1.2"/>`);
    out.push(`<text x="${x + W / 2}" y="${y + 19}" text-anchor="middle" font-size="14" font-weight="bold" ${F}>${name}</text>`);
    rows.forEach(([t, n, k], i) => {
      const ry = y + H0 + i * RH;
      if (i % 2) out.push(`<rect x="${x + 0.6}" y="${ry}" width="${W - 1.2}" height="${RH}" fill="#f5f5f5"/>`);
      out.push(`<text x="${x + 8}" y="${ry + 15}" font-size="12" fill="#444" ${F}>${t}</text>`);
      out.push(`<text x="${x + 86}" y="${ry + 15}" font-size="13" ${F}${k === 'PK' ? ' font-weight="bold" text-decoration="underline"' : ''}>${n}</text>`);
      if (k) out.push(`<text x="${x + W - 8}" y="${ry + 15}" text-anchor="end" font-size="12" font-weight="bold" ${F}>${k}</text>`);
    });
    out.push(`<line x1="${x + 80}" y1="${y + H0}" x2="${x + 80}" y2="${y + h}" stroke="#bbb"/>`);
  };
  const mark = (p, q, kind) => {
    const [d, n] = dir(p, q); const at = k => [p[0] - d[0] * k, p[1] - d[1] * k];
    const bar = k => { const c = at(k); return `<line x1="${c[0] + n[0] * 7}" y1="${c[1] + n[1] * 7}" x2="${c[0] - n[0] * 7}" y2="${c[1] - n[1] * 7}" stroke="#333" stroke-width="1.3"/>`; };
    const circ = k => { const c = at(k); return `<circle cx="${c[0]}" cy="${c[1]}" r="5" fill="#fff" stroke="#333" stroke-width="1.3"/>`; };
    const crow = () => { const c = at(13); return [0, 8, -8].map(s => `<line x1="${c[0]}" y1="${c[1]}" x2="${p[0] + n[0] * s}" y2="${p[1] + n[1] * s}" stroke="#333" stroke-width="1.3"/>`).join(''); };
    if (kind === 'one') return bar(7) + bar(13);
    if (kind === 'zeroOne') return bar(8) + circ(19);
    return crow() + circ(20); // zeroMany
  };
  const edge = (pts, a, b, label, lp) => {
    out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#333" stroke-width="1.3"/>`);
    out.push(mark(pts[0], pts[1], a));
    out.push(mark(pts[pts.length - 1], pts[pts.length - 2], b));
    const w = label.length * 6.6 + 8; out.push(`<rect x="${lp[0] - w / 2}" y="${lp[1] - 10}" width="${w}" height="16" fill="#fff"/><text x="${lp[0]}" y="${lp[1] + 2}" text-anchor="middle" font-size="12" font-style="italic" ${F}>${label}</text>`);
  };
  const X = [20, 320, 620];
  table('USERS', X[0], 40, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['varchar', 'name'], ['varchar', 'email', 'UK'], ['varchar', 'password_hash'], ['varchar', 'role'], ['boolean', 'active']]);
  table('TENANTS', X[1], 40, [['bigint', 'id', 'PK'], ['varchar', 'name'], ['varchar', 'slug', 'UK'], ['varchar', 'segment'], ['varchar', 'timezone'], ['boolean', 'active']]);
  table('SERVICES', X[2], 40, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['varchar', 'name'], ['integer', 'duration_minutes'], ['numeric', 'price']]);
  table('PROFESSIONALS', X[0], 330, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['bigint', 'user_id', 'FK'], ['varchar', 'name'], ['boolean', 'active']]);
  table('APPOINTMENTS', X[1], 330, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['bigint', 'client_id', 'FK'], ['bigint', 'professional_id', 'FK'], ['bigint', 'service_id', 'FK'], ['bigint', 'created_by_user_id', 'FK'], ['timestamptz', 'starts_at'], ['timestamptz', 'ends_at'], ['varchar', 'status'], ['numeric', 'price_charged'], ['varchar', 'source']]);
  table('CLIENTS', X[2], 330, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['varchar', 'name'], ['varchar', 'whatsapp'], ['varchar', 'email']]);
  table('WORKING_HOURS', X[0], 560, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['bigint', 'professional_id', 'FK'], ['smallint', 'weekday'], ['time', 'start_time'], ['time', 'end_time']]);
  table('NOTIFICATIONS', X[1], 660, [['bigint', 'id', 'PK'], ['bigint', 'tenant_id', 'FK'], ['bigint', 'appointment_id', 'FK'], ['varchar', 'type'], ['varchar', 'status'], ['timestamptz', 'scheduled_for'], ['integer', 'attempts']]);
  edge([[320, 90], [250, 90]], 'one', 'zeroMany', 'tem', [285, 76]);
  edge([[550, 90], [620, 90]], 'one', 'zeroMany', 'oferece', [585, 76]);
  edge([[320, 180], [290, 180], [290, 300], [200, 300], [200, 330]], 'one', 'zeroMany', 'tem', [245, 300]);
  edge([[550, 180], [580, 180], [580, 300], [700, 300], [700, 330]], 'one', 'zeroMany', 'tem', [655, 300]);
  edge([[80, 222], [80, 330]], 'zeroOne', 'zeroOne', 'pode ser', [80, 276]);
  edge([[150, 222], [150, 262], [270, 262], [270, 500], [320, 500]], 'zeroOne', 'zeroMany', 'cria', [210, 262]);
  edge([[250, 400], [320, 400]], 'one', 'zeroMany', 'atende', [285, 386]);
  edge([[660, 178], [660, 250], [600, 250], [600, 520], [550, 520]], 'one', 'zeroMany', 'prestado em', [660, 230]);
  edge([[620, 420], [550, 420]], 'one', 'zeroMany', 'agenda', [585, 406]);
  edge([[135, 468], [135, 560]], 'one', 'zeroMany', 'cumpre', [135, 515]);
  edge([[435, 600], [435, 660]], 'one', 'zeroMany', 'dispara', [435, 630]);
  return svgDoc(870, 870, out);
}

/* ---------- Classes: entidades e associacoes ---------- */
function classesEntidades() {
  const out = []; const W = 250;
  const box = (...a) => umlBox(out, a[0], a[1], W, ...a.slice(2));
  const link = (pts, { end, start } = {}) => {
    out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#333" stroke-width="1.3"/>`);
    const p = pts[pts.length - 1], [d, n] = dir(p, pts[pts.length - 2]);
    if (end === 'open') out.push(`<polyline points="${p[0] - d[0] * 12 + n[0] * 6},${p[1] - d[1] * 12 + n[1] * 6} ${p[0]},${p[1]} ${p[0] - d[0] * 12 - n[0] * 6},${p[1] - d[1] * 12 - n[1] * 6}" fill="none" stroke="#333" stroke-width="1.3"/>`);
    if (end === 'triangle') out.push(`<polygon points="${p[0]},${p[1]} ${p[0] - d[0] * 14 + n[0] * 8},${p[1] - d[1] * 14 + n[1] * 8} ${p[0] - d[0] * 14 - n[0] * 8},${p[1] - d[1] * 14 - n[1] * 8}" fill="#fff" stroke="#333" stroke-width="1.3"/>`);
    if (start === 'diamond') { const s = pts[0], [e, m] = dir(s, pts[1]); out.push(`<polygon points="${s[0]},${s[1]} ${s[0] - e[0] * 9 + m[0] * 6},${s[1] - e[1] * 9 + m[1] * 6} ${s[0] - e[0] * 18},${s[1] - e[1] * 18} ${s[0] - e[0] * 9 - m[0] * 6},${s[1] - e[1] * 9 - m[1] * 6}" fill="#333" stroke="#333"/>`); }
  };
  const txt = (s, x, y, anchor = 'start', extra = '') => out.push(`<text x="${x}" y="${y}" text-anchor="${anchor}" font-size="12" ${F} ${extra}>${esc(s)}</text>`);
  const lbl = (s, x, y) => { const w = s.length * 6.6 + 8; out.push(`<rect x="${x - w / 2}" y="${y - 11}" width="${w}" height="16" fill="#fff"/>`); txt(s, x, y + 1, 'middle', 'font-style="italic"'); };
  const C = [20, 370, 720];
  const um = box(C[0], 20, 'Flask-Login', 'UserMixin', ['+is_authenticated: bool'], ['+get_id(): str']);
  const us = box(C[0], 170, null, 'User', ['+id: int', '+name: str', '+email: str', '+password_hash: str', '+role: str', '+active: bool', '+last_login_at: datetime'], ['+is_active(): bool', '+set_password(password)', '+check_password(password): bool']);
  const te = box(C[1], 170, null, 'Tenant', ['+id: int', '+name: str', '+slug: str', '+segment: str', '+email: str', '+whatsapp: str', '+address: str', '+timezone: str', '+active: bool']);
  const se = box(C[2], 170, null, 'Service', ['+id: int', '+name: str', '+description: str', '+duration_minutes: int', '+price: Decimal', '+active: bool']);
  const pr = box(C[0], 480, null, 'Professional', ['+id: int', '+name: str', '+nickname: str', '+phone: str', '+active: bool']);
  const ap = box(C[1], 480, null, 'Appointment', ['+id: int', '+starts_at: datetime', '+ends_at: datetime', '+status: str', '+price_charged: Decimal', '+source: str', '+notes: str', '+cancelled_at: datetime', '+cancellation_reason: str']);
  const cl = box(C[2], 480, null, 'Client', ['+id: int', '+name: str', '+whatsapp: str', '+email: str', '+password_hash: str', '+notes: str']);
  const wh = box(C[0], 720, null, 'WorkingHours', ['+id: int', '+weekday: int', '+start_time: time', '+end_time: time']);
  const no = box(C[1], 760, null, 'Notification', ['+id: int', '+type: str', '+channel: str', '+destination: str', '+status: str', '+scheduled_for: datetime', '+sent_at: datetime', '+attempts: int', '+error_message: str']);
  link([[um.cx, us.y], [um.cx, um.b]], { end: 'triangle' });
  link([[us.r, 210], [te.x, 210]], { end: 'open' }); txt('0..*', us.r + 4, 204); txt('1', te.x - 4, 204, 'end'); lbl('pertence a', 320, 228);
  link([[se.x, 210], [te.r, 210]], { end: 'open' }); txt('0..*', se.x - 4, 204, 'end'); txt('1', te.r + 4, 204); lbl('pertence a', 670, 228);
  link([[230, pr.y], [230, 450], [345, 450], [345, 350], [te.x, 350]], { end: 'open' }); txt('0..*', 236, pr.y - 6); txt('1', te.x - 4, 344, 'end'); lbl('pertence a', 345, 395);
  link([[770, cl.y], [770, 450], [645, 450], [645, 350], [te.r, 350]], { end: 'open' }); txt('0..*', 776, cl.y - 6); txt('1', te.r + 4, 344); lbl('pertence a', 645, 395);
  link([[70, us.b], [70, pr.y]]); txt('0..1', 76, us.b + 14); txt('0..1', 76, pr.y - 6); lbl('perfil profissional', 70, (us.b + pr.y) / 2 + 4);
  link([[ap.x, 650], [300, 650], [300, 425], [170, 425], [170, us.b]], { end: 'open' }); txt('0..*', ap.x - 4, 644, 'end'); txt('0..1', 176, us.b + 14); lbl('criado por', 235, 425);
  link([[ap.x, 530], [pr.r, 530]], { end: 'open' }); txt('0..*', ap.x - 4, 524, 'end'); txt('1', pr.r + 4, 524); lbl('atendido por', 320, 548);
  link([[ap.r, 530], [cl.x, 530]], { end: 'open' }); txt('0..*', ap.r + 4, 524); txt('1', cl.x - 4, 524, 'end'); lbl('cliente', 670, 548);
  link([[ap.r, 650], [690, 650], [690, 410], [800, 410], [800, se.b]], { end: 'open' }); txt('0..*', ap.r + 4, 644); txt('1', 806, se.b + 16); lbl('serviço', 745, 410);
  link([[145, pr.b], [145, wh.y]], { start: 'diamond', end: 'open' }); txt('1', 151, pr.b + 30); txt('0..*', 151, wh.y - 6); lbl('expediente', 145, (pr.b + wh.y) / 2 + 8);
  link([[ap.cx, no.y], [ap.cx, ap.b]], { end: 'open' }); txt('0..2', ap.cx + 6, no.y - 6); txt('1', ap.cx + 6, ap.b + 16); lbl('refere-se a', ap.cx, (ap.b + no.y) / 2 + 4);
  return svgDoc(990, no.b + 20, out);
}

/* ---------- Classes: heranca e camada de servicos ---------- */
function classesHeranca() {
  const out = [];
  const tri = (x, y) => `<polygon points="${x},${y} ${x - 8},${y + 14} ${x + 8},${y + 14}" fill="#fff" stroke="#333" stroke-width="1.3"/>`;
  const dep = (pts, label, lp) => {
    out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#333" stroke-width="1.2" stroke-dasharray="6 4"/>`);
    const p = pts[pts.length - 1], [d, n] = dir(p, pts[pts.length - 2]);
    out.push(`<polyline points="${p[0] - d[0] * 11 + n[0] * 6},${p[1] - d[1] * 11 + n[1] * 6} ${p[0]},${p[1]} ${p[0] - d[0] * 11 - n[0] * 6},${p[1] - d[1] * 11 - n[1] * 6}" fill="none" stroke="#333" stroke-width="1.3"/>`);
    const w = label.length * 6.8 + 8; out.push(`<rect x="${lp[0] - w / 2}" y="${lp[1] - 11}" width="${w}" height="16" fill="#fff"/><text x="${lp[0]}" y="${lp[1] + 1}" text-anchor="middle" font-size="12" ${F}>${esc(label)}</text>`);
  };
  const tm = umlBox(out, 140, 20, 200, 'mixin', 'TenantMixin', ['+tenant_id: int']);
  const ts = umlBox(out, 632, 20, 230, 'mixin', 'TimestampMixin', ['+created_at: datetime', '+updated_at: datetime']);
  const names = ['Client', 'Appointment', 'Service', 'Professional', 'WorkingHours', 'User', 'Tenant', 'Notification'];
  const EW = 112, G = 10, EY = 280; const ent = {};
  names.forEach((n, i) => { ent[n] = umlBox(out, 20 + i * (EW + G), EY, EW, null, n); });
  out.push(tri(tm.cx, tm.b));
  const tmDrops = names.filter(n => n !== 'Tenant').map(n => ent[n].cx - 18);
  out.push(`<line x1="${tm.cx}" y1="${tm.b + 14}" x2="${tm.cx}" y2="150" stroke="#333" stroke-width="1.2"/>`);
  out.push(`<line x1="${Math.min(...tmDrops)}" y1="150" x2="${Math.max(...tmDrops)}" y2="150" stroke="#333" stroke-width="1.2"/>`);
  tmDrops.forEach(x => out.push(`<line x1="${x}" y1="150" x2="${x}" y2="${EY}" stroke="#333" stroke-width="1.2"/>`));
  out.push(tri(ts.cx, ts.b));
  const tsDrops = names.map(n => ent[n].cx + 18);
  out.push(`<line x1="${ts.cx}" y1="${ts.b + 14}" x2="${ts.cx}" y2="210" stroke="#333" stroke-width="1.2"/>`);
  out.push(`<line x1="${Math.min(...tsDrops)}" y1="210" x2="${Math.max(...tsDrops)}" y2="210" stroke="#333" stroke-width="1.2"/>`);
  tsDrops.forEach(x => out.push(`<line x1="${x}" y1="210" x2="${x}" y2="${EY}" stroke="#333" stroke-width="1.2"/>`));
  const eb = EY + ent.Client.h;
  umlBox(out, 20, 440, 560, 'service', 'AppointmentService (services/appointment_service.py)', [], [
    '+create_appointment(tenant, professional, service, client, starts_at, source): Appointment',
    '+update_appointment(tenant, appt, data): Appointment',
    '+available_slots(tenant, professional, service, day): list',
    '+has_conflict(tenant_id, professional_id, starts_at, ends_at): bool',
    '+find_or_create_client(tenant_id, name, whatsapp): Client']);
  const rt = umlBox(out, 610, 440, 160, 'job', 'ReminderTasks', [], ['+queue_reminders(now)', '+send_pending(now)', '+run_once(now)']);
  const sm = umlBox(out, 610, 600, 370, 'service', 'SmsService', [], ['+send_sms(to, body): str', '+message_for(notification): str']);
  dep([[ent.Client.cx, 440], [ent.Client.cx, eb]], 'busca ou cria', [ent.Client.cx, 405]);
  dep([[ent.Appointment.cx + 30, 440], [ent.Appointment.cx + 30, eb]], 'cria / altera', [ent.Appointment.cx + 30, 380]);
  dep([[rt.cx, 440], [rt.cx, 405], [ent.Notification.cx - 20, 405], [ent.Notification.cx - 20, eb]], 'cria / envia', [rt.cx + 70, 405]);
  dep([[rt.cx, rt.b], [rt.cx, 600]], 'usa', [rt.cx + 22, rt.b + 16]);
  dep([[ent.Notification.cx + 20, 600], [ent.Notification.cx + 20, eb]], 'monta texto', [ent.Notification.cx - 35, 560]);
  return svgDoc(1000, sm.b + 20, out);
}

/* ---------- Casos de uso ---------- */
function casosDeUso() {
  const out = [];
  const T = (s, x, y, o = '') => out.push(`<text x="${x}" y="${y}" text-anchor="middle" font-size="15" ${F} ${o}>${esc(s)}</text>`);
  const actor = (x, y, lines) => { // y = altura dos bracos
    out.push(`<circle cx="${x}" cy="${y - 22}" r="11" fill="#fff" stroke="#000" stroke-width="1.6"/>`);
    out.push(`<path d="M${x} ${y - 11} V${y + 16} M${x - 18} ${y} H${x + 18} M${x} ${y + 16} L${x - 14} ${y + 38} M${x} ${y + 16} L${x + 14} ${y + 38}" stroke="#000" stroke-width="1.6" fill="none"/>`);
    lines.forEach((l, i) => T(l, x, y + 58 + i * 17, i ? 'font-size="13"' : 'font-weight="bold"'));
    return { x, y };
  };
  const uc = (cx, cy, rx, lines) => {
    out.push(`<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="31" fill="#fff" stroke="#000" stroke-width="1.4"/>`);
    lines.forEach((l, i) => T(l, cx, cy + 5 - (lines.length - 1) * 9 + i * 18));
    return { cx, cy, rx, ry: 31 };
  };
  const onEllipse = (e, px, py) => { const dx = px - e.cx, dy = py - e.cy, t = 1 / Math.hypot(dx / e.rx, dy / e.ry); return [e.cx + dx * t, e.cy + dy * t]; };
  // a linha chega perto da ponta da elipse voltada para o ator, para nao atravessar as elipses vizinhas
  const assoc = (a, e) => { const ax = a.x + (e.cx > a.x ? 22 : -22); const [x, y] = onEllipse(e, ax, e.cy + (a.y - e.cy) * 0.15); out.push(`<line x1="${ax}" y1="${a.y}" x2="${x}" y2="${y}" stroke="#000" stroke-width="1.2"/>`); };
  const dep = (from, to, label) => {
    const [x1, y1] = onEllipse(from, to.cx, to.cy), [x2, y2] = onEllipse(to, from.cx, from.cy), [d, n] = dir([x2, y2], [x1, y1]);
    out.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#000" stroke-width="1.2" stroke-dasharray="6 4"/>`);
    out.push(`<polyline points="${x2 - d[0] * 11 + n[0] * 6},${y2 - d[1] * 11 + n[1] * 6} ${x2},${y2} ${x2 - d[0] * 11 - n[0] * 6},${y2 - d[1] * 11 - n[1] * 6}" fill="none" stroke="#000" stroke-width="1.3"/>`);
    T(`«${label}»`, (x1 + x2) / 2, (y1 + y2) / 2 - 8, 'font-size="13"');
  };
  out.push(`<rect x="175" y="12" width="635" height="696" fill="#fff" stroke="#000" stroke-width="1.4"/>`);
  T('Sistema Agennix', 492, 38, 'font-weight="bold" font-size="16"');
  const A = 345, B = 680;
  const u5 = uc(A, 90, 145, ['UC05 Manter profissionais', 'e expediente']);
  const u6 = uc(A, 165, 145, ['UC06 Manter serviços']);
  const u7 = uc(A, 240, 145, ['UC07 Manter usuários', 'e perfis de acesso']);
  const u3 = uc(A, 320, 145, ['UC03 Gerenciar agendamentos', '(criar, editar, concluir, cancelar)']);
  const u1 = uc(A, 405, 145, ['UC01 Autenticar-se', '(login e logout)']);
  const u2 = uc(A, 480, 145, ['UC02 Consultar agenda', '(dia, semana, mês, filtros)']);
  const u8 = uc(A, 580, 145, ['UC08 Agendar pelo', 'link público']);
  const u4 = uc(B, 320, 118, ['UC04 Cadastrar cliente', 'no agendamento']);
  const u9 = uc(B, 580, 118, ['UC09 Enviar confirmação', 'por SMS']);
  const u10 = uc(B, 660, 118, ['UC10 Enviar lembrete', 'por SMS']);
  const adm = actor(85, 165, ['Administrador']), atd = actor(85, 390, ['Atendente']), pro = actor(85, 520, ['Profissional']), cli = actor(85, 630, ['Cliente final']);
  const twi = actor(885, 520, ['Twilio', '(sistema externo)']), agd = actor(885, 650, ['Agendador', '(tempo)']);
  // generalizacao: o administrador herda os casos de uso do atendente
  out.push(`<line x1="85" y1="232" x2="85" y2="334" stroke="#000" stroke-width="1.3"/><polygon points="85,348 77,334 93,334" fill="#fff" stroke="#000" stroke-width="1.3"/>`);
  [u5, u6, u7].forEach(u => assoc(adm, u));
  [u3, u1, u2].forEach(u => assoc(atd, u));
  [u1, u2].forEach(u => assoc(pro, u));
  assoc(cli, u8); assoc(twi, u9); assoc(twi, u10); assoc(agd, u10);
  dep(u4, u3, 'extend'); dep(u8, u9, 'include');
  return svgDoc(960, 740, out);
}

/* ---------- Arquitetura ---------- */
function arquitetura() {
  const out = [];
  const lines = (ls, cx, cy, size = 15) => ls.forEach((l, i) => out.push(`<text x="${cx}" y="${cy + 5 - (ls.length - 1) * 9 + i * 18}" text-anchor="middle" font-size="${i ? size - 1 : size}" ${i ? '' : 'font-weight="bold"'} ${F}>${esc(l)}</text>`));
  const box = (x, y, w, h, ls) => { out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="4" fill="#fff" stroke="#000" stroke-width="1.3"/>`); lines(ls, x + w / 2, y + h / 2); };
  const group = (x, y, w, h, title, sub) => {
    out.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="#efefef" stroke="#000" stroke-width="1.3"/>`);
    out.push(`<text x="${x + 14}" y="${y + 24}" font-size="16" font-weight="bold" ${F}>${title}</text><text x="${x + 14}" y="${y + 43}" font-size="14" ${F}>${esc(sub)}</text>`);
  };
  const arrow = (pts, label, lp) => {
    out.push(`<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#000" stroke-width="1.3"/>`);
    const p = pts[pts.length - 1], [d, n] = dir(p, pts[pts.length - 2]);
    out.push(`<polygon points="${p[0]},${p[1]} ${p[0] - d[0] * 11 + n[0] * 5},${p[1] - d[1] * 11 + n[1] * 5} ${p[0] - d[0] * 11 - n[0] * 5},${p[1] - d[1] * 11 - n[1] * 5}" fill="#000"/>`);
    if (label) label.forEach((l, i) => { const w = l.length * 6.6 + 8, y = lp[1] + i * 17; out.push(`<rect x="${lp[0] - w / 2}" y="${y - 12}" width="${w}" height="16" fill="#fff"/><text x="${lp[0]}" y="${y}" text-anchor="middle" font-size="13" font-style="italic" ${F}>${esc(l)}</text>`); });
  };
  box(40, 20, 290, 62, ['Navegador (painel)', 'Administrador, Atendente, Profissional']);
  box(350, 20, 170, 62, ['Navegador ou celular', 'Cliente final']);
  out.push(`<rect x="20" y="118" width="1005" height="492" rx="8" fill="#fff" stroke="#000" stroke-width="1.3" stroke-dasharray="7 5"/>`);
  out.push(`<text x="1010" y="142" text-anchor="end" font-size="14" font-style="italic" ${F}>Docker Compose (4 contêineres)</text>`);
  group(40, 160, 410, 250, 'frontend', 'Next.js 16 · React 19 · TypeScript · Tailwind CSS');
  box(55, 228, 115, 62, ['(auth)', '/login']);
  box(182, 228, 133, 62, ['(dashboard)', 'telas do painel']);
  box(327, 228, 113, 62, ['(booking)', '/agendar/[slug]']);
  box(150, 330, 200, 62, ['lib/api.ts', 'fetch + cookie de sessão']);
  group(570, 160, 435, 250, 'backend', 'Flask 3.1 · API REST em /api');
  box(585, 228, 110, 167, ['resources', 'Flask-RESTful']);
  box(720, 228, 145, 48, ['auth', 'Flask-Login e perfis']);
  box(720, 287, 145, 48, ['schemas', 'validação e JSON']);
  box(720, 347, 145, 48, ['services', 'regras de negócio']);
  box(880, 347, 115, 48, ['models', 'SQLAlchemy 2.0']);
  box(40, 455, 300, 80, ['scheduler', 'flask scheduler (APScheduler)', 'executa a cada minuto']);
  // banco: cilindro
  const cx = 930, rx = 70, top = 455, h = 100;
  out.push(`<path d="M${cx - rx} ${top} V${top + h} A${rx} 14 0 0 0 ${cx + rx} ${top + h} V${top} A${rx} 14 0 0 0 ${cx - rx} ${top} A${rx} 14 0 0 0 ${cx + rx} ${top}" fill="#fff" stroke="#000" stroke-width="1.3"/>`);
  lines(['db', 'PostgreSQL 16'], cx, top + 58);
  box(40, 650, 300, 62, ['Twilio', 'API externa de SMS']);
  box(740, 650, 265, 62, ['Celular do cliente', 'recebe o SMS']);
  arrow([[185, 82], [185, 160]]); arrow([[435, 82], [435, 160]]);
  arrow([[112, 290], [200, 330]]); arrow([[248, 290], [250, 330]]); arrow([[383, 290], [300, 330]]);
  arrow([[350, 361], [585, 361]], ['HTTP + JSON', 'cookie de sessão'], [510, 328]);
  arrow([[695, 252], [720, 252]]); arrow([[695, 311], [720, 311]]); arrow([[695, 371], [720, 371]]); arrow([[865, 371], [880, 371]]);
  arrow([[937, 395], [937, 455]], ['SQL'], [972, 431]);
  arrow([[340, 495], [860, 495]], ['lê agendamentos e grava notificações'], [600, 488]);
  arrow([[190, 535], [190, 650]], ['HTTPS (API REST)'], [190, 600]);
  arrow([[340, 681], [740, 681]], ['SMS'], [540, 675]);
  return svgDoc(1045, 730, out);
}

(async () => {
  fs.mkdirSync(FIGS, { recursive: true });
  const svgs = { 'der-nucleo': derNucleo(), 'classes-entidades': classesEntidades(), 'classes-heranca': classesHeranca(), 'casos-de-uso': casosDeUso(), arquitetura: arquitetura() };
  for (const [n, s] of Object.entries(svgs)) fs.writeFileSync(path.join(FONTES, `${n}.svg`), s);

  const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
  const p = await b.newPage();
  // SVG -> PNG
  for (const [n, s] of Object.entries(svgs)) {
    const [, w, h] = s.match(/width="(\d+)" height="(\d+)"/);
    await p.setViewport({ width: +w, height: +h, deviceScaleFactor: 2.5 });
    await p.setContent(`<html><body style="margin:0">${s}</body></html>`);
    await p.screenshot({ path: path.join(FIGS, `${n}.png`), clip: { x: 0, y: 0, width: +w, height: +h } });
    console.log('ok', n);
  }
  // Mermaid -> PNG
  await p.setViewport({ width: 1800, height: 1200, deviceScaleFactor: 2 });
  await p.setContent('<html><body style="margin:0;background:#fff"><div id="d" style="display:inline-block;padding:16px;background:#fff"></div></body></html>');
  await p.addScriptTag({ path: require.resolve('mermaid/dist/mermaid.min.js') });
  await p.evaluate(() => mermaid.initialize({
    startOnLoad: false, theme: 'base', fontFamily: 'Arial', er: { fontSize: 20 },
    themeVariables: { fontSize: '20px', primaryColor: '#ffffff', primaryBorderColor: '#000000', primaryTextColor: '#000000', lineColor: '#000000', edgeLabelBackground: '#ffffff', tertiaryColor: '#ffffff' },
  }));
  for (const n of ['der-geral']) {
    const src = fs.readFileSync(path.join(FONTES, `${n}.mmd`), 'utf8');
    const err = await p.evaluate(async (src, id) => {
      try {
        const { svg } = await mermaid.render(id, src); const d = document.getElementById('d'); d.innerHTML = svg;
        const s = d.querySelector('svg'); s.style.maxWidth = 'none'; const vb = s.viewBox.baseVal; s.setAttribute('width', vb.width); s.setAttribute('height', vb.height); return null;
      } catch (e) { return String(e); }
    }, src, 'g' + n.replace(/\W/g, ''));
    if (err) { console.log('ERRO', n, err); continue; }
    await (await p.$('#d')).screenshot({ path: path.join(FIGS, `${n}.png`) });
    console.log('ok', n);
  }
  await b.close();
})();
