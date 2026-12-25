/* GameOnn!! admin portal */
(function () {
  'use strict';
  const U = GOP.ui, S = GOP.store, E = GOP.engine, CFG = window.GOP_CONFIG || {};
  const { $, $$, esc } = U;
  const SP = { football: { label: 'Football', kind: 'football' }, ps: { label: 'Pickleball Singles', kind: 'pickle' }, pd: { label: 'Pickleball Doubles', kind: 'pickle' } };
  const num = v => typeof v === 'number';
  let master = [], docs = { football: null, ps: null, pd: null }, R = {}, passes = [], gate = [];
  let view = 'dash', tab = { football: 'matches', ps: 'matches', pd: 'matches' }, entryFilter = 'all', subs = [], cam = null, user = null, lastVerdict = null;

  const ready = S.init('../shared/').catch(e => e);
  U.loader(async () => { const r = await ready; if (r instanceof Error) { showLogin(); $('#lmsg').textContent = 'Could not connect to the database: ' + r.message; return; } start(); });
  const mm = U.bindModal('mm'), em = U.bindModal('em'), gm = U.bindModal('gm');

  /* ---------- auth ---------- */
  function showLogin() { $('#v-login').hidden = false; $('#app').hidden = true; if (S.mode === 'demo') { const d = $('#ldemo'); d.hidden = false; d.innerHTML = 'DEMO MODE · data stays in this browser.<br>Sign in with <b class="lime">admin</b> / <b class="lime">gameonn2026</b>.'; } setTimeout(() => $('#aid').focus(), 200); }
  function start() {
    S.admin.onChange(u => { user = u; if (!u) { teardown(); showLogin(); return; } $('#v-login').hidden = true; $('#app').hidden = false; $('#who').textContent = 'Signed in as ' + u.id; $('#modeChip').textContent = S.mode === 'demo' ? 'demo data' : 'live'; $('#modeChip').className = 'chip ' + (S.mode === 'demo' ? 'pink' : 'lime'); subscribe(); render(); });
  }
  $('#lf').addEventListener('submit', async e => { e.preventDefault(); const b = $('#lbtn'); $('#lmsg').textContent = ''; b.disabled = true; try { await S.admin.signIn($('#aid').value, $('#apw').value); } catch (err) { $('#lmsg').textContent = err.message; } b.disabled = false; });
  $('#out').addEventListener('click', () => S.admin.signOut());
  function teardown() { subs.forEach(f => f && f()); subs = []; stopCam(); }
  function subscribe() {
    teardown(); let t;
    const kick = () => { clearTimeout(t); t = setTimeout(() => { resolve(); render(); }, 60); };
    subs.push(S.watchMaster(l => { master = l || []; kick(); }));
    ['football', 'ps', 'pd'].forEach(k => subs.push(S.watchTournamentDoc(k, d => { docs[k] = d; kick(); })));
    subs.push(S.watchPasses(l => { passes = l || []; if (view === 'gate') renderGateList(); else kick(); }));
    subs.push(S.watchGate(l => { gate = (l || []).sort((a, b) => b.at - a.at); if (view === 'gate') renderGateList(); }));
  }
  function resolve() { R = {}; if (docs.football) R.football = E.footballResolve(docs.football); ['ps', 'pd'].forEach(k => { if (docs[k]) R[k] = E.pickleResolve(docs[k]); }); }

  /* ---------- nav ---------- */
  $('#nav').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; if (view === 'gate' && b.dataset.v !== 'gate') stopCam(); view = b.dataset.v; render(); window.scrollTo(0, 0); });
  function render() {
    if (!user) return; $$('#nav button').forEach(b => b.classList.toggle('on', b.dataset.v === view));
    if (view === 'gate' && $('#gateWrap')) { renderGateList(); return; }
    const v = $('#view'); const f = { dash: vDash, football: () => vSport('football'), ps: () => vSport('ps'), pd: () => vSport('pd'), entries: vEntries, gate: vGate, settings: vSettings }[view];
    v.innerHTML = f(); if (view === 'gate') { bindGate(); renderGateList(); }
  }
  const ph = (t, acts) => `<div class="ph"><h2>${t}</h2><div class="acts">${acts || ''}</div></div>`;
  const nameOf = (k, id) => { const t = (docs[k] && docs[k].teams || []).find(x => x.id === id); return t ? t.name : ''; };

  /* ---------- dashboard ---------- */
  function vDash() {
    const total = passes.length, admitted = passes.filter(p => p.used).length;
    const card = k => { const r = R[k]; if (!r || !r.matches.length) return `<div class="card"><h4>${SP[k].label}</h4><p class="mute">No fixtures yet.</p><button class="btn btn-ghost btn-sm" style="margin-top:12px" data-go="${k}">Open</button></div>`; const fin = r.matches.filter(E.isFinal).length, tot = r.matches.length; const live = r.matches.filter(m => m.status === 'live'); const nx = r.matches.filter(m => !E.isFinal(m) && m.status !== 'live' && m.ta && m.tb).sort((a, b) => (a.time || '9').localeCompare(b.time || '9'))[0];
      return `<div class="card"><h4>${SP[k].label}</h4><div class="bar"><i style="width:${Math.round(fin / tot * 100)}%"></i></div><p class="mute" style="font-size:.84rem">${fin} of ${tot} matches complete</p>${r.champion ? `<p style="margin-top:10px"><span class="chip pink">Champion</span> <b>${esc(r.byId[r.champion].name)}</b></p>` : ''}${live.map(m => `<p style="margin-top:10px"><span class="live-dot"></span> Live: ${esc(nm(r, m.ta))} ${m.sa ?? 0}–${m.sb ?? 0} ${esc(nm(r, m.tb))}</p>`).join('')}${nx ? `<p class="mute" style="margin-top:10px;font-size:.86rem">Next: ${esc(nm(r, nx.ta))} vs ${esc(nm(r, nx.tb))}<br>${esc(E.fmtTime(nx.time))}${nx.court ? ' · ' + esc(nx.court) : ''}</p>` : ''}<button class="btn btn-ghost btn-sm" style="margin-top:12px" data-go="${k}">Open</button></div>`; };
    return ph('Dash<span>board</span>') + 
      (!master.length ? `<div class="info" style="border-color:var(--pink)"><b>No event data yet.</b> Load the file <span class="mono">real-data.json</span> (from your private credentials folder) once to load every team, access code, QR pass and fixture. <label class="btn btn-lime btn-sm" style="cursor:pointer;margin-left:8px">Import event data<input type="file" accept=".json" hidden id="restoreF"></label></div>` : '') +
      (S.mode === 'demo' ? `<div class="info"><b>Demo mode.</b> Everything you do here is stored in this browser only. Connect Firebase in <span class="mono">shared/js/config.js</span> to go live (see README).</div>` : '') +
      `<div class="grid g4"><div class="tile"><b>${master.filter(e => e.sport === 'football').length}</b><span>Football teams</span></div><div class="tile"><b>${master.filter(e => e.sport === 'ps').length}</b><span>Singles entries</span></div><div class="tile"><b>${master.filter(e => e.sport === 'pd').length}</b><span>Doubles teams</span></div><div class="tile p"><b>${admitted}<small style="font-size:1.2rem;color:var(--mute)"> / ${total}</small></b><span>Players admitted at the gate</span></div></div>
      <div class="sec">Tournaments</div><div class="grid g3">${['football', 'ps', 'pd'].map(card).join('')}</div>
      <div class="sec">Quick actions</div><div class="acts" style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-lime btn-sm" data-go="gate">Open gate scanner</button><button class="btn btn-ghost btn-sm" data-go="entries">Teams &amp; players</button><button class="btn btn-ghost btn-sm" data-act="printAll">Print all passes</button></div>`;
  }
  const nm = (r, id) => (id && r.byId[id] ? r.byId[id].name : 'TBD');

  /* ---------- sport views ---------- */
  function vSport(k) {
    const d = docs[k], r = R[k], kind = SP[k].kind; const tabs = kind === 'football' ? [['matches', 'Matches'], ['table', 'Points table'], ['bracket', 'Knockout bracket'], ['setup', 'Setup']] : [['matches', 'Matches'], ['table', 'Standings'], ['setup', 'Setup']];
    let h = ph(`${SP[k].label.split(' ')[0]} <span>${SP[k].label.split(' ').slice(1).join(' ') || 'tournament'}</span>`, r && r.champion ? `<span class="chip pink">Champion: ${esc(r.byId[r.champion].name)}</span>` : '');
    if (!d || !d.teams.length) return h + `<div class="empty">No ${SP[k].label.toLowerCase()} entries yet. Add them in <a href="#" data-go="entries" class="lime">Teams &amp; players</a>.</div>`;
    h += `<div class="tabs" data-k="${k}">${tabs.map(([id, l]) => `<button data-tab="${id}" class="${tab[k] === id ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    if (!d.matches.length && tab[k] !== 'setup') return h + `<div class="empty">No fixtures generated yet.<br><br><button class="btn btn-lime btn-sm" data-tab="setup" data-k2="${k}">Go to Setup</button></div>`;
    const t = tab[k]; if (t === 'matches') h += sMatches(k, r); else if (t === 'table') h += sTable(k, r); else if (t === 'bracket') h += sBracket(k, r); else h += sSetup(k, d, r);
    return h;
  }
  function mc(k, r, m, big) {
    const A = m.ta ? r.byId[m.ta] : null, B = m.tb ? r.byId[m.tb] : null; const fin = E.isFinal(m), live = m.status === 'live';
    const row = (t, lbl, sc, w) => `<div class="mc-t ${w ? 'w' : ''} ${t ? '' : 'tbd'}"><span>${t ? esc(t.name) : esc(lbl || 'TBD')}</span><b>${(fin || live) && num(sc) ? sc : '–'}</b></div>`;
    const st = m.status === 'final' ? 'Final' : live ? 'Live' : 'Scheduled';
    const pens = fin && m.sa === m.sb && num(m.pa) ? ` · pens ${m.pa}-${m.pb}` : '';
    return `<button class="mc s-${m.status} ${big ? 'big' : ''}" data-m="${k}:${m.id}"><div class="mc-h"><span>${m.id}${m.group ? ' · Group ' + m.group : ''}${m.round ? ' · R' + m.round : ''}</span><span class="st">${st}</span></div>${row(A, m.la, m.sa, m.winner && m.winner === m.ta)}${row(B, m.lb, m.sb, m.winner && m.winner === m.tb)}<div class="mc-f">${esc(E.when(m))}${m.court ? ' · ' + esc(m.court) : ''}${pens}</div></button>`;
  }
  function sMatches(k, r) {
    const ms = r.matches; let h = '';
    if (k === 'football') {
      Object.keys(r.groups).sort().forEach(g => { h += `<div class="sec">Group ${g}<small>${r.groups[g].map(x => esc(x.name)).join(' · ')}</small></div><div class="mcs">${ms.filter(m => m.stage === 'group' && m.group === g).sort((a, b) => a.round - b.round).map(m => mc(k, r, m)).join('')}</div>`; });
      h += `<div class="sec">Knockout stage<small>${r.groupDone ? 'seeds are set' : 'unlocks when all group matches are final'}</small></div><div class="mcs">${ms.filter(m => m.stage !== 'group').map(m => mc(k, r, m)).join('')}</div>`;
    } else h += `<div class="sec">Round robin<small>league fixtures · first to 11</small></div><div class="mcs">${ms.filter(m => m.stage === 'rr').map(m => mc(k, r, m)).join('')}</div><div class="sec">Final<small>${r.rrDone ? 'top 2 are set' : 'unlocks when all round-robin matches are final'}</small></div><div class="mcs">${ms.filter(m => m.stage === 'final').map(m => mc(k, r, m)).join('')}</div>`;
    return h;
  }
  function sTable(k, r) {
    if (k === 'football') {
      const head = '<thead><tr><th>#</th><th class="l">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th></tr></thead>';
      const rows = (a, f) => a.map(x => `<tr class="${f ? f(x) : ''}"><td>${f ? x.rank : x.gpos}</td><td class="team">${esc(x.name)}${x.tied ? ' <span class="chip pink">tied</span>' : ''}</td><td>${x.p}</td><td>${x.w}</td><td>${x.d}</td><td>${x.l}</td><td>${x.gf}</td><td>${x.ga}</td><td>${x.gd > 0 ? '+' : ''}${x.gd}</td><td class="pts">${x.pts}</td></tr>`).join('');
      const tie = r.groupDone && !Object.keys(docs.football.seedOverride || {}).length && r.overall.some(x => x.rank <= 7 && x.otied);
      return (tie ? `<div class="warn"><b>Exact tie near the cut-off.</b> Some teams are level on points, goal difference and goals scored. Decide the order yourself in Setup &gt; Seed overrides.</div>` : '') + `<div class="grid g2">${Object.keys(r.groups).sort().map(g => `<div><div class="sec" style="margin-top:0">Group ${g}</div><div class="tbl-wrap"><table class="tbl">${head}<tbody>${rows(r.groups[g])}</tbody></table></div></div>`).join('')}</div><div class="sec">Overall ranking<small>top 2 to semi-finals · 3rd to 6th to knockout</small></div><div class="tbl-wrap"><table class="tbl">${head}<tbody>${rows(r.overall, x => (x.rank <= 2 ? 'q1' : x.rank <= 6 ? 'q2' : ''))}</tbody></table></div>`;
    }
    const idx = {}; r.rrMatches.forEach(m => { idx[m.ta + '|' + m.tb] = [m, 'a']; idx[m.tb + '|' + m.ta] = [m, 'b']; });
    const cell = (a, b) => { if (a === b) return '<td class="x"></td>'; const [m, side] = idx[a + '|' + b] || []; if (!m) return '<td></td>'; if (!E.isFinal(m)) return `<td data-m="${k}:${m.id}" style="cursor:pointer;color:var(--mute);font-size:.8rem">vs</td>`; const mine = side === 'a' ? m.sa : m.sb, th = side === 'a' ? m.sb : m.sa; return `<td class="${mine > th ? 'W' : 'L'}" data-m="${k}:${m.id}" style="cursor:pointer">${mine}–${th}</td>`; };
    const tie = r.rrDone && !Object.keys(docs[k].seedOverride || {}).length && r.table.some(x => x.rank <= 3 && x.tied);
    return (tie ? `<div class="warn"><b>Exact tie for a final spot.</b> Decide the order in Setup &gt; Seed overrides.</div>` : '') + `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th class="l">${k === 'pd' ? 'Team' : 'Player'}</th><th>P</th><th>W</th><th>L</th><th>PF</th><th>PA</th><th>+/-</th></tr></thead><tbody>${r.table.map(x => `<tr class="${x.rank <= 2 ? 'q2' : ''}"><td>${x.rank}</td><td class="team">${esc(x.name)}${x.tied ? ' <span class="chip pink">tied</span>' : ''}</td><td>${x.p}</td><td class="pts">${x.w}</td><td>${x.l}</td><td>${x.pf}</td><td>${x.pa}</td><td>${x.pd > 0 ? '+' : ''}${x.pd}</td></tr>`).join('')}</tbody></table></div>
      <div class="sec">Results matrix<small>read across: row vs column</small></div><div class="tbl-wrap" style="padding:10px"><table class="mat"><tr><th></th>${r.table.map(x => `<th>${esc(x.name)}</th>`).join('')}</tr>${r.table.map(a => `<tr><th style="text-align:right">${esc(a.name)}</th>${r.table.map(b => cell(a.id, b.id)).join('')}</tr>`).join('')}</table></div>`;
  }
  function sBracket(k, r) {
    const g = id => r.mById[id]; const seeds = [1, 2].map(n => r.seeds[n]);
    return `<div class="byes">${[1, 2].map((n, i) => `<span class="chip lime">Seed ${n} · direct to semi-final${seeds[i] ? ': ' + esc(r.byId[seeds[i]].name) : ''}</span>`).join('')}</div>${!r.groupDone ? '<div class="info">Seeds are filled in automatically once every group match is final. You can also set them by hand in Setup.</div>' : ''}
      <div class="bracket"><div class="bcol"><h5>Knockout round</h5>${mc(k, r, g('QF1'), 1)}${mc(k, r, g('QF2'), 1)}</div><div class="bcol"><h5>Semi-finals</h5>${mc(k, r, g('SF1'), 1)}${mc(k, r, g('SF2'), 1)}</div><div class="bcol"><h5>Final</h5>${mc(k, r, g('F'), 1)}${r.champion ? `<div class="card" style="text-align:center;border-color:var(--pink)"><span class="chip pink">Champion</span><h4 style="margin:10px 0 0;font-size:2.4rem;color:var(--lime)">${esc(r.byId[r.champion].name)}</h4></div>` : ''}</div></div>`;
  }
  function sSetup(k, d, r) {
    const set = Object.assign(E.defaultSettings(k === 'football' ? 'football' : 'pickle'), d.settings || {}); const f = k === 'football';
    let h = '';
    if (f) { const cnt = {}; d.teams.forEach(t => { if (t.group) cnt[t.group] = (cnt[t.group] || 0) + 1; }); const bad = !['A', 'B', 'C'].every(g => cnt[g] === 4);
      h += `<div class="sec" style="margin-top:0">1 · Groups<small>3 groups of 4</small></div>${bad ? '<div class="warn">Each of groups A, B and C needs exactly 4 teams.</div>' : ''}<div class="team-assign">${d.teams.map(t => `<div><span>${esc(t.name)}</span><select class="inp" data-grp="${t.id}"><option value="">–</option>${['A', 'B', 'C'].map(g => `<option ${t.group === g ? 'selected' : ''}>${g}</option>`).join('')}</select></div>`).join('')}</div>`; }
    h += `<div class="sec">${f ? '2' : '1'} · Schedule<small>used by Generate and Re-time</small></div><div class="card"><div class="fgrid"><div class="row three"><div class="fld"><label>Day 1 date</label><input type="date" id="sd1" value="${set.day1}"></div><div class="fld"><label>Day 1 first match</label><input type="time" id="ss1" value="${set.start1}"></div><div class="fld"><label>Minutes per slot</label><input type="number" id="sslot" min="5" max="90" value="${set.slot}"></div></div><div class="row three"><div class="fld"><label>Day 2 date</label><input type="date" id="sd2" value="${set.day2}"></div><div class="fld"><label>Day 2 first match</label><input type="time" id="ss2" value="${set.start2}"></div><div class="fld"><label>${f ? 'Pitches' : 'Courts'} (comma separated)</label><input id="scourts" value="${esc(set.courts.join(', '))}"></div></div></div></div>
    <div class="acts" style="display:flex;flex-wrap:wrap;gap:8px;margin-top:14px"><button class="btn btn-ghost btn-sm" data-act="saveSet" data-k="${k}">Save schedule settings</button><button class="btn btn-ghost btn-sm" data-act="retime" data-k="${k}">Re-time all matches</button><button class="btn btn-red btn-sm" data-act="gen" data-k="${k}">${d.matches.length ? 'Regenerate fixtures (erases results)' : 'Generate fixtures'}</button></div>`;
    const n = f ? 6 : 2; const opts = sel => `<option value="">Automatic</option>${d.teams.map(t => `<option value="${t.id}" ${sel === t.id ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}`;
    h += `<div class="sec">${f ? '3' : '2'} · Seed overrides<small>only to break an exact tie</small></div><div class="card"><p class="mute" style="font-size:.88rem;margin-bottom:12px">Seeds are normally worked out from the table. Pick a team here to force a seed.</p><div class="grid g3">${Array.from({ length: n }, (_, i) => `<div class="fld"><label>${f ? 'Seed' : 'Finalist'} ${i + 1}</label><select data-seed="${i + 1}">${opts((d.seedOverride || {})[i + 1])}</select></div>`).join('')}</div><button class="btn btn-ghost btn-sm" style="margin-top:14px" data-act="saveSeeds" data-k="${k}">Save seeds</button></div>`;
    return h;
  }

  /* ---------- main click delegation ---------- */
  $('#view').addEventListener('click', e => {
    const go = e.target.closest('[data-go]'); if (go) { e.preventDefault(); view = go.dataset.go; render(); window.scrollTo(0, 0); return; }
    const tb = e.target.closest('[data-tab]'); if (tb) { const k = tb.dataset.k2 || tb.parentElement.dataset.k; tab[k] = tb.dataset.tab; render(); return; }
    const m = e.target.closest('[data-m]'); if (m) { const [k, id] = m.dataset.m.split(':'); openMatch(k, id); return; }
    const a = e.target.closest('[data-act]'); if (a) act(a);
    if (e.target.id === 'loadPh') loadPlaceholders();
  });
  $('#view').addEventListener('change', async e => { if (e.target.dataset.grp) { const id = e.target.dataset.grp; await save('football', d => { d.teams.find(t => t.id === id).group = e.target.value; }); } });

  async function save(k, fn) { const d = JSON.parse(JSON.stringify(docs[k])); fn(d); await S.saveTournament(k, d); }
  const val = id => ($('#' + id) || {}).value;
  function readSettings() { return { day1: val('sd1'), start1: val('ss1'), day2: val('sd2'), start2: val('ss2'), slot: Math.max(5, parseInt(val('sslot'), 10) || 25), courts: String(val('scourts') || '').split(',').map(s => s.trim()).filter(Boolean) }; }
  async function act(a) {
    const k = a.dataset.k, what = a.dataset.act;
    try {
      if (what === 'saveSet') { const s = readSettings(); await save(k, d => { d.settings = s; }); U.toast('Schedule settings saved'); }
      else if (what === 'retime') { const s = readSettings(); await save(k, d => { d.settings = s; d.matches = E.autoSchedule(k === 'football' ? 'football' : 'pickle', d.matches, s); }); U.toast('All match times updated'); }
      else if (what === 'gen') {
        const d = docs[k]; if (k === 'football') { const c = {}; d.teams.forEach(t => { if (t.group) c[t.group] = (c[t.group] || 0) + 1; }); if (!['A', 'B', 'C'].every(g => c[g] === 4)) { U.toast('Put exactly 4 teams in each of groups A, B and C first', true); return; } } else if (d.teams.length !== 4) { U.toast('This format needs exactly 4 entries (you have ' + d.teams.length + ')', true); return; }
        if (d.matches.length && !(await U.confirm('Regenerate fixtures?', 'All scores and times for this tournament will be erased and rebuilt.', 'Regenerate', true))) return;
        const s = readSettings(); const dd = JSON.parse(JSON.stringify(d)); dd.settings = s; dd.seedOverride = {}; dd.matches = E.autoSchedule(k === 'football' ? 'football' : 'pickle', k === 'football' ? E.footballFixtures(dd.teams) : E.pickleFixtures(dd.teams), s); await S.saveTournament(k, dd); tab[k] = 'matches'; U.toast('Fixtures generated');
      }
      else if (what === 'saveSeeds') { const ov = {}; $$('[data-seed]').forEach(s => { if (s.value) ov[s.dataset.seed] = s.value; }); if (new Set(Object.values(ov)).size !== Object.values(ov).length) { U.toast('A team can only hold one seed', true); return; } await save(k, d => { d.seedOverride = ov; }); U.toast('Seeds saved'); }
      else if (what === 'printAll') printPasses(master);
    } catch (err) { U.toast(err.message || 'Something went wrong', true); }
  }

  /* ---------- match editor ---------- */
  function openMatch(k, id) {
    const r = R[k], m = r.mById[id], raw = docs[k].matches.find(x => x.id === id); const kind = SP[k].kind; const ko = !(m.stage === 'group' || m.stage === 'rr');
    const A = m.ta && r.byId[m.ta], B = m.tb && r.byId[m.tb]; const ready = A && B; const f = kind === 'football';
    $('#mmE').textContent = `${SP[k].label} · ${m.id}`; $('#mmT').textContent = `${A ? A.name : (m.la || 'TBD')} vs ${B ? B.name : (m.lb || 'TBD')}`;
    $('#mmB').innerHTML = `${ready ? '' : '<div class="warn">The teams for this match are not decided yet, so scores cannot be entered. You can still set the time and court.</div>'}
      <div class="sc-in"><span class="tm">${esc(A ? A.name : m.la || 'TBD')}</span><div class="box2"><input class="inp" id="mA" type="number" min="0" max="99" inputmode="numeric" value="${num(raw.sa) ? raw.sa : ''}" ${ready ? '' : 'disabled'}><span class="mute">–</span><input class="inp" id="mB" type="number" min="0" max="99" inputmode="numeric" value="${num(raw.sb) ? raw.sb : ''}" ${ready ? '' : 'disabled'}></div><span class="tm r">${esc(B ? B.name : m.lb || 'TBD')}</span></div>
      ${f && ko ? `<div class="fld" style="margin-bottom:14px"><label>Penalty shoot-out score (only if the match was drawn)</label><div class="row two"><input id="pA" type="number" min="0" placeholder="${esc(A ? A.name : '')}" value="${num(raw.pa) ? raw.pa : ''}" ${ready ? '' : 'disabled'}><input id="pB" type="number" min="0" placeholder="${esc(B ? B.name : '')}" value="${num(raw.pb) ? raw.pb : ''}" ${ready ? '' : 'disabled'}></div></div>` : ''}
      <div class="row three"><div class="fld"><label>Status</label><select id="mS" ${ready ? '' : 'disabled'}><option value="scheduled" ${raw.status === 'scheduled' ? 'selected' : ''}>Scheduled</option><option value="live" ${raw.status === 'live' ? 'selected' : ''}>Live now</option><option value="final" ${raw.status === 'final' ? 'selected' : ''}>Full time (counts)</option></select></div><div class="fld"><label>Date &amp; time (IST)</label><input type="datetime-local" id="mT" value="${esc(raw.time || '')}"></div><div class="fld"><label>${f ? 'Pitch' : 'Court'}</label><input id="mC" value="${esc(raw.court || '')}"></div></div>
      ${kind === 'pickle' ? '<p class="mute" style="font-size:.82rem;margin-top:12px">Matches are played to 11 points. The higher score wins.</p>' : ''}
      <p class="form-status" id="mErr"></p>
      <div class="acts"><button class="btn btn-ghost btn-sm" id="mClear" ${ready ? '' : 'disabled'}>Clear result</button><button class="btn btn-lime" id="mSave">Save match</button></div>`;
    mm.open();
    const write = async patch => { await save(k, d => { Object.assign(d.matches.find(x => x.id === id), patch); }); mm.close(); U.toast('Saved'); };
    $('#mClear').onclick = () => write({ status: 'scheduled', sa: null, sb: null, pa: null, pb: null });
    $('#mSave').onclick = async () => {
      const err = t => { $('#mErr').textContent = t; }; err('');
      const patch = { time: $('#mT').value || '', court: $('#mC').value.trim() };
      if (ready) {
        const st = $('#mS').value; const a = $('#mA').value === '' ? null : parseInt($('#mA').value, 10), b = $('#mB').value === '' ? null : parseInt($('#mB').value, 10);
        if (st !== 'scheduled' && (a == null || b == null || a < 0 || b < 0)) return err('Enter both scores.');
        if (st === 'final') {
          if (kind === 'pickle' && a === b) return err('A pickleball match cannot end level. The higher score wins.');
          if (kind === 'pickle' && Math.max(a, b) < 11 && !(await U.confirm('Winner is below 11', 'Matches are played to 11 points. Save this result anyway?', 'Save anyway'))) return;
          if (f && ko && a === b) { const pa = $('#pA').value === '' ? null : parseInt($('#pA').value, 10), pb = $('#pB').value === '' ? null : parseInt($('#pB').value, 10); if (pa == null || pb == null || pa === pb) return err('A drawn knockout match needs a penalty shoot-out result with a winner.'); patch.pa = pa; patch.pb = pb; } else { patch.pa = null; patch.pb = null; }
        }
        patch.status = st; patch.sa = st === 'scheduled' ? null : a; patch.sb = st === 'scheduled' ? null : b;
      }
      try { await write(patch); } catch (e) { err(e.message); }
    };
  }

  /* ---------- teams & players ---------- */
  function vEntries() {
    const list = master.filter(e => entryFilter === 'all' || e.sport === entryFilter);
    const tabs = [['all', 'All'], ['football', 'Football'], ['ps', 'Singles'], ['pd', 'Doubles']];
    return ph('Teams &amp; <span>players</span>', `<button class="btn btn-lime btn-sm" data-act2="new">+ Add entry</button><button class="btn btn-ghost btn-sm" data-act2="import">Import CSV</button><button class="btn btn-ghost btn-sm" data-act2="printAll">Print passes</button>`) +
      `<div class="tabs" id="eTabs">${tabs.map(([id, l]) => `<button data-ef="${id}" class="${entryFilter === id ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="info">Anything you change here updates the player portal straight away. Players are matched across sports by enrollment number, so someone in football and pickleball sees both.</div>
      ${list.length ? `<div class="tbl-wrap"><table class="tbl l"><thead><tr><th>ID</th><th>Name</th><th>Sport</th><th>Players</th><th>Links</th><th>Devices</th><th></th></tr></thead><tbody>${list.map(e => { const dev = devCount(e); return `<tr><td class="mono lime">${esc(e.id)}</td><td class="team">${esc(e.name)}<small class="mute" style="display:block;font-weight:400">${esc(e.members.map(m => m.name).join(', '))}</small></td><td>${esc(SP[e.sport].label)}</td><td>${e.members.length}</td><td>${JSON.parse(e._links || '[]').map(l => `<span class="chip pink">${esc(l.id)}</span>`).join(' ') || '–'}</td><td>${dev}</td><td style="white-space:nowrap"><button class="btn btn-ghost btn-sm" data-edit="${e.id}">Edit</button><button class="btn btn-ghost btn-sm" data-print="${e.id}">Pass</button></td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty">No entries here yet.</div>'}`;
  }
  const devices = {}; // filled lazily
  function devCount(e) { return devices[e.id] != null ? devices[e.id] : '…'; }
  async function refreshDevices() { for (const e of master) { try { const d = e._key && await S.A.get('entries', e._key); devices[e.id] = d && d.devices ? Object.keys(d.devices).length : 0; } catch (x) { devices[e.id] = '?'; } } if (view === 'entries') render(); }
  document.addEventListener('click', e => {
    if (!user) return;
    const ef = e.target.closest('[data-ef]'); if (ef) { entryFilter = ef.dataset.ef; render(); return; }
    const ed = e.target.closest('[data-edit]'); if (ed) { openEntry(ed.dataset.edit); return; }
    const pr = e.target.closest('[data-print]'); if (pr) { printPasses(master.filter(x => x.id === pr.dataset.print)); return; }
    const a2 = e.target.closest('[data-act2]'); if (a2) { const w = a2.dataset.act2; if (w === 'new') openEntry(null); else if (w === 'import') openImport(); else if (w === 'printAll') printPasses(master.filter(x => entryFilter === 'all' || x.sport === entryFilter)); }
  });
  const newMember = () => ({ name: '', enroll: '', course: '', phone: '' });
  function memRow(m, i, canRm) { return `<div class="mem-row" data-i="${i}" data-token="${esc(m.token || '')}"><div class="fld"><label>Full name</label><input data-f="name" value="${esc(m.name)}"></div><div class="fld"><label>Enrollment no.</label><input data-f="enroll" value="${esc(m.enroll)}"></div><div class="fld"><label>Course / year</label><input data-f="course" value="${esc(m.course)}"></div><div class="fld"><label>Phone (admin only)</label><input data-f="phone" value="${esc(m.phone || '')}"></div>${canRm ? '<button type="button" class="rm" aria-label="Remove player" data-rm>✕</button>' : '<span></span>'}</div>`; }
  function openEntry(id) {
    const ex = id ? master.find(e => e.id === id) : null; const e = ex ? JSON.parse(JSON.stringify(ex)) : { sport: entryFilter === 'all' ? 'football' : entryFilter, name: '', members: [newMember()], code: S.newCode() };
    $('#emE').textContent = ex ? ex.id : 'New entry'; $('#emT').textContent = ex ? 'Edit entry' : 'Add entry';
    const body = $('#emB'); const draw = () => {
      const lim = { football: [6, 8], ps: [1, 1], pd: [2, 2] }[e.sport];
      body.innerHTML = `<div class="row three"><div class="fld"><label>Sport</label><select id="eSport" ${ex ? 'disabled' : ''}>${Object.keys(SP).map(s => `<option value="${s}" ${e.sport === s ? 'selected' : ''}>${SP[s].label}</option>`).join('')}</select></div><div class="fld"><label>${e.sport === 'football' ? 'Team name' : e.sport === 'pd' ? 'Doubles team name' : 'Player name'}</label><input id="eName" value="${esc(e.name)}"></div><div class="fld"><label>Access code ${ex ? '' : '(auto)'}</label><div style="display:flex;gap:8px"><input id="eCode" class="code" value="${esc(e.code)}" ${ex ? 'readonly' : ''}>${ex ? '<button type="button" class="btn btn-ghost btn-sm" id="eRegen">New</button>' : ''}</div></div></div>
        <div class="sec" style="font-size:1.4rem">Players<small>${lim[0] === lim[1] ? lim[0] : lim[0] + ' to ' + lim[1]} required</small></div><div id="mems">${e.members.map((m, i) => memRow(m, i, e.members.length > lim[0])).join('')}</div>${e.members.length < lim[1] ? '<button type="button" class="btn btn-ghost btn-sm" id="eAdd">+ Add player</button>' : ''}
        <p class="form-status" id="eErr"></p><div class="acts">${ex ? '<button class="btn btn-red btn-sm" id="eDel" style="margin-right:auto">Delete</button><button class="btn btn-ghost btn-sm" id="eDev">Reset logged-in devices</button>' : ''}<button class="btn btn-lime" id="eSave">Save entry</button></div>`;
      const sync = () => { e.name = $('#eName').value; $$('.mem-row', body).forEach((r, i) => { $$('[data-f]', r).forEach(inp => { e.members[i][inp.dataset.f] = inp.value; }); }); };
      $('#eSport').onchange = () => { sync(); e.sport = $('#eSport').value; const lim2 = { football: 6, ps: 1, pd: 2 }[e.sport]; while (e.members.length < lim2) e.members.push(newMember()); e.members = e.members.slice(0, { football: 8, ps: 1, pd: 2 }[e.sport]); draw(); };
      const add = $('#eAdd'); if (add) add.onclick = () => { sync(); e.members.push(newMember()); draw(); };
      $$('[data-rm]', body).forEach((b, i) => b.onclick = () => { sync(); e.members.splice(i, 1); draw(); });
      const rg = $('#eRegen'); if (rg) rg.onclick = async () => { if (await U.confirm('Create a new access code?', 'The old code stops working. Reprint or resend this pass.', 'New code')) { const c = await S.regenerateCode(e.id); e.code = c; $('#eCode').value = c; U.toast('New code: ' + c); } };
      const dv = $('#eDev'); if (dv) dv.onclick = async () => { if (await U.confirm('Log everyone out?', 'Every device that is logged in with this pass will have to log in again.', 'Reset devices')) { await S.resetDevices(e.id); devices[e.id] = 0; U.toast('Devices reset'); } };
      const del = $('#eDel'); if (del) del.onclick = async () => { if (await U.confirm('Delete ' + e.name + '?', 'This removes the entry, its passes and its place in the tournament. Fixtures must be regenerated.', 'Delete', true)) { await S.deleteEntry(e.id); em.close(); U.toast('Deleted'); } };
      $('#eSave').onclick = async () => {
        sync(); const err = t => { $('#eErr').textContent = t; };
        if (!e.name.trim()) return err('Enter a name.'); if (e.members.length < lim[0] || e.members.length > lim[1]) return err(`This sport needs ${lim[0] === lim[1] ? lim[0] : lim[0] + ' to ' + lim[1]} players.`);
        if (e.members.some(m => !m.name.trim())) return err('Every player needs a name.');
        const en = e.members.map(m => S.norm(m.enroll)).filter(Boolean); if (new Set(en).size !== en.length) return err('Two players in this entry share an enrollment number.');
        if (!ex) { e.id = S.nextId(master, e.sport); } e.name = e.name.trim(); e.members = e.members.map(m => Object.assign({}, m, { name: m.name.trim(), enroll: m.enroll.trim(), course: m.course.trim(), phone: (m.phone || '').trim() }));
        const b = $('#eSave'); b.disabled = true; try { await S.saveEntry(e); em.close(); U.toast(`Saved ${e.id}`); } catch (x) { err(x.message); } b.disabled = false;
      };
    }; draw(); em.open();
  }
  function openImport() {
    $('#gmT').textContent = 'Import players from CSV';
    $('#gmB').innerHTML = `<p class="mute" style="font-size:.9rem">One player per line: <span class="mono lime">sport, team or player, name, enrollment, course, phone</span><br>Sport is <b>football</b>, <b>ps</b> (singles) or <b>pd</b> (doubles). Players on the same line group share a team. Existing teams with the same name are updated.</p><textarea id="csv" class="inp" rows="9" style="margin-top:12px;font-family:var(--f-mono);font-size:.8rem" placeholder="football, Harmony Hawks, Aarav Singh, 24CSE1001, B.Tech CSE, +91 90000 00001&#10;ps, Kabir Verma, Kabir Verma, 24BBA1002, BBA, +91 90000 00002"></textarea><p class="form-status" id="csvE"></p><div class="acts"><button class="btn btn-lime" id="csvGo">Import</button></div>`;
    gm.open(); $('#csvGo').onclick = async () => {
      const rows = $('#csv').value.split(/\r?\n/).map(l => l.split(',').map(s => s.trim())).filter(r => r.length >= 3 && r[0]); const by = {};
      for (const r of rows) { const sp = r[0].toLowerCase(); if (!SP[sp]) { $('#csvE').textContent = `Unknown sport "${r[0]}". Use football, ps or pd.`; return; } const key = sp + '|' + r[1]; (by[key] = by[key] || { sport: sp, name: r[1], members: [] }).members.push({ name: r[2], enroll: r[3] || '', course: r[4] || '', phone: r[5] || '' }); }
      const g = Object.values(by); if (!g.length) { $('#csvE').textContent = 'Nothing to import.'; return; }
      $('#csvGo').disabled = true; let list = master.slice();
      try { for (const t of g) { const ex = list.find(x => x.sport === t.sport && x.name.toLowerCase() === t.name.toLowerCase()); const saved = await S.saveEntry(ex ? Object.assign({}, ex, { members: t.members }) : { id: S.nextId(list, t.sport), sport: t.sport, name: t.name, code: S.newCode(), members: t.members }); if (!ex) list.push(saved); } gm.close(); U.toast(`Imported ${g.length} entr${g.length === 1 ? 'y' : 'ies'}`); } catch (x) { $('#csvE').textContent = x.message; }
      $('#csvGo').disabled = false;
    };
  }
  function portalBase() { return CFG.portalUrl || new URL('../portal/', location.href).href; }
  function printPasses(list) {
    if (!list.length) { U.toast('Nothing to print', true); return; }
    const ev = CFG.event || {};
    $('#printArea').innerHTML = `<div class="pgrid">${list.map(e => `<div class="pp"><div class="ph1"><img src="../shared/img/gameonn.webp" alt="GameOnn"><b>Access pass</b></div><div><div class="k">${esc(SP[e.sport].label)}</div><h5>${esc(e.name)}</h5><div class="k">Pass ID</div><div class="v">${esc(e.id)}</div><div class="k" style="margin-top:6px">Access code</div><div class="v">${esc(e.code)}</div></div><div class="q">${U.qr(portalBase() + '?id=' + encodeURIComponent(e.id), 4)}</div><div class="fn">Scan the QR, then enter your ID and code to open your player portal: entry passes, updates, rules and roadmap. ${esc(ev.dates || '')} · ${esc(ev.venue || '')}. Keep this pass private.</div></div>`).join('')}</div>`;
    setTimeout(() => window.print(), 150);
  }

  /* ---------- gate ---------- */
  function vGate() {
    return ph('Gate <span>scanner</span>') + `<div id="gateWrap" class="gate-g"><div>
      <div class="cam" id="cam"><div class="off" id="camOff">Camera is off.<br><button class="btn btn-lime btn-sm" style="margin-top:12px" id="camBtn">Start scanner</button></div><video id="vid" playsinline muted hidden></video><div class="reticle" hidden id="ret"></div></div>
      <div class="fld" style="margin-top:14px"><label for="manual">No camera? Paste the pass code</label><div style="display:flex;gap:8px"><input id="manual" placeholder="GOP1:XXXXXXXXXXXXXXXX" autocapitalize="characters" spellcheck="false"><button class="btn btn-ghost btn-sm" id="manBtn">Check</button></div></div>
      <div id="verdict"></div></div>
      <div><div class="grid g3" id="gStats"></div><div class="sec" style="font-size:1.5rem">Latest entries</div><div class="plist" id="gLast" style="max-height:200px"></div><div class="sec" style="font-size:1.5rem">All passes</div><input class="inp search" id="gSearch" placeholder="Search name, team or enrollment"><div class="plist" id="gList"></div></div></div>`;
  }
  function bindGate() {
    $('#camBtn').onclick = startCam; $('#manBtn').onclick = () => doScan($('#manual').value, 'manual'); $('#manual').onkeydown = e => { if (e.key === 'Enter') doScan($('#manual').value, 'manual'); }; $('#gSearch').oninput = renderGateList;
    $('#gList').onclick = async e => { const a = e.target.closest('[data-admit]'), u = e.target.closest('[data-undo]'); if (a) { if (await U.confirm('Admit manually?', 'Use this only if the QR cannot be scanned. The pass will be marked as used.', 'Admit')) doScan(a.dataset.admit, 'manual'); } if (u) { if (await U.confirm('Undo this admission?', 'The pass becomes valid again.', 'Undo', true)) { await S.undoAdmit(u.dataset.undo); U.toast('Admission undone'); } } };
  }
  function renderGateList() {
    if (!$('#gList')) return; const used = passes.filter(p => p.used).length; const q = ($('#gSearch').value || '').toLowerCase();
    $('#gStats').innerHTML = `<div class="tile"><b>${used}</b><span>Admitted</span></div><div class="tile p"><b>${passes.length - used}</b><span>Still to arrive</span></div><div class="tile"><b>${passes.length ? Math.round(used / passes.length * 100) : 0}%</b><span>Of ${passes.length} passes</span></div>`;
    $('#gLast').innerHTML = gate.slice(0, 6).map(g => `<div class="pl-r"><span><b>${esc(g.name)}</b><small>${esc(g.entryName)} · ${esc(g.entryId)}</small></span><span class="status ok">${U.ago(g.at)}</span></div>`).join('') || '<div class="empty" style="padding:16px">Nobody admitted yet.</div>';
    const l = passes.filter(p => !q || (p.name + ' ' + p.entryName + ' ' + p.enroll + ' ' + p.entryId).toLowerCase().includes(q)).sort((a, b) => a.entryId.localeCompare(b.entryId) || a.name.localeCompare(b.name)).slice(0, 150);
    $('#gList').innerHTML = l.map(p => `<div class="pl-r"><span><b>${esc(p.name)}</b><small>${esc(p.entryName)} · ${esc(p.entryId)}${p.enroll ? ' · ' + esc(p.enroll) : ''}</small></span>${p.used ? `<span><span class="status ok">In ${U.ago(p.usedAt)}</span> <button class="btn btn-ghost btn-sm" data-undo="${p._id}">Undo</button></span>` : `<button class="btn btn-lime btn-sm" data-admit="${p._id}">Admit</button>`}</div>`).join('') || '<div class="empty" style="padding:16px">No passes match.</div>';
  }
  let lastCode = '', lastAt = 0;
  async function doScan(raw, how) {
    if (!raw || (raw === lastCode && Date.now() - lastAt < 3500)) return; lastCode = raw; lastAt = Date.now();
    let r; try { r = await S.scan(raw, how); } catch (e) { r = { ok: false, reason: 'error', msg: e.message }; }
    const p = r.pass || {}; let cls, t, d;
    if (r.ok) { cls = 'ok'; t = 'Admit'; d = `<b>${esc(p.name)}</b><br>${esc(p.entryName)} · ${esc(p.entryId)}${p.enroll ? '<br>' + esc(p.enroll) : ''}`; beep(true); }
    else if (r.reason === 'used') { cls = 'bad'; t = 'Already used'; d = `<b>${esc(p.name)}</b> (${esc(p.entryName)}) was scanned at ${U.ago(p.usedAt)}. Do not admit.`; beep(false); }
    else if (r.reason === 'person') { cls = 'warn2'; t = 'Already inside'; d = `<b>${esc(p.name)}</b> was already admitted at ${U.ago(r.gate.at)} using the ${esc(r.gate.entryName)} pass.`; beep(false); }
    else { cls = 'bad'; t = 'Invalid pass'; d = r.msg ? esc(r.msg) : 'This QR is not a GameOnn entry pass.'; beep(false); }
    $('#verdict').innerHTML = `<div class="verdict ${cls}"><h4>${t}</h4><p>${d}</p></div>`;
  }
  function beep(ok) { try { const c = new (window.AudioContext || window.webkitAudioContext)(), o = c.createOscillator(), g = c.createGain(); o.connect(g); g.connect(c.destination); o.frequency.value = ok ? 880 : 220; g.gain.value = .12; o.start(); setTimeout(() => { o.stop(); c.close(); }, ok ? 140 : 380); } catch (e) { } }
  async function startCam() {
    try {
      const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); const v = $('#vid'); v.srcObject = st; v.hidden = false; $('#ret').hidden = false; $('#camOff').hidden = true; await v.play();
      const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true }); cam = { st, stop: false };
      (function loop() { if (!cam || cam.stop) return; if (v.readyState >= 2 && v.videoWidth) { const w = 480, h = Math.round(w * v.videoHeight / v.videoWidth); cv.width = w; cv.height = h; cx.drawImage(v, 0, 0, w, h); const q = jsQR(cx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' }); if (q && q.data) doScan(q.data, 'scan'); } setTimeout(() => requestAnimationFrame(loop), 120); })();
    } catch (e) { U.toast('Camera not available. Allow camera access, or paste the code below.', true); }
  }
  function stopCam() { if (cam) { cam.stop = true; cam.st.getTracks().forEach(t => t.stop()); cam = null; } }

  /* ---------- settings ---------- */
  function vSettings() {
    return ph('<span>Settings</span>') + `<div class="grid g2">
      <div class="card"><h4>Connection</h4><p>Mode: <span class="chip ${S.mode === 'demo' ? 'pink' : 'lime'}">${S.mode === 'demo' ? 'Demo (this browser only)' : 'Live (Firebase)'}</span></p><p class="mute" style="margin-top:10px;font-size:.88rem">Player portal address:<br><span class="mono lime" style="word-break:break-all">${esc(portalBase())}</span></p></div>
      <div class="card"><h4>Backup</h4><p class="mute" style="font-size:.88rem;margin-bottom:12px">Download everything (teams, codes, fixtures, scores) as one file. Do this before match day and after each round.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-lime btn-sm" data-s="export">Download backup</button><label class="btn btn-ghost btn-sm" style="cursor:pointer">Restore backup<input type="file" accept=".json" hidden id="restoreF"></label></div></div>
      <div class="card"><h4>Results reset</h4><p class="mute" style="font-size:.88rem;margin-bottom:12px">Clears every score and result and keeps teams, codes and fixtures. Use it if you tested scoring before the event.</p><div style="display:flex;gap:8px;flex-wrap:wrap">${CFG.testTools ? '<button class="btn btn-ghost btn-sm" data-s="ph">Load placeholder data</button><button class="btn btn-ghost btn-sm" data-s="demo">Fill random results</button>' : ''}<button class="btn btn-ghost btn-sm" data-s="clear">Clear all results</button></div></div>
      <div class="card"><h4>Danger zone</h4><p class="mute" style="font-size:.88rem;margin-bottom:12px">Removes every team, player, pass, fixture and result.</p><button class="btn btn-red btn-sm" data-s="wipe">Erase everything</button></div></div>`;
  }
  async function loadPlaceholders() { if (master.length && !(await U.confirm('Load placeholder data?', 'This adds placeholder teams and rebuilds the fixtures.', 'Load'))) return; U.toast('Loading…'); try { await S.loadPlaceholders(); U.toast('Placeholder data loaded'); } catch (e) { U.toast(e.message, true); } }
  $('#view').addEventListener('click', async e => {
    const b = e.target.closest('[data-s]'); if (!b) return; const w = b.dataset.s;
    try {
      if (w === 'ph') await loadPlaceholders();
      else if (w === 'demo') { if (await U.confirm('Fill random results?', 'Fills all group-stage and round-robin matches with random scores. For testing only.', 'Fill')) { await S.demoResults(); U.toast('Results filled'); } }
      else if (w === 'clear') { if (await U.confirm('Clear all results?', 'Scores and statuses are reset. Teams and times are kept.', 'Clear', true)) { await S.clearResults(); U.toast('Results cleared'); } }
      else if (w === 'wipe') { if (await U.confirm('Erase everything?', 'This cannot be undone. Download a backup first.', 'Erase', true)) { await S.wipeEverything(); U.toast('Everything erased'); } }
      else if (w === 'export') { const o = await S.exportAll(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 1)], { type: 'application/json' })); a.download = 'gameonn-backup-' + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + '.json'; document.body.appendChild(a); a.click(); a.remove(); }
    } catch (x) { U.toast(x.message, true); }
  });
  $('#view').addEventListener('change', async e => { if (e.target.id !== 'restoreF') return; const f = e.target.files[0]; if (!f) return; try { const o = JSON.parse(await f.text()); if (await U.confirm('Restore this backup?', 'Everything currently stored is replaced.', 'Restore', true)) { await S.importAll(o); U.toast('Backup restored'); } } catch (x) { U.toast(x.message || 'Could not read that file', true); } e.target.value = ''; });
  setTimeout(() => { setInterval(() => { if (user && view === 'entries') refreshDevices(); }, 20000); }, 0);
  $('#nav').addEventListener('click', e => { if (e.target.closest('[data-v=entries]')) setTimeout(refreshDevices, 100); });
})();
