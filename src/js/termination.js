/* =====================================================================
   Vienošanās par līguma izbeigšanu — oficiālā Jaunsardzes centra veidlapa
   (jaunietis 18+ vai likumiskais pārstāvis). Bez logo un uzrakstiem.
   Aizpilda no kartītes un sagatavotā līguma (Nr., datums). Sagatavojot Word failu:
   kopija personas mapē, ieraksts p.terminations, līgums atzīmēts kā izbeigts (arhivēts)
   un — ja atzīmēts — persona pārvietota uz arhīvu (vecāku dati netiek dzēsti).
   Veidnes: vendor/templates/vienosanas-{jaunietis|parstavis}.docx (src/_buvesana/veidnes_vienosanas.py).
   ===================================================================== */
(function (CP) {
  'use strict';
  const U = CP.util, S = CP.state, D = CP.data, ui = CP.ui, A = CP.actions, esc = U.esc, ic = (n, f = '') => CP.ic(n, f);
  const H = () => CP.contracts.h;
  const MON_GEN = ['janvāra', 'februāra', 'marta', 'aprīļa', 'maija', 'jūnija', 'jūlija', 'augusta', 'septembra', 'oktobra', 'novembra', 'decembra'];
  const MON_LOC = ['janvārī', 'februārī', 'martā', 'aprīlī', 'maijā', 'jūnijā', 'jūlijā', 'augustā', 'septembrī', 'oktobrī', 'novembrī', 'decembrī'];
  const ymd = iso => /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || '');
  const dGen = iso => { const m = ymd(iso); return m ? `${m[1]}.gada ${+m[3]}.${MON_GEN[m[2] - 1]}` : '______.gada _____.____________________'; };
  const dLoc = iso => { const m = ymd(iso); return m ? `${m[1]}.gada ${+m[3]}.${MON_LOC[m[2] - 1]}` : '20___.gada ___._____________'; };
  /** Akuzatīva ieteikums (“ar ko?”): Anna Bērziņa → Annu Bērziņu, Jānis Kalniņš → Jāni Kalniņu. Var labot. */
  const accusative = full => String(full || '').trim().split(/\s+/).map(w => {
    const l = w.toLowerCase();
    if (/ais$/.test(l)) return w.slice(0, -3) + 'o';   // Jaunais → Jauno
    if (/ā$/.test(l)) return w.slice(0, -1) + 'o';     // Jaunā → Jauno
    if (/(is|us)$/.test(l)) return w.slice(0, -2) + (l.endsWith('is') ? 'i' : 'u');
    if (/[sš]$/.test(l)) return w.slice(0, -1) + 'u';
    if (/a$/.test(l)) return w.slice(0, -1) + 'u';
    if (/e$/.test(l)) return w.slice(0, -1) + 'i';
    return w;
  }).join(' ');
  let cur = null;   // { pid, kind, parent, cid, l_nr, l_date, l_par, l_ar, v_nr, date, place, sign, archive, left, reason, fields }

  const ageAt = (birth, iso) => { const b = ymd(birth), d = ymd(iso); if (!b) return null; if (!d) return U.age(birth); return d[1] - b[1] - ((+d[2] < +b[2] || (+d[2] === +b[2] && +d[3] < +b[3])) ? 1 : 0); };
  /** Visi personas līgumi: sagatavotie rīkā (p.contracts) + skenētie/pievienotie dokumenti “Līgums” + tikai kartītē ierakstīts Nr. */
  function contractsOf(p) {
    if (!p) return [];
    const out = (p.contracts || []).map(c => ({ ...c, src: 'tool' }));
    const nos = new Set(out.map(c => String(c.no || '').trim()).filter(Boolean));
    for (const d of (S.db.documents || []).filter(d => d.personId === p.id && d.kind === 'Līgums')) {
      const no = String(d.contractNo || '').trim();
      if (no && nos.has(no)) continue;   // rīkā sagatavotā līguma fails — jau sarakstā
      if (no) nos.add(no);
      const date = D.docDate(d), a = ageAt(p.birth, date);
      out.push({ id: 'doc:' + d.id, no, date, kind: a != null && a >= 18 ? 'jaunietis' : 'parstavis', archived: d.terminated?.date || '', src: 'doc', file: (d.path || '').split('/').pop() });
    }
    const cn = String(p.contractNo || '').trim();
    if (cn && !nos.has(cn)) out.push({ id: 'card', no: cn, date: '', kind: (U.age(p.birth) ?? 0) >= 18 ? 'jaunietis' : 'parstavis', archived: p.status === 'archived' ? 'x' : '', src: 'card' });
    return out.sort((a, b) => (!!a.archived - !!b.archived) || String(b.date || b.at || '').localeCompare(String(a.date || a.at || '')));   // spēkā esošie, jaunākais pirmais
  }
  const activeContracts = p => contractsOf(p).filter(c => !c.archived);
  const hasContract = p => activeContracts(p).length > 0;
  function fromPerson(p, cid) {
    const c = contractsOf(p).find(x => x.id === cid) || activeContracts(p)[0] || null;
    const age = U.age(p.birth), kind = c?.kind || (age != null && age >= 18 ? 'jaunietis' : 'parstavis');
    const parent = c?.params?.parent || 1;
    const fields = { ...H().personData(p, parent), ...(c?.params?.fields || {}) };
    const who = kind === 'jaunietis' ? fields.j_vards : fields.p_vards;
    return { pid: p.id, kind, parent, cid: c?.id || '', l_nr: c?.no || p.contractNo || '', l_date: c?.date || '', l_par: 'dalību Jaunsardzē', l_ar: accusative(who),
      fields, archive: true, reason: 'Līgums izbeigts ar vienošanos', months: p.retentionMonths ?? S.db.settings.retentionDefault };
  }
  A.termNew = arg => {
    const p = D.person(String(arg || '').split('|')[0]);
    const I = H().inst();
    cur = { pid: '', kind: 'parstavis', parent: 1, cid: '', l_nr: '', l_date: '', l_par: 'dalību Jaunsardzē', l_ar: '', fields: {}, archive: true, reason: 'Līgums izbeigts ar vienošanos', months: S.db.settings.retentionDefault,
      ...(p ? fromPerson(p, String(arg).split('|')[1]) : {}), v_nr: '', date: U.iso(), place: I.place || '', sign: 'same' };
    dlg().showModal(); draw();
  };
  function dlg() {
    let d = U.$('termDialog'); if (d) return d;
    d = document.createElement('dialog'); d.id = 'termDialog'; d.className = 'wide';
    d.innerHTML = `<header class="dlg-head"><h2>Vienošanās par līguma izbeigšanu</h2><button type="button" class="ghost" data-close="termDialog" aria-label="Aizvērt">✕</button></header>
      <div class="dlg-body" id="termBody"></div>
      <footer class="dlg-foot"><span class="muted small">Oficiālā Jaunsardzes centra veidlapa (bez logo). Word failu var atvērt un labot.</span><span class="grow"></span>
        <button type="button" data-close="termDialog">Aizvērt</button><button type="button" data-act="termPreview">${ic('search', '👁')} Priekšskatīt</button><button type="button" class="mainbtn" data-act="termWord">${ic('file', '📄')} Sagatavot Word failu</button></footer>`;
    document.body.appendChild(d);
    d.addEventListener('change', onChange); d.addEventListener('input', e => { if (e.target.matches('input[type=text],input:not([type]),textarea')) onChange(e, true); });
    return d;
  }
  function draw() {
    const c = cur, p = D.person(c.pid), f = c.fields, I = H().inst();
    const opt = (v, l, curV) => `<option value="${esc(v)}" ${String(v) === String(curV) ? 'selected' : ''}>${esc(l)}</option>`;
    const people = S.db.people.filter(x => x.status !== 'archived' || x.id === c.pid).sort((a, b) => U.cmp(U.sortName(a), U.sortName(b)));
    const inp = (k, l, v, w = '') => `<div class="field ${w}"><label>${l}</label><input data-tf="${k}" value="${esc(v ?? '')}"></div>`;
    const top = (k, l, v, w = '', t = '') => `<div class="field ${w}"><label>${l}</label><input data-tc="${k}" ${t ? `type="${t}"` : ''} value="${esc(v ?? '')}"></div>`;
    const cs = contractsOf(p);
    const warn = [];
    if (p && !c.l_nr) warn.push('nav norādīts izbeidzamā līguma numurs');
    if (p && !c.l_date) warn.push('nav norādīts līguma datums');
    if (c.kind === 'parstavis' && p && !H().relText(f)) warn.push('izvēlies pārstāvja statusu');
    if (!I.name || !I.parvalde || !I.nodala) warn.push('aizpildi instruktora datus (Līguma logā vai Iestatījumos)');
    U.$('termBody').innerHTML = `<div class="fieldgrid">
        <div class="field wide"><label>Persona</label><select data-tc="pid"><option value="">— izvēlies —</option>${people.map(x => opt(x.id, `${U.sortName(x)}${D.groupOf(x) ? ' · ' + D.groupOf(x) : ''}${hasContract(x) ? '' : ' (nav līguma)'}`, c.pid)).join('')}</select></div>
        ${p ? `<div class="field wide"><label>Izbeidzamais līgums</label><select data-tc="cid">${cs.map(k => opt(k.id, `Nr. ${k.no || '(bez numura)'}${k.date ? ' · ' + U.fmtDate(k.date) : ''} · ${k.src === 'doc' ? 'pievienots fails' + (k.file ? ' (' + k.file + ')' : '') : k.src === 'card' ? 'Nr. no kartītes' : 'sagatavots rīkā'}${k.archived ? ' · izbeigts/arhivēts' : ''}`, c.cid)).join('')}${opt('', 'Cits — ievadīt numuru un datumu', c.cid)}</select></div>` : ''}
        <div class="field"><label>Veids</label><select data-tc="kind">${opt('parstavis', 'Ar likumisko pārstāvi', c.kind)}${opt('jaunietis', 'Ar jaunieti (18+)', c.kind)}</select></div>
        ${top('l_nr', 'Līguma Nr.', c.l_nr)}${top('l_date', 'Līguma datums', c.l_date, '', 'date')}
        ${top('l_ar', 'Līgums noslēgts ar <small class="muted">(ar ko? — akuzatīvā)</small>', c.l_ar)}${top('l_par', 'Līgums par', c.l_par)}
        ${top('v_nr', 'Vienošanās Nr. <small class="muted">(no citas sistēmas)</small>', c.v_nr)}${top('date', 'Vienošanās datums', c.date, '', 'date')}${top('place', 'Vieta', c.place)}
        <div class="field"><label>Instruktora paraksta datums</label><select data-tc="sign">${opt('same', 'Tāds pats kā vienošanās datums', c.sign)}${opt('blank', 'Atstāt tukšu', c.sign)}</select></div>
        ${c.kind === 'parstavis' && p?.parent2Name ? `<div class="field"><label>Likumiskais pārstāvis</label><select data-tc="parent">${opt(1, p.parentName || '1. pārstāvis', c.parent)}${opt(2, p.parent2Name, c.parent)}</select></div>` : ''}
      </div>
      ${warn.length ? `<div class="notice">⚠ ${esc(warn.join('; '))}.</div>` : ''}
      ${p ? `<details class="ct-box"><summary><b>Dati vienošanās dokumentā</b> <small class="muted">— no kartītes un līguma; šeit labotais attiecas tikai uz šo dokumentu</small></summary><div class="fieldgrid">
        ${inp('j_status', 'Jaunieša statuss', f.j_status)}${inp('j_vards', 'Jaunieša vārds, uzvārds', f.j_vards)}${inp('j_pk', 'Jaunieša personas kods', f.j_pk)}
        ${inp('j_talrunis', 'Jaunieša tālrunis', f.j_talrunis)}${inp('j_epasts', 'Jaunieša e-pasts', f.j_epasts)}
        ${c.kind === 'jaunietis' ? `${inp('j_adrese_dekl', 'Deklarētā adrese', f.j_adrese_dekl, 'wide')}${inp('j_adrese_fakt', 'Faktiskā adrese (ja atšķiras)', f.j_adrese_fakt, 'wide')}` : `
        <div class="field"><label>Pārstāvja statuss</label><select data-tf="p_rel"><option value="">— izvēlies —</option>${H().REL.map(([v, l]) => opt(v, l, f.p_rel)).join('')}</select></div>
        ${f.p_rel === 'cits' ? inp('p_rel_other', 'Statuss (ieraksti)', f.p_rel_other) : ''}
        ${inp('p_vards', 'Pārstāvja vārds, uzvārds', f.p_vards)}${inp('p_pk', 'Pārstāvja personas kods', f.p_pk)}${inp('p_talrunis', 'Pārstāvja tālrunis', f.p_talrunis)}${inp('p_epasts', 'Pārstāvja e-pasts', f.p_epasts)}
        ${inp('p_adrese_dekl', 'Pārstāvja deklarētā adrese', f.p_adrese_dekl, 'wide')}${inp('p_adrese_fakt', 'Pārstāvja faktiskā adrese (ja atšķiras)', f.p_adrese_fakt, 'wide')}`}
      </div></details>
      <div class="ct-box term-arch"><label class="check"><input type="checkbox" data-tc="archive" ${c.archive ? 'checked' : ''}> <b>Izbeigt līgumu un pārvietot personu uz arhīvu</b>, kad sagatavots Word fails</label>
        ${c.archive ? `<div class="fieldgrid">${top('reason', 'Arhivēšanas iemesls', c.reason, 'wide')}${top('months', 'Glabāt (mēneši pēc izstāšanās)', c.months, '', 'number')}</div>
        <p class="small muted">Izstāšanās datums — vienošanās datums. Līgums tiek atzīmēts kā izbeigts. Arhivēšana neko nedzēš: dokumenti, ekipējums un vecāku dati paliek.${p && D.openEquipment(p).length ? ` <b class="warnc">Nav atdots ekipējums: ${esc(D.openEquipment(p).map(e => e.item).join(', '))}.</b>` : ''}</p>` : '<p class="small muted">Līgums un persona netiks mainīti — tiks tikai sagatavots dokuments.</p>'}</div>` : ''}`;
  }
  function onChange(e, typing) {
    const t = e.target, k = t.dataset.tc, kf = t.dataset.tf; if (!cur || (!k && !kf)) return;
    if (kf) { cur.fields[kf] = t.value; if (kf === 'p_rel' && !typing) draw(); if (kf === 'p_vards' && cur.kind === 'parstavis' || kf === 'j_vards' && cur.kind === 'jaunietis') { cur.l_ar = accusative(t.value); const a = dlg().querySelector('[data-tc=l_ar]'); if (a) a.value = cur.l_ar; } return; }
    if (k === 'archive') { cur.archive = t.checked; draw(); return; }
    if (k === 'pid') { const p = D.person(t.value); Object.assign(cur, p ? fromPerson(p) : { pid: '', cid: '', fields: {} }); draw(); return; }
    if (k === 'cid') { const p = D.person(cur.pid); const c = contractsOf(p).find(x => x.id === t.value); Object.assign(cur, fromPerson(p, t.value)); if (!c) { cur.cid = ''; cur.l_nr = ''; cur.l_date = ''; } draw(); return; }
    cur[k] = k === 'parent' ? Number(t.value) : t.value;
    if (k === 'parent') { const p = D.person(cur.pid); Object.assign(cur.fields, Object.fromEntries(Object.entries(H().personData(p, cur.parent)).filter(([x]) => x.startsWith('p_')))); cur.l_ar = accusative(cur.fields.p_vards); }
    if (k === 'kind') cur.l_ar = accusative(cur.kind === 'jaunietis' ? cur.fields.j_vards : cur.fields.p_vards);
    if (!typing && (k === 'kind' || k === 'parent' || k === 'sign')) draw();
  }

  function fillData() {
    const c = cur, f = c.fields, I = H().inst(), h = H(), L = s => s || '';
    const line = (v, n = 25) => v ? v : '_'.repeat(n);
    const pkFmt = pk => U.codeDigits(pk || '').length === 11 ? U.fmtCode(pk) : (pk || '');
    const digits = (pk, pre) => { const d = U.codeDigits(pk || ''); const o = {}; for (let i = 0; i < 11; i++) o[`${pre}_pk${i + 1}`] = d.length === 11 ? d[i] : ''; return o; };
    return { global: {
      v_nr: line(c.v_nr, 18), v_datums: dLoc(c.date), vieta: line(c.place, 12),
      l_nr: line(c.l_nr, 20), l_datums_gen: dGen(c.l_date), l_ar: line(c.l_ar, 35), l_par: line(c.l_par, 40),
      i_parvalde: line(I.parvalde, 4), i_nodala: line(I.nodala, 3), i_vards_gen: line(I.nameGen || h.genitive(I.name), 30), i_vards: L(I.name), i_amats: L(I.position),
      i_talrunis: line(h.phone(I.phone), 25), i_epasts: line(I.email, 26),
      i_paraksta_datums: c.sign === 'blank' ? '_____. gada ____. ________________' : (h.dateLvSp(c.date) || '_____. gada ____. ________________'),
      j_vards: L(f.j_vards), j_statuss_vards: [f.j_status, f.j_vards].filter(Boolean).join(' '), j_vards_pk: [f.j_vards, pkFmt(f.j_pk)].filter(Boolean).join(', '),
      j_adrese_dekl: L(f.j_adrese_dekl), j_adrese_fakt: L(f.j_adrese_fakt), j_talrunis: line(f.j_talrunis, c.kind === 'parstavis' ? 15 : 25), j_epasts: line(f.j_epasts, c.kind === 'parstavis' ? 21 : 26),
      p_statuss_vards: [h.relText(f), f.p_vards].filter(Boolean).join(' '), p_vards_pk: [f.p_vards, pkFmt(f.p_pk)].filter(Boolean).join(', '),
      p_adrese_dekl: L(f.p_adrese_dekl), p_adrese_fakt: L(f.p_adrese_fakt), p_talrunis: line(f.p_talrunis, 25), p_epasts: line(f.p_epasts, 26),
      ...digits(f.j_pk, 'j'), ...digits(f.p_pk, 'p')
    }, rows: [], staff: [], blankRows: 0, staffBlank: 0 };
  }
  async function build() {
    const r = await fetch(CP.VENDOR + `templates/vienosanas-${cur.kind}.docx?v=${CP.VERSION}`, { cache: 'no-cache' });
    if (!r.ok) throw Error('veidne nav ielādējama (' + r.status + ')');
    return CP.docxFill.fill(await r.arrayBuffer(), fillData());
  }
  const fileName = () => `Vienošanās par līguma izbeigšanu ${cur.l_nr ? cur.l_nr.replace(/[\\/:*?"<>|]/g, '_') + ' ' : ''}${U.full(D.person(cur.pid))} ${cur.date || U.iso()}.docx`.replace(/\s+/g, ' ');
  function ready() {
    if (!cur?.pid) { ui.toast('Izvēlies personu', 'warn'); return false; }
    if (cur.kind === 'parstavis' && !H().relText(cur.fields)) { ui.toast('Izvēlies likumiskā pārstāvja statusu (atver “Dati vienošanās dokumentā”).', 'warn', 8000); return false; }
    return true;
  }
  A.termPreview = async () => {
    if (!ready()) return;
    try { await CP.printDocx(await build(), fileName()); } catch (e) { console.error(e); ui.toast('Priekšskatījumu neizdevās sagatavot: ' + e.message, 'err', 10000); }
  };
  A.termWord = async () => {
    if (!ready()) return;
    const p = D.person(cur.pid);
    if (cur.archive && !confirm(`Sagatavot vienošanos, atzīmēt līgumu ${cur.l_nr ? 'Nr. ' + cur.l_nr + ' ' : ''}kā izbeigtu un pārvietot ${U.full(p)} uz arhīvu?\n\nArhivēšana neko nedzēš — dokumenti, ekipējums un vecāku dati paliek; personu var atjaunot.`)) return;
    try {
      const blob = await build(), name = fileName();
      U.download(blob, name);
      let path = '';
      if (S.root) path = await CP.store.saveFile(CP.store.yearPersonDir(p), name, blob);
      const rec = { id: U.uid(), no: cur.v_nr || '', date: cur.date, kind: cur.kind, contractId: cur.cid || '', contractNo: cur.l_nr || '', contractDate: cur.l_date || '', path, at: U.now(),
        params: { ...Object.fromEntries(['kind', 'parent', 'l_nr', 'l_date', 'l_par', 'l_ar', 'v_nr', 'date', 'place', 'sign'].map(k => [k, cur[k]])), fields: { ...cur.fields } } };
      (p.terminations = p.terminations || []).push(rec);
      D.audit(p.id, 'update', ['Sagatavota vienošanās par līguma izbeigšanu' + (cur.l_nr ? ' (līgums Nr. ' + cur.l_nr + ')' : '')]);
      if (cur.archive) {
        const term = { date: cur.date, by: rec.id };
        // rīkā sagatavotie līgumi ar šo numuru (vai izvēlētais)
        for (const k of (p.contracts || []).filter(k => !k.archived && (k.id === cur.cid || (cur.l_nr && k.no === cur.l_nr)))) { k.archived = cur.date; k.terminated = term; }
        // pievienotie (skenētie) līguma faili — atzīmē dokumentā; fails netiek mainīts
        for (const d of (S.db.documents || []).filter(d => d.personId === p.id && d.kind === 'Līgums' && !d.terminated && ('doc:' + d.id === cur.cid || (cur.l_nr && String(d.contractNo || '').trim() === cur.l_nr)))) d.terminated = term;
        rec.archived = true;
        if (p.status !== 'archived') CP.people.archivePerson(p, { left: cur.date, reason: cur.reason || 'Līgums izbeigts ar vienošanos', months: cur.months });
      }
      U.$('termDialog').close();
      CP.store.changed();
      ui.toast(cur.archive ? `Vienošanās sagatavota. Līgums izbeigts, ${U.full(p)} pārvietots uz arhīvu.` : 'Vienošanās sagatavota un saglabāta personas mapē.', 'ok', 9000);
    } catch (e) { console.error(e); ui.toast('Vienošanos neizdevās sagatavot: ' + e.message, 'err', 10000); }
  };
  const findT = arg => { const [pid, id] = String(arg).split('|'), p = D.person(pid); return { p, t: (p?.terminations || []).find(x => x.id === id) }; };
  A.termView = async arg => {
    const { t } = findT(arg); if (!t?.path) return ui.toast('Fails nav saglabāts datu mapē', 'warn');
    try { const h = await CP.store.handleFor(t.path, 'main'); if (!h) return ui.toast('Fails personas mapē nav atrasts: ' + t.path, 'warn', 8000); await CP.printDocx(await h.getFile(), t.path.split('/').pop()); }
    catch (e) { ui.toast('Neizdevās atvērt: ' + e.message, 'err', 9000); }
  };
  A.termOpen = async arg => {
    const { t } = findT(arg); if (!t?.path) return;
    const h = await CP.store.handleFor(t.path, 'main'); if (!h) return ui.toast('Fails personas mapē nav atrasts: ' + t.path, 'warn', 8000);
    U.download(await h.getFile(), t.path.split('/').pop());
  };
  A.termDel = arg => {
    const { p, t } = findT(arg); if (!t || !confirm('Noņemt vienošanās ierakstu no saraksta?\n\nWord fails personas mapē paliek. Līguma un personas statuss netiek mainīts.')) return;
    p.terminations = p.terminations.filter(x => x.id !== t.id); D.audit(p.id, 'update', ['Noņemts vienošanās ieraksts']); CP.store.changed();
  };
  CP.termination = {
    accusative, contractsOf, hasContract,
    /** Rindas personas kartītes kartītē “Līgums” */
    personRows: p => (p.terminations || []).slice().sort((a, b) => String(b.at).localeCompare(String(a.at))).map(t => `<div class="row"><div class="grow small">Vienošanās par izbeigšanu · ${esc(U.fmtDate(t.date))}${t.contractNo ? ' · līgums Nr. ' + esc(t.contractNo) : ''}</div>${t.path ? `<button class="sm ghost" data-act="termView" data-arg="${p.id}|${t.id}">Skatīt</button>` : ''}</div>`).join(''),
    /** Ieraksti lapai “Veidlapas” */
    listItems: () => { const out = []; for (const p of S.db.people || []) for (const t of p.terminations || []) out.push({ kind: 'term', id: t.id, date: String(t.date || t.at || '').slice(0, 10), title: `Vienošanās par līguma izbeigšanu${t.contractNo ? ' Nr. ' + t.contractNo : ''}`, p, t, hay: U.norm([U.full(p), U.sortName(p), t.no, t.contractNo, D.groupOf(p), 'vienošanās izbeigšana'].join(' ')) }); return out; },
    row: x => { const { p, t } = x; return `<div class="row ev-row"><span class="feat-ic">${ic('file')}</span><div class="grow"><b>${esc(x.title)}</b> <span class="tag">Izbeigšana</span>
      <div class="small muted"><a href="#" data-person="${p.id}">${esc(U.full(p))}</a> · ${esc(U.fmtDate(x.date))} · ${t.kind === 'jaunietis' ? 'ar jaunieti' : 'ar likumisko pārstāvi'}${t.no ? ' · vienošanās Nr. ' + esc(t.no) : ''}${t.archived ? ' · persona arhivēta' : ''}</div></div>
      ${t.path ? `<button class="sm" data-act="termView" data-arg="${p.id}|${t.id}">${ic('file', '📄')} Skatīt / drukāt</button><button class="sm ghost" data-act="termOpen" data-arg="${p.id}|${t.id}" title="Lejupielādēt Word failu">${ic('download', '⬇')} Word</button>` : ''}
      <button class="sm ghost danger" data-act="termDel" data-arg="${p.id}|${t.id}" title="Noņemt no saraksta">✕</button></div>`; }
  };
})(window.CP);
