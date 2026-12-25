/* GameOnn!! tournament engine. Pure functions, no DOM. Used by the player portal and the admin portal. */
(function (root) {
  'use strict';
  const E = {};
  const num = v => typeof v === 'number' && isFinite(v);
  const isFinal = m => m.status === 'final' && num(m.sa) && num(m.sb);
  E.isFinal = isFinal;

  /* ---------- time helpers (venue time is IST; times are stored as 'YYYY-MM-DDTHH:mm') ---------- */
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const MONS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  E.toDate = s => (s ? new Date(s + ':00+05:30') : null);
  E.fmtTime = s => {
    if (!s) return 'Time to be announced';
    const [d, t] = s.split('T'); const [y, mo, da] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number);
    const wd = DAYS[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()];
    const h12 = h % 12 || 12;
    return `${wd} ${da} ${MONS[mo - 1]} · ${h12}:${String(mi).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
  };
  E.when = m => { if (!m || !m.time) return m && m.day ? E.fmtDay(m.day + 'T00:00') + ' · time to be announced' : 'Time to be announced'; return E.fmtTime(m.time) + (m.until ? ' – ' + E.fmtClock(m.time.split('T')[0] + 'T' + m.until) : ''); };
  E.fmtClock = s => { if (!s) return ''; const [h, mi] = s.split('T')[1].split(':').map(Number); return `${h % 12 || 12}:${String(mi).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
  E.fmtDay = s => { if (!s) return ''; const [y, mo, da] = s.split('T')[0].split('-').map(Number); return `${DAYS[new Date(Date.UTC(y, mo - 1, da)).getUTCDay()]} ${da} ${MONS[mo - 1]}`; };
  const addMin = (hhmm, mins) => { const [h, m] = hhmm.split(':').map(Number); const t = h * 60 + m + mins; return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`; };

  /* ---------- football ---------- */
  function fRow(t) { return { id: t.id, name: t.name, group: t.group || '', p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, gd: 0, pts: 0, form: [] }; }
  const cmpF = (a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || b.w - a.w || a.name.localeCompare(b.name);
  const tiedF = (a, b) => a.pts === b.pts && a.gd === b.gd && a.gf === b.gf;
  const byTime = (a, b) => (a.time || '9999').localeCompare(b.time || '9999') || (a.round || 0) - (b.round || 0);

  function resolveKO(doc, ms, seeds, rank) {
    const out = {}; const list = [];
    ms.forEach(m => {
      const r = Object.assign({}, m); r.ta = null; r.tb = null;
      const res = (src, side) => {
        if (!src) return;
        let id = null, label = '';
        if (/^S\d+$/.test(src)) { const n = +src.slice(1); id = seeds[n] || null; label = 'Seed ' + n; }
        else if (/^R\d+$/.test(src)) { const n = +src.slice(1); id = rank[n] || null; label = 'Rank ' + n; }
        else if (/^[WL]:/.test(src)) { const o = out[src.slice(2)]; if (o) { id = src[0] === 'W' ? o.winner : o.loser; } label = (src[0] === 'W' ? 'Winner ' : 'Loser ') + src.slice(2); }
        if (side === 'a') { r.ta = id; r.la = label; } else { r.tb = id; r.lb = label; }
      };
      if (m.stage === 'group' || m.stage === 'rr') { r.ta = m.a; r.tb = m.b; }
      else { res(m.srcA, 'a'); res(m.srcB, 'b'); }
      r.winner = null; r.loser = null; r.draw = false;
      if (isFinal(r) && r.ta && r.tb) {
        if (r.sa > r.sb) { r.winner = r.ta; r.loser = r.tb; }
        else if (r.sb > r.sa) { r.winner = r.tb; r.loser = r.ta; }
        else if (num(r.pa) && num(r.pb) && r.pa !== r.pb) { r.winner = r.pa > r.pb ? r.ta : r.tb; r.loser = r.pa > r.pb ? r.tb : r.ta; }
        else r.draw = true;
      }
      out[r.id] = r; list.push(r);
    });
    return list;
  }

  E.footballResolve = function (doc) {
    doc = doc || {}; const teams = doc.teams || []; const matches = doc.matches || [];
    const rows = {}; teams.forEach(t => rows[t.id] = fRow(t));
    const gms = matches.filter(m => m.stage === 'group').sort(byTime);
    gms.forEach(m => {
      if (!isFinal(m)) return; const A = rows[m.a], B = rows[m.b]; if (!A || !B) return;
      A.p++; B.p++; A.gf += m.sa; A.ga += m.sb; B.gf += m.sb; B.ga += m.sa;
      if (m.sa > m.sb) { A.w++; B.l++; A.pts += 3; A.form.push('W'); B.form.push('L'); }
      else if (m.sa < m.sb) { B.w++; A.l++; B.pts += 3; A.form.push('L'); B.form.push('W'); }
      else { A.d++; B.d++; A.pts++; B.pts++; A.form.push('D'); B.form.push('D'); }
    });
    Object.values(rows).forEach(r => r.gd = r.gf - r.ga);
    const groups = {};
    teams.forEach(t => { if (t.group) (groups[t.group] = groups[t.group] || []).push(rows[t.id]); });
    Object.keys(groups).forEach(g => { groups[g].sort(cmpF); groups[g].forEach((r, i) => { r.gpos = i + 1; r.tied = (groups[g][i + 1] && tiedF(r, groups[g][i + 1])) || (groups[g][i - 1] && tiedF(r, groups[g][i - 1])) || false; }); });
    const overall = Object.values(rows).sort(cmpF);
    overall.forEach((r, i) => { r.rank = i + 1; r.otied = (overall[i + 1] && tiedF(r, overall[i + 1])) || (overall[i - 1] && tiedF(r, overall[i - 1])) || false; });
    const groupDone = gms.length > 0 && gms.every(isFinal);
    const seeds = {}; const ov = doc.seedOverride || {};
    for (let n = 1; n <= 6; n++) { if (ov[n]) seeds[n] = ov[n]; else if (groupDone && overall[n - 1]) seeds[n] = overall[n - 1].id; }
    const seedOf = {}; Object.keys(seeds).forEach(n => seedOf[seeds[n]] = +n);
    const koRaw = matches.filter(m => m.stage !== 'group');
    const order = ['QF1', 'QF2', 'SF1', 'SF2', 'F'];
    koRaw.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    const ko = resolveKO(doc, koRaw, seeds, {});
    const all = gms.map(m => Object.assign({}, m, { ta: m.a, tb: m.b, winner: null, loser: null })).concat(ko);
    all.forEach(m => { if (m.stage === 'group' && isFinal(m)) { m.draw = m.sa === m.sb; m.winner = m.sa > m.sb ? m.a : m.sb > m.sa ? m.b : null; m.loser = m.sa > m.sb ? m.b : m.sb > m.sa ? m.a : null; } });
    const fin = ko.find(m => m.id === 'F');
    const status = {}; // qualification status per team
    teams.forEach(t => { const s = seedOf[t.id]; status[t.id] = !groupDone && !s ? 'tbd' : s <= 2 ? 'direct' : s <= 6 ? 'knockout' : 'out'; });
    const tbl = { teams, rows, groups, overall, groupDone, seeds, seedOf, status, matches: all, champion: fin && fin.winner || null, groupMatches: all.filter(m => m.stage === 'group'), ko };
    tbl.byId = {}; teams.forEach(t => tbl.byId[t.id] = t);
    tbl.mById = {}; all.forEach(m => tbl.mById[m.id] = m);
    return tbl;
  };

  /* ---------- pickleball ---------- */
  const cmpP = (a, b) => b.w - a.w || b.pd - a.pd || b.pf - a.pf || a.name.localeCompare(b.name);
  E.pickleResolve = function (doc) {
    doc = doc || {}; const teams = doc.teams || []; const matches = doc.matches || [];
    const rows = {}; teams.forEach(t => rows[t.id] = { id: t.id, name: t.name, p: 0, w: 0, l: 0, pf: 0, pa: 0, pd: 0, form: [] });
    const rr = matches.filter(m => m.stage === 'rr').sort(byTime);
    const h2h = {};
    rr.forEach(m => {
      if (!isFinal(m)) return; const A = rows[m.a], B = rows[m.b]; if (!A || !B) return;
      A.p++; B.p++; A.pf += m.sa; A.pa += m.sb; B.pf += m.sb; B.pa += m.sa;
      if (m.sa > m.sb) { A.w++; B.l++; A.form.push('W'); B.form.push('L'); h2h[m.a + '>' + m.b] = 1; } else { B.w++; A.l++; A.form.push('L'); B.form.push('W'); h2h[m.b + '>' + m.a] = 1; }
    });
    Object.values(rows).forEach(r => r.pd = r.pf - r.pa);
    const list = Object.values(rows).sort((a, b) => cmpP(a, b) || 0);
    list.sort((a, b) => { const c = b.w - a.w || b.pd - a.pd || b.pf - a.pf; if (c) return c; if (h2h[a.id + '>' + b.id]) return -1; if (h2h[b.id + '>' + a.id]) return 1; return a.name.localeCompare(b.name); });
    list.forEach((r, i) => { r.rank = i + 1; const n = list[i + 1], pr = list[i - 1]; const t = (x, y) => x && y && x.w === y.w && x.pd === y.pd && x.pf === y.pf; r.tied = t(r, n) || t(r, pr); });
    const rrDone = rr.length > 0 && rr.every(isFinal);
    const rank = {}; const ov = doc.seedOverride || {};
    [1, 2].forEach(n => { if (ov[n]) rank[n] = ov[n]; else if (rrDone && list[n - 1]) rank[n] = list[n - 1].id; });
    const fm = matches.filter(m => m.stage === 'final');
    const fr = resolveKO(doc, fm, {}, rank);
    const rrR = resolveKO(doc, rr, {}, {});
    const all = rrR.concat(fr);
    const fin = fr.find(m => m.id === 'F');
    const rankOf = {}; Object.keys(rank).forEach(n => rankOf[rank[n]] = +n);
    const status = {}; teams.forEach(t => status[t.id] = !rrDone && !rankOf[t.id] ? 'tbd' : rankOf[t.id] ? 'final' : 'out');
    const res = { teams, rows, table: list, rrDone, rank, rankOf, status, matches: all, rrMatches: rrR, finals: fr, champion: fin && fin.winner || null };
    res.byId = {}; teams.forEach(t => res.byId[t.id] = t); res.mById = {}; all.forEach(m => res.mById[m.id] = m);
    return res;
  };

  /* ---------- stats ---------- */
  E.stats = function (res, kind) {
    const fin = res.matches.filter(m => isFinal(m) && m.ta && m.tb);
    const t = {}; res.teams.forEach(x => t[x.id] = { id: x.id, name: x.name, f: 0, a: 0, p: 0, cs: 0, w: 0 });
    let total = 0, draws = 0, big = null, high = null;
    fin.forEach(m => {
      const A = t[m.ta], B = t[m.tb]; if (!A || !B) return;
      A.f += m.sa; A.a += m.sb; B.f += m.sb; B.a += m.sa; A.p++; B.p++; total += m.sa + m.sb;
      if (m.sb === 0) A.cs++; if (m.sa === 0) B.cs++;
      if (m.sa === m.sb && !m.winner) draws++;
      const margin = Math.abs(m.sa - m.sb); if (!big || margin > big.margin) big = { m, margin };
      if (!high || m.sa + m.sb > high.total) high = { m, total: m.sa + m.sb };
    });
    const arr = Object.values(t).filter(x => x.p > 0);
    const top = (k, dir) => arr.slice().sort((a, b) => dir * (b[k] - a[k]) || a.name.localeCompare(b.name)).slice(0, 3);
    return { played: fin.length, total, draws, avg: fin.length ? total / fin.length : 0, biggest: big, highest: high,
      scoring: top('f', 1), conceding: top('a', 1), defence: top('a', -1), cleanSheets: top('cs', 1).filter(x => x.cs > 0), teams: arr };
  };

  /* ---------- next match + roadmap ---------- */
  E.nextMatch = function (res, id) {
    const ms = res.matches.filter(m => (m.ta === id || m.tb === id) && !isFinal(m)).sort(byTime);
    return ms[0] || null;
  };
  E.opponent = (m, id) => (m.ta === id ? m.tb : m.ta);

  function matchNode(res, m, id, title, kind) {
    const mine = m.ta === id; const oppId = mine ? m.tb : m.ta;
    const label = mine ? m.lb : m.la;
    const us = mine ? m.sa : m.sb, them = mine ? m.sb : m.sa;
    let outcome = null; if (isFinal(m) && m.ta && m.tb) outcome = m.winner ? (m.winner === id ? 'W' : 'L') : 'D';
    return { id: m.id, kind, title, status: m.status === 'live' ? 'live' : outcome ? 'done' : 'upcoming', match: m, oppId, oppLabel: label || '', us, them, outcome, pens: m.pa != null && m.pb != null && m.sa === m.sb ? (mine ? [m.pa, m.pb] : [m.pb, m.pa]) : null, time: m.time, court: m.court };
  }

  E.roadmap = function (res, kind, id) {
    const nodes = []; const team = res.byId[id]; if (!team) return { nodes: [], eliminated: false };
    const mine = res.matches.filter(m => m.ta === id || m.tb === id || m.a === id || m.b === id);
    const grp = mine.filter(m => m.stage === 'group' || m.stage === 'rr').sort(byTime);
    grp.forEach((m, i) => nodes.push(matchNode(res, m, id, (kind === 'football' ? 'Group match ' : 'League match ') + (i + 1), 'group')));
    let eliminated = false;
    if (kind === 'football') {
      const done = res.groupDone, seed = res.seedOf[id], row = res.rows[id];
      const q = { id: 'qual', kind: 'qual', status: done || seed ? 'done' : 'upcoming', title: 'Qualification', tag: done || seed ? (seed <= 2 ? 'Direct to semi-final' : seed <= 6 ? 'Knockout round' : 'Eliminated') : 'After group stage' };
      if (done || seed) { q.sub = `Seed ${seed || '–'} of 12 overall · ${ordinal(row.gpos)} in Group ${row.group}`; if (!seed || seed > 6) eliminated = true; }
      else q.sub = `Top 2 overall go straight to the semi-finals. Seeds 3 to 6 play a knockout round first.`;
      nodes.push(q);
      if (eliminated) { nodes.push({ id: 'out', kind: 'out', status: 'out', title: 'Journey ends', sub: 'Thanks for playing GameOnn!! REMATCH. See you at the next edition.' }); }
      else if (seed) {
        if (seed >= 3) { const m = mine.find(x => x.stage === 'qf'); if (m) nodes.push(matchNode(res, m, id, 'Knockout round', 'qf')); }
        const sf = mine.find(x => x.stage === 'sf'); if (sf) nodes.push(matchNode(res, sf, id, 'Semi-final', 'sf'));
        else nodes.push({ id: 'sf', kind: 'sf', status: 'tbd', title: 'Semi-final', sub: 'Waiting for the knockout round to finish.' });
        const f = mine.find(x => x.stage === 'final'); if (f) nodes.push(matchNode(res, f, id, 'Final', 'final')); else nodes.push({ id: 'f', kind: 'final', status: 'tbd', title: 'Final', sub: 'Win your semi-final to reach it.' });
      } else {
        nodes.push({ id: 'ko', kind: 'qf', status: 'tbd', title: 'Knockout stage', sub: 'Your route is set once the group stage ends.' });
        nodes.push({ id: 'sf', kind: 'sf', status: 'tbd', title: 'Semi-final', sub: '' });
        nodes.push({ id: 'f', kind: 'final', status: 'tbd', title: 'Final', sub: '' });
      }
    } else {
      const done = res.rrDone, rk = res.rankOf[id], row = res.rows[id];
      const q = { id: 'qual', kind: 'qual', status: done || rk ? 'done' : 'upcoming', title: 'Qualification', tag: done || rk ? (rk ? 'Into the final' : 'Eliminated') : 'After league stage' };
      q.sub = done || rk ? `Finished ${ordinal(row.rank)} of ${res.teams.length} · ${row.w} win${row.w === 1 ? '' : 's'}, point difference ${row.pd > 0 ? '+' : ''}${row.pd}` : 'League stage first. The top 2 meet in the final.';
      nodes.push(q);
      if ((done || rk) && !rk) { eliminated = true; nodes.push({ id: 'out', kind: 'out', status: 'out', title: 'Journey ends', sub: 'Thanks for playing GameOnn!! REMATCH. See you at the next edition.' }); }
      else { const f = mine.find(x => x.stage === 'final'); if (f) nodes.push(matchNode(res, f, id, 'Final', 'final')); else nodes.push({ id: 'f', kind: 'final', status: 'tbd', title: 'Final', sub: 'Finish in the top 2 to play for the title.' }); }
    }
    const lastM = nodes.filter(n => n.match && n.outcome === 'L' && (n.kind === 'qf' || n.kind === 'sf' || n.kind === 'final'))[0];
    if (lastM) { eliminated = true; const i = nodes.indexOf(lastM); nodes.splice(i + 1, nodes.length, { id: 'out', kind: 'out', status: 'out', title: lastM.kind === 'final' ? 'Runner-up' : 'Journey ends', sub: lastM.kind === 'final' ? 'A final to be proud of. See you at the next edition.' : 'Thanks for playing GameOnn!! REMATCH. See you at the next edition.' }); }
    else if (!eliminated) { const won = res.champion === id; nodes.push({ id: 'champ', kind: 'champ', status: won ? 'done' : 'tbd', title: won ? 'Champions' : 'Champion', sub: won ? 'You won GameOnn!! REMATCH.' : 'Lift the trophy.' }); }
    const next = nodes.find(n => n.match && n.status !== 'done');
    if (next && next.status === 'upcoming') next.status = 'next';
    if (!next) { const t = nodes.find(n => n.status === 'tbd' || (n.kind === 'qual' && n.status === 'upcoming')); if (t && t.kind === 'qual') t.status = 'next'; }
    return { nodes, eliminated, champion: res.champion === id };
  };
  function ordinal(n) { const s = ['th', 'st', 'nd', 'rd'], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  E.ordinal = ordinal;

  /* ---------- fixtures + scheduling ---------- */
  E.footballFixtures = function (teams) {
    const ms = []; const g = {};
    teams.forEach(t => { if (t.group) (g[t.group] = g[t.group] || []).push(t.id); });
    const pairs = [[[0, 3], [1, 2]], [[0, 2], [3, 1]], [[0, 1], [2, 3]]];
    Object.keys(g).sort().forEach(k => {
      const ids = g[k]; let n = 0;
      pairs.forEach((rd, ri) => rd.forEach(([x, y]) => { if (ids[x] && ids[y]) ms.push({ id: `G${k}${++n}`, stage: 'group', group: k, round: ri + 1, a: ids[x], b: ids[y], status: 'scheduled', sa: null, sb: null, time: '', court: '' }); }));
    });
    const ko = (id, stage, A, B) => ({ id, stage, round: 0, srcA: A, srcB: B, status: 'scheduled', sa: null, sb: null, pa: null, pb: null, time: '', court: '' });
    ms.push(ko('QF1', 'qf', 'S3', 'S6'), ko('QF2', 'qf', 'S4', 'S5'), ko('SF1', 'sf', 'S1', 'W:QF2'), ko('SF2', 'sf', 'S2', 'W:QF1'), ko('F', 'final', 'W:SF1', 'W:SF2'));
    return ms;
  };
  E.pickleFixtures = function (teams) {
    const ids = teams.map(t => t.id); const ms = []; let n = 0;
    for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) { n++; ms.push({ id: 'R' + n, stage: 'rr', round: n, a: ids[x], b: ids[y], status: 'scheduled', sa: null, sb: null, time: '', court: '' }); }
    ms.push({ id: 'F', stage: 'final', round: 0, srcA: 'R1', srcB: 'R2', status: 'scheduled', sa: null, sb: null, time: '', court: '' });
    return ms;
  };
  E.defaultSettings = kind => kind === 'football'
    ? { day1: '2026-12-26', start1: '10:00', day2: '2026-12-27', start2: '10:00', slot: 25, courts: ['Pitch 1', 'Pitch 2'] }
    : { day1: '2026-12-26', start1: '10:00', day2: '2026-12-27', start2: '12:00', slot: 20, courts: ['Court 1', 'Court 2'] };
  E.autoSchedule = function (kind, matches, s) {
    const out = matches.map(m => Object.assign({}, m)); const C = s.courts.length || 1;
    const stageOf = st => out.filter(m => st.includes(m.stage));
    const place = (list, day, start, offsetSlots) => list.forEach((m, i) => { const slot = offsetSlots + Math.floor(i / C); m.time = `${day}T${addMin(start, slot * s.slot)}`; m.court = s.courts[i % C]; });
    const grp = stageOf(['group', 'rr']).sort((a, b) => a.round - b.round || (a.group || '').localeCompare(b.group || '') || a.id.localeCompare(b.id));
    place(grp, s.day1, s.start1, 0);
    const set = (id, day, start, slots, court) => { const m = out.find(x => x.id === id); if (m) { m.time = `${day}T${addMin(start, slots * s.slot)}`; m.court = court || s.courts[0]; } };
    if (kind === 'football') {
      set('QF1', s.day2, s.start2, 0, s.courts[0]); set('QF2', s.day2, s.start2, 0, s.courts[1] || s.courts[0]);
      set('SF1', s.day2, s.start2, 2, s.courts[0]); set('SF2', s.day2, s.start2, 2, s.courts[1] || s.courts[0]);
      set('F', s.day2, s.start2, 5, s.courts[0]);
    } else set('F', s.day2, s.start2, 0, s.courts[0]);
    return out;
  };

  root.GOP = root.GOP || {}; root.GOP.engine = E;
  if (typeof module !== 'undefined') module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
