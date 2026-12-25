/* GameOnn!! player portal */
(function () {
  'use strict';
  const U = GOP.ui, S = GOP.store, E = GOP.engine, CFG = window.GOP_CONFIG || {};
  const { $, $$, esc } = U;
  const SPORT = { football: { label: 'Football', kind: 'football', theme: 'fb', key: 'football' }, ps: { label: 'Pickleball Singles', kind: 'pickle', theme: 'pk', key: 'ps' }, pd: { label: 'Pickleball Doubles', kind: 'pickle', theme: 'pk', key: 'pd' } };
  let key = null, entry = null, raw = null, T = {}, offT = null, nextTimer = null;
  let pending = null, fails = 0, lockUntil = 0;

  const mySports = () => [{ sport: entry.sport, id: entry.id, name: entry.name }].concat((entry.links || []).map(l => ({ sport: l.sport, id: l.id, name: l.name })));
  const num = v => typeof v === 'number';
  const show = id => { ['v-login', 'v-home'].forEach(v => { $('#' + v).hidden = v !== id; }); window.scrollTo(0, 0); };

  /* ---------------- boot ---------------- */
  const ready = S.init('../shared/').catch(e => { console.error(e); return e; });
  U.loader(async () => { const r = await ready; if (r instanceof Error) { showLogin(); setMsg('We could not connect to the server. Check your internet and refresh the page.'); return; } route(); });
  $('#helpNames').textContent = (CFG.contacts || []).map(c => `${c.name} (${c.phone})`).join(' or ');

  async function route() {
    const sess = S.session.get();
    if (sess && sess.key) {
      try {
        const e = await S.loadEntry(sess.key); const dev = e && e.devices && e.devices[S.deviceId()];
        if (e && dev && dev.accepted) { key = sess.key; entry = e; return enter(); }
        S.session.clear();
      } catch (err) { showLogin(); setMsg('We could not reach the server. Check your internet and refresh to continue.'); return; }
    }
    showLogin();
  }

  /* ---------------- login ---------------- */
  function showLogin() {
    show('v-login'); const q = new URLSearchParams(location.search); if (q.get('id')) $('#pid').value = q.get('id').toUpperCase();
    U.fold($('#v-login'), true); setTimeout(() => ($('#pid').value ? $('#pcode') : $('#pid')).focus(), 400);
    if (S.mode === 'demo') { const h = $('#demoHint'); h.hidden = false; h.innerHTML = 'Not connected to the live tournament database yet. Ask the organisers.'; }
  }
  const setMsg = t => { $('#loginMsg').textContent = t || ''; };
  $('#loginForm').addEventListener('submit', async ev => {
    ev.preventDefault(); setMsg('');
    const id = $('#pid').value.trim(), code = $('#pcode').value.trim();
    if (!id || !code) { setMsg('Enter both your pass ID and your access code.'); return; }
    if (Date.now() < lockUntil) { setMsg(`Too many wrong attempts. Try again in ${Math.ceil((lockUntil - Date.now()) / 1000)} seconds.`); return; }
    const btn = $('#loginBtn'); btn.disabled = true; btn.textContent = 'Checking…';
    try {
      const r = await S.playerLogin(id, code);
      if (!r) { fails++; if (fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; } setMsg('That ID and code do not match. Check your pass and try again.'); const c = $('.login-card'); c.classList.remove('shake'); void c.offsetWidth; c.classList.add('shake'); }
      else { fails = 0; key = r.key; entry = r.entry; const dev = entry.devices && entry.devices[S.deviceId()]; if (dev && dev.accepted) await finishLogin(false); else openTerms(); }
    } catch (e) { setMsg('Could not reach the server. Check your internet and try again.'); }
    btn.disabled = false; btn.textContent = 'Log in →';
  });

  /* ---------------- terms ---------------- */
  const terms = U.modal('terms');
  function openTerms() { $('#agree').checked = false; $('#tMsg').textContent = ''; terms.open(); }
  $('#tNo').addEventListener('click', () => { terms.close(); key = entry = null; });
  $('#tYes').addEventListener('click', async () => {
    if (!$('#agree').checked) { $('#tMsg').textContent = 'Tick the box to agree and continue.'; return; }
    const b = $('#tYes'); b.disabled = true;
    try { await finishLogin(true); terms.close(); } catch (e) { $('#tMsg').textContent = 'Could not save your agreement. Check your internet and try again.'; }
    b.disabled = false;
  });
  async function finishLogin(register) {
    if (register) await S.registerDevice(key, S.deviceId(), { at: Date.now(), accepted: Date.now(), ua: (navigator.userAgent || '').slice(0, 140) });
    S.session.set({ key, id: entry.id, at: Date.now() });
    const fresh = await S.loadEntry(key); if (fresh) entry = fresh; enter();
  }

  /* ---------------- home ---------------- */
  function enter() {
    show('v-home'); const sp = SPORT[entry.sport];
    $('#hSport').textContent = sp.label + ' · ' + entry.id; $('#hSport').className = 'eyebrow ' + (sp.theme === 'fb' ? 'lime' : 'pink');
    const h = $('#hName'); h.textContent = entry.name; h.removeAttribute('data-split'); h.classList.remove('in'); U.splitFold(h); setTimeout(() => h.classList.add('in'), 120);
    const n = entry.members.length;
    $('#hChips').innerHTML = `<span class="chip lime">Pass ${esc(entry.id)}</span><span class="chip pink">${esc(sp.label)}</span><span class="chip">${n} player${n === 1 ? '' : 's'}</span>` + (entry.links || []).map(l => `<span class="chip pink">Also in ${esc(SPORT[l.sport].label)}</span>`).join('');
    $('#members').innerHTML = entry.members.map((m, i) => {
      const also = (entry.links || []).filter(l => !l.who || l.who === m.name).map(l => `<span class="also">Also in ${esc(SPORT[l.sport].label)}</span>`).join(' ');
      return `<div class="mem"><span class="n">${String(i + 1).padStart(2, '0')}</span><div><b>${esc(m.name)}</b><small>${esc([m.enroll, m.course].filter(Boolean).join(' · ') || 'Player')}</small>${also}</div></div>`;
    }).join('');
    $('#oPassMeta').textContent = n + (n === 1 ? ' pass' : ' passes');
    const ev = CFG.event || {}; $('#evDates').textContent = ev.dates || ''; $('#evVenue').textContent = ev.venue || ''; $('#evGate').textContent = ev.gateNote || '';
    $('#evContacts').innerHTML = (CFG.contacts || []).map(c => `<div class="ct">${esc(c.name)}<span>${esc(c.phone)}</span></div>`).join('');
    U.observe($('#v-home'));
    if (offT) offT(); offT = S.watchTournament(d => { raw = d; resolveAll(); });
    clearInterval(nextTimer); nextTimer = setInterval(renderNext, 30000);
  }
  function resolveAll() {
    T = {}; ['football', 'ps', 'pd'].forEach(k => { if (raw && raw[k]) T[k] = k === 'football' ? E.footballResolve(raw[k]) : E.pickleResolve(raw[k]); });
    renderNext(); const live = mySports().reduce((a, s) => a + ((T[s.sport] && T[s.sport].matches.filter(m => m.status === 'live').length) || 0), 0);
    $('#oLive').innerHTML = live ? `<span class="live-dot"></span> ${live} live` : '';
    if (arenaKey === 'updates' || arenaKey === 'roadmap') { const sc = $('#aScroll').scrollTop; renderBody(false); $('#aScroll').scrollTop = sc; }
  }
  const stageName = (m, kind) => m.stage === 'group' ? `Group ${m.group} · Round ${m.round}` : m.stage === 'rr' ? `League · Match ${m.round}` : m.stage === 'qf' ? 'Knockout round' : m.stage === 'sf' ? 'Semi-final' : 'Final';
  function countdown(m) { if (!m.time) return ['TBA', 'time to be announced']; const d = E.toDate(m.time) - Date.now(); if (d <= 0) return ['Now', 'be at the pitch']; const mins = Math.round(d / 60000), h = Math.floor(mins / 60), dd = Math.floor(h / 24); return [dd ? `${dd}d ${h % 24}h` : h ? `${h}h ${mins % 60}m` : `${mins}m`, 'to kick-off']; }
  function renderNext() {
    const el = $('#nextCard'); if (!entry) return; const sports = mySports(); const loaded = sports.filter(s => T[s.sport] && T[s.sport].matches.length);
    if (!loaded.length) { el.className = 'next plain'; el.innerHTML = `<div><div class="nl">Your next match</div><p class="vs" style="margin-top:8px">Fixtures coming soon</p><p class="meta" style="margin-top:6px">Your match times will appear here as soon as the schedule is published.</p></div>`; return; }
    const cands = loaded.map(s => { const res = T[s.sport]; const m = E.nextMatch(res, s.id); return m && { s, res, m }; }).filter(Boolean).sort((a, b) => (a.m.time || '9').localeCompare(b.m.time || '9'));
    if (!cands.length) {
      const champ = loaded.find(s => T[s.sport].champion === s.id);
      el.className = 'next plain' + (champ ? '' : ' pinkb'); el.innerHTML = champ ? `<div><div class="nl">Tournament complete</div><p class="vs" style="margin-top:8px">You are the champions!</p><p class="meta" style="margin-top:6px">${esc(SPORT[champ.sport].label)} · ${esc(champ.name)}</p></div>` : `<div><div class="nl">Your next match</div><p class="vs" style="margin-top:8px">Waiting for the draw</p><p class="meta" style="margin-top:6px">Your next opponent is decided once the current round finishes, or your tournament has ended. Check your roadmap.</p></div>`;
      return;
    }
    const { s, res, m } = cands[0]; const mine = m.ta === s.id; const oid = mine ? m.tb : m.ta; const opp = oid ? res.byId[oid].name : (mine ? m.lb : m.la) || 'To be decided';
    const [cd, cl] = countdown(m); const live = m.status === 'live';
    el.className = 'next'; el.innerHTML = `<div class="nl">${live ? '<span class="live-dot"></span> Playing now' : 'Your next match'}${loaded.length > 1 ? ' · ' + esc(SPORT[s.sport].label) : ''}</div>
      <div><div class="vs">${esc(s.name)}<i>vs</i>${esc(opp)}</div><div class="meta" style="margin-top:8px">${esc(stageName(m))} · ${esc(E.when(m))}${m.court ? ' · ' + esc(m.court) : ''}</div></div>
      <div class="cd">${esc(cd)}<small>${esc(cl)}</small></div>`;
  }

  /* ---------------- logout ---------------- */
  $('#logoutBtn').addEventListener('click', async () => { if (await U.confirm('Log out of this device?', 'You will need your pass ID and access code to log in again.', 'Log out')) { S.session.clear(); location.href = location.pathname; } });

  /* ---------------- arena ---------------- */
  let arenaKey = null, arenaBtn = null, activeSport = null, subTab = { updates: 'results', roadmap: '' }, timers = [], unPass = [];
  const ar = $('#arena');
  const clearT = () => { timers.forEach(clearTimeout); timers = []; };
  const rectInset = r => `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px round 30px)`;
  const TITLES = { pass: ['Gate access', 'Entry pass'], updates: ['Live from the tournament', 'Updates'], rules: ['Read and comply', 'Ruleset'], roadmap: ['Your journey', 'Roadmap'] };
  function setTheme(t) { ar.classList.toggle('fb', t === 'fb'); ar.classList.toggle('pk', t === 'pk'); }
  $$('[data-open]').forEach(b => b.addEventListener('click', () => openArena(b, b.dataset.open)));
  function openArena(btn, k) {
    if (arenaKey) return; arenaKey = k; arenaBtn = btn; clearT(); U.lock();
    const sports = mySports(); activeSport = sports[0].sport; subTab.updates = 'results';
    setTheme(SPORT[activeSport].theme);
    $('#aEye').textContent = TITLES[k][0]; const t = $('#aTitle'); t.textContent = TITLES[k][1]; t.removeAttribute('data-split'); t.classList.remove('in'); U.splitFold(t);
    $('#aTag').textContent = `GameOnn!! Rematch · ${entry.name}`;
    const seg = $('#aSports'); seg.hidden = !(k !== 'pass' && sports.length > 1);
    seg.innerHTML = sports.map(s => `<button type="button" data-sp="${s.sport}" aria-selected="${s.sport === activeSport}">${esc(SPORT[s.sport].label)}</button>`).join('');
    renderBody(true);
    const r = btn.getBoundingClientRect(); ar.style.transition = 'none'; ar.style.clipPath = rectInset(r); ar.classList.add('open'); ar.classList.remove('full', 'drawn', 'show'); $('#aScroll').scrollTop = 0; void ar.offsetWidth; ar.style.transition = '';
    requestAnimationFrame(() => { ar.style.clipPath = 'inset(0px 0px 0px 0px round 0px)'; ar.classList.add('full'); });
    const d = U.reduce ? 0 : 1;
    timers.push(setTimeout(() => ar.classList.add('drawn'), 450 * d));
    timers.push(setTimeout(() => { ar.classList.add('show'); t.classList.add('in'); if (k === 'roadmap') animateJourney(); }, 1050 * d));
  }
  function closeArena() {
    if (!arenaKey) return; clearT(); ar.classList.remove('show'); $('#aTitle').classList.remove('in');
    const d = U.reduce ? 0 : 1;
    timers.push(setTimeout(() => { ar.classList.remove('drawn', 'full'); ar.style.clipPath = rectInset(arenaBtn.getBoundingClientRect()); }, 280 * d));
    timers.push(setTimeout(() => { ar.classList.remove('open'); unPass.forEach(f => f && f()); unPass = []; arenaKey = null; U.unlock(); arenaBtn && arenaBtn.focus({ preventScroll: true }); }, 1100 * d));
  }
  $('#aClose').addEventListener('click', closeArena);
  addEventListener('keydown', e => { if (e.key === 'Escape') { if ($('#qrBig').classList.contains('open')) qrBig.close(); else if (arenaKey) closeArena(); } });
  $('#aSports').addEventListener('click', e => { const b = e.target.closest('button[data-sp]'); if (!b) return; activeSport = b.dataset.sp; $$('#aSports button').forEach(x => x.setAttribute('aria-selected', x === b)); setTheme(SPORT[activeSport].theme); renderBody(true); if (arenaKey === 'roadmap') animateJourney(200); });
  $('#aBody').addEventListener('click', e => {
    const t = e.target.closest('[data-sub]'); if (t) { subTab[arenaKey] = t.dataset.sub; renderBody(true); return; }
    const q = e.target.closest('[data-qr]'); if (q) openQrBig(q.dataset.qr);
  });

  const BODY = { pass: renderPass, updates: renderUpdates, rules: renderRules, roadmap: renderRoadmap };
  function renderBody(anim) { unPass.forEach(f => f && f()); unPass = []; const b = $('#aBody'); b.innerHTML = BODY[arenaKey](); if (anim) { b.classList.remove('fade'); void b.offsetWidth; b.classList.add('fade'); } if (arenaKey === 'pass') bindPasses(); if (arenaKey === 'roadmap') layoutJourney(); }

  /* ---------------- entry pass ---------------- */
  const qrBig = U.bindModal('qrBig'); const passState = {};
  function renderPass() {
    const n = entry.members.length;
    return `<div class="pass-grid ${n === 1 ? 'n1' : ''}">` + entry.members.map((m, i) => `
      <article class="pass" data-token="${esc(m.token)}">
        <div class="pass-h"><span>GameOnn!! Rematch · Entry pass</span><span>${String(i + 1).padStart(2, '0')} / ${String(n).padStart(2, '0')}</span></div>
        <div class="pass-b">
          <div class="pass-n">${esc(m.name)}</div>
          <div class="pass-s">${esc(entry.name)} · ${esc(entry.id)}${m.enroll ? '<br>' + esc(m.enroll) : ''}</div>
          <div class="qr-frame" data-qr="${esc(m.token)}" role="button" tabindex="0" aria-label="Enlarge QR code for ${esc(m.name)}">${U.qr('GOP1:' + m.token, 4)}</div>
          <span class="pass-st" data-st>Valid · scan once at the gate</span>
        </div>
      </article>`).join('') + `</div>
      <div class="pass-note"><b>How it works.</b> Each QR is personal and works once. The gate team scans it on arrival and it expires straight away, so do not share screenshots. Tap a QR to enlarge it. ${esc((CFG.event || {}).gateNote || '')}</div>`;
  }
  function bindPasses() {
    $$('.pass').forEach(card => { const tok = card.dataset.token; unPass.push(S.watchPass(tok, p => { passState[tok] = p; const used = !!(p && p.used); card.classList.toggle('used', used); const st = $('[data-st]', card); st.textContent = used ? `Scanned · entered at ${U.ago(p.usedAt)}` : 'Valid · scan once at the gate'; })); });
    $$('.qr-frame[data-qr]').forEach(f => f.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openQrBig(f.dataset.qr); } }));
  }
  function openQrBig(tok) { const m = entry.members.find(x => x.token === tok); if (!m) return; $('#qbName').textContent = m.name; $('#qbSub').textContent = `${entry.name} · ${entry.id}`; const used = passState[tok] && passState[tok].used; $('#qbQr').innerHTML = U.qr('GOP1:' + tok, 6); $('#qbQr').style.opacity = used ? .15 : 1; qrBig.open(); }

  /* ---------------- updates ---------------- */
  const subTabs = (k, list) => `<div class="seg sub" role="tablist">${list.map(([id, l]) => `<button type="button" role="tab" data-sub="${id}" aria-selected="${subTab[k] === id}">${l}</button>`).join('')}</div>`;
  function mrow(m, res, mineIds) {
    const A = res.byId[m.ta], B = res.byId[m.tb]; const fin = E.isFinal(m), live = m.status === 'live' && num(m.sa) && num(m.sb);
    const me = mineIds.has(m.ta) || mineIds.has(m.tb);
    const nm = (t, lbl, side) => t ? `<span class="tm ${side === 'r' ? 'r' : ''} ${m.winner === t.id ? 'w' : ''}">${esc(t.name)}</span>` : `<span class="tm tbd ${side === 'r' ? 'r' : ''}">${esc(lbl || 'To be decided')}</span>`;
    const sc = fin || live ? `${m.sa} – ${m.sb}` : 'VS';
    const pens = fin && m.sa === m.sb && num(m.pa) && num(m.pb) ? `<small style="display:block;font-family:var(--f-mono);font-size:.6rem;letter-spacing:.1em;color:var(--mute);font-weight:400">PENS ${m.pa}–${m.pb}</small>` : '';
    return `<div class="mrow ${me ? 'me' : ''}">${nm(A, m.la)}<span class="sc ${fin || live ? '' : 'vs'}">${sc}${pens}</span>${nm(B, m.lb, 'r')}
      <div class="mm"><span class="st">${esc(stageName(m))}</span><span>${esc(E.when(m))}</span>${m.court ? `<span>${esc(m.court)}</span>` : ''}${m.status === 'live' ? '<span class="live"><span class="live-dot"></span> Live</span>' : fin ? '<span>Full time</span>' : ''}</div></div>`;
  }
  function tableFootball(res, mine) {
    const rowsHtml = (rows, cls) => rows.map(r => `<tr class="${cls ? cls(r) : ''} ${mine.has(r.id) ? 'me' : ''}"><td>${cls ? r.rank : r.gpos}</td><td class="team">${esc(r.name)}</td><td>${r.p}</td><td>${r.w}</td><td>${r.d}</td><td>${r.l}</td><td>${r.gf}</td><td>${r.ga}</td><td>${r.gd > 0 ? '+' : ''}${r.gd}</td><td class="pts">${r.pts}</td><td>${r.form.slice(-5).map(f => `<span class="res ${f}">${f}</span>`).join(' ')}</td></tr>`).join('');
    const head = '<thead><tr><th>#</th><th class="l">Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GF</th><th>GA</th><th>GD</th><th>Pts</th><th>Form</th></tr></thead>';
    const myGroup = [...mine].map(i => res.byId[i] && res.byId[i].group).find(Boolean);
    const gk = Object.keys(res.groups).sort().sort((a, b) => (a === myGroup ? -1 : b === myGroup ? 1 : 0));
    return `<div class="sec-t">Group tables <small>3 for a win · 1 for a draw · 0 for a loss</small></div><div class="grp two">${gk.map(g => `<div><div class="grp-t">Group ${g}${g === myGroup ? ' <span class="chip lime">Your group</span>' : ''}</div><div class="tbl-wrap"><table class="tbl">${head}<tbody>${rowsHtml(res.groups[g])}</tbody></table></div></div>`).join('')}</div>
      <div class="sec-t">Overall ranking <small>all 12 teams</small></div><div class="tbl-wrap"><table class="tbl">${head}<tbody>${rowsHtml(res.overall, r => (r.rank <= 2 ? 'q1' : r.rank <= 6 ? 'q2' : ''))}</tbody></table></div>
      <div class="legend"><span><i style="background:var(--lime)"></i>Top 2: straight to the semi-finals</span><span><i style="background:var(--pink)"></i>3rd to 6th: knockout round</span><span>Ties: goal difference, then goals scored</span><span>Equal goal difference: 5-penalty shoot-out</span></div>`;
  }
  function tablePickle(res, mine) {
    return `<div class="sec-t">Standings <small>top 2 reach the final</small></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>#</th><th class="l">${activeSport === 'pd' ? 'Team' : 'Player'}</th><th>P</th><th>W</th><th>L</th><th>PF</th><th>PA</th><th>+/-</th><th>Form</th></tr></thead><tbody>${res.table.map(r => `<tr class="${r.rank <= 2 ? 'q2' : ''} ${mine.has(r.id) ? 'me' : ''}"><td>${r.rank}</td><td class="team">${esc(r.name)}</td><td>${r.p}</td><td class="pts">${r.w}</td><td>${r.l}</td><td>${r.pf}</td><td>${r.pa}</td><td>${r.pd > 0 ? '+' : ''}${r.pd}</td><td>${r.form.map(f => `<span class="res ${f}">${f}</span>`).join(' ')}</td></tr>`).join('')}</tbody></table></div>
      <div class="legend"><span><i style="background:var(--pink)"></i>Finalists</span><span>Every match is played to 11 points</span><span>Ties: wins, then point difference, then points scored</span></div>`;
  }
  function statsHtml(res, kind) {
    const st = E.stats(res, kind); const f = kind === 'football'; const unit = f ? 'goals' : 'points';
    if (!st.played) return `<div class="empty">Stats appear after the first result is recorded.</div>`;
    const list = (arr, k) => `<div class="rank-l">${arr.map(x => `<div><span>${esc(x.name)}</span><b>${x[k]}</b></div>`).join('')}</div>`;
    const tn = id => (res.byId[id] || {}).name || '';
    return `<div class="big-stats"><div><b>${st.played}</b><span>Matches played</span></div><div><b>${st.total}</b><span>${f ? 'Goals' : 'Points'} scored</span></div><div><b>${st.avg.toFixed(1)}</b><span>${unit} per match</span></div>${f ? `<div><b>${st.draws}</b><span>Draws</span></div>` : ''}</div>
      <div class="stat-grid">
        <div class="sg"><span class="k">Highest scoring ${f ? 'team' : (activeSport === 'pd' ? 'team' : 'player')}</span><span class="v">${st.scoring[0].f}</span><span class="t">${esc(st.scoring[0].name)}</span>${list(st.scoring, 'f')}</div>
        <div class="sg"><span class="k">Highest conceding</span><span class="v">${st.conceding[0].a}</span><span class="t">${esc(st.conceding[0].name)}</span>${list(st.conceding, 'a')}</div>
        <div class="sg"><span class="k">Best defence</span><span class="v">${st.defence[0].a}</span><span class="t">${esc(st.defence[0].name)}</span>${list(st.defence, 'a')}</div>
        ${f && st.cleanSheets.length ? `<div class="sg"><span class="k">Clean sheets</span><span class="v">${st.cleanSheets[0].cs}</span><span class="t">${esc(st.cleanSheets[0].name)}</span>${list(st.cleanSheets, 'cs')}</div>` : ''}
        ${st.biggest ? `<div class="sg"><span class="k">Biggest win</span><span class="v">+${st.biggest.margin}</span><span class="t">${esc(tn(st.biggest.m.ta))} ${st.biggest.m.sa} – ${st.biggest.m.sb} ${esc(tn(st.biggest.m.tb))}</span><span class="s">${esc(stageName(st.biggest.m))}</span></div>` : ''}
        ${st.highest ? `<div class="sg"><span class="k">Highest scoring match</span><span class="v">${st.highest.total}</span><span class="t">${esc(tn(st.highest.m.ta))} ${st.highest.m.sa} – ${st.highest.m.sb} ${esc(tn(st.highest.m.tb))}</span><span class="s">${esc(stageName(st.highest.m))}</span></div>` : ''}
      </div>`;
  }
  function renderUpdates() {
    const res = T[activeSport]; const sp = SPORT[activeSport]; const mineIds = new Set(mySports().map(s => s.id));
    const tabs = subTabs('updates', [['results', 'Results & fixtures'], ['table', sp.kind === 'football' ? 'Points table' : 'Standings'], ['stats', 'Stats']]);
    if (!res || !res.matches.length) return tabs + `<div class="empty">The ${esc(sp.label)} tournament has not been published yet. Check back closer to match day.</div>`;
    const t = subTab.updates;
    if (t === 'table') return tabs + (sp.kind === 'football' ? tableFootball(res, mineIds) : tablePickle(res, mineIds));
    if (t === 'stats') return tabs + statsHtml(res, sp.kind);
    const ms = res.matches; const live = ms.filter(m => m.status === 'live'); const up = ms.filter(m => !E.isFinal(m) && m.status !== 'live').sort((a, b) => (a.time || '9').localeCompare(b.time || '9'));
    const done = ms.filter(E.isFinal).sort((a, b) => (b.time || '').localeCompare(a.time || ''));
    const sec = (t, arr, empty) => `<div class="sec-t">${t} <small>${arr.length}</small></div>` + (arr.length ? arr.map(m => mrow(m, res, mineIds)).join('') : `<div class="empty">${empty}</div>`);
    return tabs + (live.length ? sec('<span class="live-dot"></span> Live now', live, '') : '') + sec('Results', done, 'No results yet. The first scores will land here.') + sec('Up next', up, 'No more matches to play.');
  }

  /* ---------------- ruleset ---------------- */
  const GENERAL = ['Interchange of players between teams is strictly not allowed.', 'Once a team is registered, no changes can be made to the roster.', 'Violation of the rules will result in serious consequences. The organizing team holds the final decision on any disputes.', 'Each team is recommended to wear matching jerseys for uniformity.', 'Participants are responsible for bringing their own sportswear for their respective sports.', 'Teams must report at least 20 minutes before their scheduled match. Late arrivals may lead to disqualification.', 'Respect and sportsmanship are mandatory. Any form of misconduct, abuse, or violence (verbal or physical) will lead to immediate disqualification.', 'Referees’ decisions are final. Arguing or contesting decisions will not be entertained.', 'Any damage to venue property or equipment will be the responsibility of the respective team.', 'The ruleset may be changed based on the number of teams registered.'];
  const FB_RULES = ['Matches are played with 6 players per side (6v6). Squad sizes must be a minimum of 6 players and a maximum of 8 players.', 'Each match has two halves of 10 minutes each, 20 minutes in total.', 'Each team must be present at the venue at least 30 minutes before their match.', 'All players are required to wear appropriate football gear during matches.', 'When the ball goes out over a sideline, play resumes with a kick-in. A goal cannot be scored directly from a sideline kick.', 'When the ball goes out over the goal line, play resumes with a corner kick. A goal may be scored directly from a goal-line corner kick.', 'A back-pass played directly into the goalkeeper’s hands is a foul.', 'Penalties are taken in a one-step manner.', 'No tackles may be made from behind a player. A tackle from behind may result in a warning or card from the referee.', 'Rolling substitutions are permitted.', 'Only team captains may speak to the referee or request substitutions through the referee.', 'Any heckling by participants or an audience member outside the turf may result in disqualification of the entire team.', 'Goalkeepers cannot be switched with an on-field player during regular play. Goalkeepers may be switched only through a rolling substitution.', 'If a player challenges or tackles a player while the goalkeeper has any contact on the ball, it may result in a yellow card.', 'If players verbally abuse the referee or officials, strict action may be taken against the whole team.', 'A 10-minute break is given after two consecutive matches.', 'Teams receive 3 points for a win, 1 point for a draw and 0 points for a loss.', 'If teams are level on points, goal difference is considered. If goal difference is also equal, a penalty shoot-out of 5 penalties per team decides the winner.', 'Any misbehavior by a member of a team on or off the field may result in the disqualification of that team.', 'All yellow and blue cards are issued by the referee (see the card system below).', 'The final decision on any dispute, foul or challenge rests only with the referee. The organizing team makes the final decision on disciplinary action.', 'The ruleset may be changed based on the number of teams registered.'];
  const PK_RULES = ['Serve underhand, below the waist, diagonally cross-court. One attempt per serve.', 'The serve must clear the non-volley zone (the “kitchen”) and land in the opposite service court.', 'Two-bounce rule: after the serve, the ball must bounce once on each side before anyone volleys.', 'No volleying while standing in the kitchen or on its line.', 'Only the serving side scores. A match is played to 11 points. The higher score wins.', 'Singles: the server serves from the right court when their score is even, and from the left when it is odd.', 'Doubles: both partners serve in turn until a fault. The first serve of a match is by one server only.', 'Faults: ball out, ball in the net, a double bounce, or a volley from inside the kitchen. A ball landing on a line is in.', 'Referees’ decisions on line calls and scoring are final. Final decision on any disciplinary action rests in the hand of the organizer.', 'The ruleset may be changed based on the number of entries registered.'];
  const ruleList = a => `<div class="rl">${a.map((t, i) => `<div class="ru"><span class="rn">${String(i + 1).padStart(2, '0')}</span><p>${esc(t)}</p></div>`).join('')}</div>`;
  function renderRules() {
    if (SPORT[activeSport].kind === 'football') return `
      <div class="sec-t">Format at a glance</div>
      <div class="rules-fmt"><div class="fmt-c"><b>6v6</b><span>Squads of 6 to 8 players</span></div><div class="fmt-c"><b>2 × 10</b><span>Minutes per match</span></div><div class="fmt-c"><b>30 min</b><span>Teams must arrive before their match</span></div><div class="fmt-c"><b>12 teams</b><span>3 groups of 4. Everyone plays 3 group matches.</span></div><div class="fmt-c"><b>3 · 1 · 0</b><span>Points for a win, draw and loss</span></div><div class="fmt-c"><b>Top 2</b><span>Overall ranking goes straight to the semi-finals</span></div><div class="fmt-c"><b>3rd to 6th</b><span>Play a knockout round for the other two semi-final spots</span></div></div>
      <div class="legend" style="margin-top:12px"><span>Ranking ties: goal difference, then goals scored</span><span>If goal difference is also equal: 5-penalty shoot-out</span></div>
      <div class="sec-t">Card system</div>
      <div class="cards3"><div class="yc"><i></i><div><h4>Yellow card</h4><p>A warning for a foul, challenge, tackle or non-contact action, at the referee’s discretion. No suspension or send-off.</p></div></div><div class="yc"><i class="bc"></i><div><h4>Blue card</h4><p>For a major foul or action, or two yellow cards on the same player. The player is sent off for 3 minutes of playing time.</p></div></div></div>
      <div class="sec-t">Football tournament rules</div>${ruleList(FB_RULES)}
      <div class="sec-t">General rules <small>apply to all tournaments</small></div>${ruleList(GENERAL)}`;
    const dbl = activeSport === 'pd';
    return `<div class="sec-t">Format at a glance</div>
      <div class="rules-fmt"><div class="fmt-c"><b>${dbl ? '2v2' : '1v1'}</b><span>${dbl ? 'Doubles' : 'Singles'} · ${((raw && raw[dbl ? 'pd' : 'ps'] && (raw[dbl ? 'pd' : 'ps'].teams || []).length) || '')} ${dbl ? 'teams' : 'players'}</span></div><div class="fmt-c"><b>League</b><span>${dbl ? 'Every team plays the other three' : 'Every player plays three matches'}</span></div><div class="fmt-c"><b>11 pts</b><span>Every match is played to 11 points</span></div><div class="fmt-c"><b>Top 2</b><span>Meet in the final for the title</span></div></div>
      <div class="legend" style="margin-top:12px"><span>Standings ties: wins, then point difference, then points scored</span></div>
      <div class="sec-t">Pickleball rules of play</div>${ruleList(PK_RULES)}
      <div class="sec-t">General rules <small>apply to all tournaments</small></div>${ruleList(GENERAL)}`;
  }

  /* ---------------- roadmap ---------------- */
  const ballSvg = '<svg class="jball" id="jball" viewBox="0 0 32 32" style="display:none"><circle cx="16" cy="16" r="13.5" fill="#050605" stroke="currentColor" stroke-width="2.4"/><path d="M16 10.2l5.2 3.8-2 6.1h-6.4l-2-6.1z" fill="currentColor"/></svg>';
  function renderRoadmap() {
    const res = T[activeSport]; const sp = SPORT[activeSport]; const me = mySports().find(s => s.sport === activeSport);
    if (!res || !res.matches.length) return `<div class="empty">Your roadmap will appear here once the ${esc(sp.label)} fixtures are published.</div>`;
    const rm = E.roadmap(res, sp.kind, me.id); const total = rm.nodes.length;
    const sum = `<div class="j-sum"><span class="chip lime">${esc(me.name)}</span>${rm.champion ? '<span class="chip pink">Champions</span>' : rm.eliminated ? '<span class="chip">Journey complete</span>' : '<span class="chip pink">Still in it</span>'}${sp.kind === 'football' && res.seedOf[me.id] ? `<span class="chip">Seed ${res.seedOf[me.id]} of 12</span>` : ''}</div>`;
    const nodes = rm.nodes.map((n, i) => {
      const m = n.match; let body = '';
      if (m) {
        const opp = n.oppId ? esc(res.byId[n.oppId].name) : `<span class="tbd">${esc(n.oppLabel || 'Opponent to be decided')}</span>`;
        body = `<div class="vsl"><em>vs</em> ${opp}</div>` + (n.outcome ? `<div class="sc"><span>${n.us} – ${n.them}</span><span class="res ${n.outcome}">${n.outcome}</span>${n.pens ? `<span class="chip">pens ${n.pens[0]}–${n.pens[1]}</span>` : ''}</div>` : (m.status === 'live' && num(m.sa) ? `<div class="sc"><span>${n.us} – ${n.them}</span><span class="chip" style="color:var(--red);border-color:var(--red)"><span class="live-dot"></span> Live</span></div>` : '')) + `<div class="when">${esc(E.when(m))}${m.court ? ' · ' + esc(m.court) : ''}</div>`;
      } else body = `${n.tag ? `<div><span class="chip ${n.status === 'done' ? 'lime' : ''}">${esc(n.tag)}</span></div>` : ''}<p>${esc(n.sub || '')}</p>`;
      const mark = n.kind === 'champ' ? '★' : n.kind === 'out' ? '✕' : String(i + 1);
      const tag = n.status === 'next' ? 'Next up' : n.status === 'live' ? 'Live now' : n.status === 'done' ? (n.outcome === 'W' ? 'Won' : n.outcome === 'L' ? 'Lost' : n.outcome === 'D' ? 'Drawn' : 'Done') : n.status === 'tbd' ? 'To come' : n.status === 'out' ? 'Ended' : 'Scheduled';
      return `<div class="jn s-${n.status} k-${n.kind} ${n.outcome ? 'o-' + n.outcome : ''}" data-st="${n.status}"><span class="jdot">${mark}</span><div class="jc"><div class="jt"><span>${esc(tag)}</span><span>${n.kind === 'group' ? 'Group stage' : n.kind === 'qual' ? 'Checkpoint' : n.kind === 'champ' ? 'Finish line' : ''}</span></div><h4>${esc(n.title)}</h4>${body}</div></div>`;
    }).join('');
    return `${sum}<div class="journey" id="jr"><svg class="jsvg" id="jsvg"><path class="base" id="jbase"/><path class="prog" id="jprog"/></svg>${nodes}${ballSvg}</div>
      <p class="fineprint">This map updates by itself as the organisers record results. Times can change on the day, so keep an eye on it.</p>`;
  }
  let jInfo = null;
  function layoutJourney() {
    const jr = $('#jr'); if (!jr) return; const dots = $$('.jdot', jr);
    const pts = dots.map(d => { let x = d.offsetWidth / 2, y = d.offsetHeight / 2, el = d; while (el && el !== jr) { x += el.offsetLeft; y += el.offsetTop; el = el.offsetParent; } return [x, y]; });
    if (pts.length < 2) return; let dstr = `M${pts[0][0]},${pts[0][1]}`; const seg = [];
    for (let i = 1; i < pts.length; i++) { const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], dy = (y2 - y1) * .55; dstr += ` C${x1},${y1 + dy} ${x2},${y2 - dy} ${x2},${y2}`; seg.push(dstr); }
    const states = $$('.jn', jr).map(n => n.dataset.st); let cur = states.findIndex(s => s === 'next' || s === 'live'); if (cur < 0) { cur = states.lastIndexOf('done'); if (cur < 0) cur = 0; }
    $('#jbase').setAttribute('d', dstr);
    const prog = $('#jprog'); prog.setAttribute('d', cur > 0 ? seg[cur - 1] : `M${pts[0][0]},${pts[0][1]}`);
    const len = prog.getTotalLength ? prog.getTotalLength() : 0; prog.style.transition = 'none'; prog.style.strokeDasharray = len; prog.style.strokeDashoffset = len; void prog.getBoundingClientRect();
    const ball = $('#jball'); const [bx, by] = pts[cur]; ball.style.display = 'block'; ball.style.left = bx + 'px'; ball.style.top = (by - 38) + 'px'; ball.style.color = SPORT[activeSport].theme === 'fb' ? 'var(--lime)' : 'var(--pink)';
    jInfo = { prog, len, fast: ar.classList.contains('show') };
    if (jInfo.fast) { prog.style.transition = 'none'; prog.style.strokeDashoffset = 0; }
  }
  function animateJourney(delay) { setTimeout(() => { if (!jInfo || !jInfo.prog.isConnected) return; jInfo.prog.style.transition = ''; jInfo.prog.style.strokeDashoffset = 0; }, delay || 60); }
  addEventListener('resize', () => { if (arenaKey === 'roadmap') layoutJourney(); });
})();
