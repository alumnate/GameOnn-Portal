/* GameOnn!! data layer. Runs on Firebase (Firestore + Auth) when configured, otherwise on a local demo database in the browser. */
(function (root) {
  'use strict';
  const CFG = root.GOP_CONFIG || {};
  const E = root.GOP.engine;
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

  /* ---------- sha256 (sync, works on http and file) ---------- */
  const K = [], H0 = [];
  (function () { let n = 2, c = 0; while (c < 64) { let p = true; for (let i = 2; i * i <= n; i++) if (n % i === 0) { p = false; break; } if (p) { if (c < 8) H0.push(Math.floor((Math.sqrt(n) % 1) * 4294967296) | 0); K.push(Math.floor((Math.cbrt(n) % 1) * 4294967296) | 0); c++; } n++; } })();
  const ror = (x, n) => (x >>> n) | (x << (32 - n));
  function sha256(msg) {
    const b = new TextEncoder().encode(msg), l = b.length, nb = ((l + 9 + 63) >> 6) << 6, buf = new Uint8Array(nb);
    buf.set(b); buf[l] = 0x80; const dv = new DataView(buf.buffer); dv.setUint32(nb - 4, (l * 8) >>> 0); dv.setUint32(nb - 8, Math.floor(l * 8 / 4294967296));
    const h = H0.slice(), w = new Array(64);
    for (let o = 0; o < nb; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) { const s0 = ror(w[i - 15], 7) ^ ror(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = ror(w[i - 2], 17) ^ ror(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, bb, c, d, e, f, g, hh] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (hh + (ror(e, 6) ^ ror(e, 11) ^ ror(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((ror(a, 2) ^ ror(a, 13) ^ ror(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) | 0;
        hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = bb; bb = a; a = (t1 + t2) | 0;
      }
      [a, bb, c, d, e, f, g, hh].forEach((v, i) => h[i] = (h[i] + v) | 0);
    }
    return h.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  const rnd = n => { const a = new Uint8Array(n); (root.crypto || root.msCrypto).getRandomValues(a); return a; };
  const randStr = n => Array.from(rnd(n)).map(x => ALPHA[x % ALPHA.length]).join('');
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const keyFor = (id, code) => sha256('gop1|' + norm(id) + '|' + norm(code));
  const clone = o => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const PREFIX = { football: 'GOF', ps: 'GOS', pd: 'GOD' };
  const SPORT_LABEL = { football: 'Football', ps: 'Pickleball Singles', pd: 'Pickleball Doubles' };

  /* ---------- adapters ---------- */
  function demoAdapter() {
    const KEY = 'gop.demo.v1', AKEY = 'gop.demo.admin';
    let db = {}; const mem = {}; let watchers = [];
    const ls = { g: k => { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } }, s: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } }, d: k => { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } } };
    const load = () => { try { db = JSON.parse(ls.g(KEY)) || {}; } catch (e) { db = {}; } };
    const save = () => ls.s(KEY, JSON.stringify(db));
    load();
    const col = c => db[c] || (db[c] = {});
    const fire = () => watchers.slice().forEach(w => w.run());
    root.addEventListener('storage', e => { if (e.key === KEY) { load(); fire(); } });
    const setPath = (o, path, v) => { const p = path.split('.'); let t = o; while (p.length > 1) { const k = p.shift(); t = t[k] = t[k] && typeof t[k] === 'object' ? t[k] : {}; } t[p[0]] = v; };
    const A = {
      mode: 'demo',
      async get(c, id) { return clone(col(c)[id]) || null; },
      async set(c, id, d, merge) { col(c)[id] = merge ? Object.assign(col(c)[id] || {}, clone(d)) : clone(d); save(); fire(); },
      async update(c, id, patch) { const cur = col(c)[id]; if (!cur) throw new Error('not-found'); Object.keys(patch).forEach(k => setPath(cur, k, clone(patch[k]))); save(); fire(); },
      async del(c, id) { delete col(c)[id]; save(); fire(); },
      async list(c) { return Object.keys(col(c)).map(id => Object.assign({ _id: id }, clone(col(c)[id]))); },
      watch(c, id, cb) { let last; const w = { run: () => { const v = JSON.stringify(col(c)[id] || null); if (v !== last) { last = v; cb(clone(col(c)[id]) || null); } } }; watchers.push(w); setTimeout(w.run, 0); return () => { watchers = watchers.filter(x => x !== w); }; },
      watchCol(c, cb) { let last; const w = { run: () => { const v = JSON.stringify(col(c)); if (v !== last) { last = v; cb(Object.keys(col(c)).map(id => Object.assign({ _id: id }, clone(col(c)[id])))); } } }; watchers.push(w); setTimeout(w.run, 0); return () => { watchers = watchers.filter(x => x !== w); }; },
      async tx(fn) { return fn({ get: (c, i) => A.get(c, i), set: (c, i, d) => A.set(c, i, d), update: (c, i, d) => A.update(c, i, d) }); },
      isEmpty() { return !db.master || !Object.keys(db.master).length; },
      wipe() { db = {}; save(); fire(); },
      auth: {
        _l: [],
        _n() { const u = ls.g(AKEY) ? { id: 'admin' } : null; this._l.forEach(f => f(u)); },
        async signIn(id, pw) { if (String(id).trim().toLowerCase() === 'admin' && pw === 'gameonn2026') { ls.s(AKEY, '1'); this._n(); return; } throw new Error('Wrong admin ID or password.'); },
        async signOut() { ls.d(AKEY); this._n(); },
        onChange(cb) { this._l.push(cb); cb(ls.g(AKEY) ? { id: 'admin' } : null); root.addEventListener('storage', e => { if (e.key === AKEY) cb(ls.g(AKEY) ? { id: 'admin' } : null); }); return () => { }; }
      }
    };
    return A;
  }

  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); }); }
  async function firebaseAdapter(base) {
    await loadScript(base + 'firebase-app-compat.js'); await loadScript(base + 'firebase-firestore-compat.js'); await loadScript(base + 'firebase-auth-compat.js');
    const fb = root.firebase; if (!fb.apps.length) fb.initializeApp(CFG.firebase);
    const db = fb.firestore(), auth = fb.auth();
    const ref = (c, i) => db.collection(c).doc(i);
    const A = {
      mode: 'firebase',
      async get(c, i) { const s = await ref(c, i).get(); return s.exists ? s.data() : null; },
      set: (c, i, d, merge) => ref(c, i).set(d, merge ? { merge: true } : undefined),
      update: (c, i, p) => ref(c, i).update(p),
      del: (c, i) => ref(c, i).delete(),
      async list(c) { const s = await db.collection(c).get(); return s.docs.map(d => Object.assign({ _id: d.id }, d.data())); },
      watch(c, i, cb) { return ref(c, i).onSnapshot(s => cb(s.exists ? s.data() : null), e => cb(null, e)); },
      watchCol(c, cb) { return db.collection(c).onSnapshot(s => cb(s.docs.map(d => Object.assign({ _id: d.id }, d.data()))), e => cb(null, e)); },
      tx(fn) { return db.runTransaction(async t => fn({ get: async (c, i) => { const s = await t.get(ref(c, i)); return s.exists ? s.data() : null; }, set: (c, i, d) => t.set(ref(c, i), d), update: (c, i, d) => t.update(ref(c, i), d) })); },
      isEmpty: () => false, wipe() { },
      auth: {
        async signIn(id, pw) {
          const email = String(id).includes('@') ? String(id).trim() : String(id).trim().toLowerCase() + '@' + (CFG.adminDomain || 'gameonn-admin.local');
          try { await auth.signInWithEmailAndPassword(email, pw); } catch (e) { throw new Error(/network/i.test(e.code) ? 'No connection. Check your internet and try again.' : /too-many/.test(e.code) ? 'Too many attempts. Wait a minute and try again.' : 'Wrong admin ID or password.'); }
        },
        signOut: () => auth.signOut(),
        onChange(cb) { return auth.onAuthStateChanged(u => cb(u ? { id: (u.email || '').split('@')[0] } : null)); }
      }
    };
    return A;
  }

  /* ---------- store ---------- */
  const S = { sha256, keyFor, norm, randStr, SPORT_LABEL, PREFIX };
  let A = null;
  S.useFirebase = () => !!(CFG.firebase && CFG.firebase.apiKey && !/YOUR/i.test(CFG.firebase.apiKey));
  S.init = async function (sharedBase) {
    A = S.useFirebase() ? await firebaseAdapter(sharedBase + 'vendor/') : demoAdapter();
    S.mode = A.mode; S.A = A;
    return S;
  };

  /* ----- player ----- */
  S.deviceId = function () { let d = null; try { d = localStorage.getItem('gop.device'); } catch (e) { } if (!d) { d = randStr(12); try { localStorage.setItem('gop.device', d); } catch (e) { } } return d; };
  S.session = { get() { try { return JSON.parse(localStorage.getItem('gop.session')); } catch (e) { return null; } }, set(v) { try { localStorage.setItem('gop.session', JSON.stringify(v)); } catch (e) { } }, clear() { try { localStorage.removeItem('gop.session'); } catch (e) { } } };
  S.playerLogin = async function (id, code) { const key = keyFor(id, code); const entry = await A.get('entries', key); return entry ? { key, entry } : null; };
  S.loadEntry = key => A.get('entries', key);
  S.registerDevice = (key, deviceId, info) => A.update('entries', key, { ['devices.' + deviceId]: info });
  S.watchPass = (token, cb) => A.watch('passes', token, cb);
  S.watchTournament = function (cb) {
    const d = { football: undefined, ps: undefined, pd: undefined }; const offs = [];
    const emit = () => { if (Object.values(d).every(v => v !== undefined)) cb(Object.assign({}, d)); };
    ['football', 'ps', 'pd'].forEach(k => offs.push(A.watch('tournament', k, (v, err) => { d[k] = v || null; emit(); })));
    return () => offs.forEach(f => f && f());
  };

  /* ----- admin auth ----- */
  S.admin = { signIn: (i, p) => A.auth.signIn(i, p), signOut: () => A.auth.signOut(), onChange: cb => A.auth.onChange(cb) };

  /* ----- master + publish ----- */
  S.listMaster = async () => (await A.list('master')).sort((a, b) => a.id.localeCompare(b.id));
  S.watchMaster = cb => A.watchCol('master', l => cb(l && l.sort((a, b) => a.id.localeCompare(b.id))));
  S.watchPasses = cb => A.watchCol('passes', cb);
  S.watchGate = cb => A.watchCol('gate', cb);
  S.nextId = (list, sport) => { const p = PREFIX[sport]; const mx = list.filter(e => e.sport === sport).reduce((m, e) => Math.max(m, parseInt(e.id.split('-')[1], 10) || 0), 0); return p + '-' + String(mx + 1).padStart(2, '0'); };
  S.newCode = () => randStr(8);

  function computeLinks(list) {
    const idx = {}; list.forEach(e => (e.members || []).forEach(m => { const k = norm(m.pid || m.enroll); if (k) (idx[k] = idx[k] || []).push(e); }));
    const res = {};
    list.forEach(e => { const set = {}; (e.members || []).forEach(m => { const k = norm(m.pid || m.enroll); (idx[k] || []).forEach(o => { if (o.id !== e.id && o.sport !== e.sport) set[o.id] = { sport: o.sport, id: o.id, name: o.name, who: m.name }; }); }); res[e.id] = Object.values(set).sort((a, b) => a.id.localeCompare(b.id)); });
    return res;
  }
  const gateKey = p => { const n = norm(p.pid || p.enroll); return n ? 'E_' + n : 'T_' + p.token; };

  async function publish(e, links) {
    delete e._id; e.members.forEach(m => { if (!m.token) m.token = randStr(16); });
    const key = keyFor(e.id, e.code);
    if (e._key && e._key !== key) { await A.del('entries', e._key); }
    const pub = { id: e.id, sport: e.sport, name: e.name, members: e.members.map(m => ({ name: m.name, enroll: m.enroll || '', course: m.course || '', token: m.token })), links: links || [], createdAt: e.createdAt || Date.now() };
    const exists = await A.get('entries', key);
    if (exists) await A.set('entries', key, pub, true); else await A.set('entries', key, Object.assign(pub, { devices: {} }));
    for (const m of e.members) {
      const info = { entryId: e.id, entryName: e.name, sport: e.sport, name: m.name, enroll: m.enroll || '', pid: m.pid || '', token: m.token };
      const p = await A.get('passes', m.token);
      if (p) await A.set('passes', m.token, info, true); else await A.set('passes', m.token, Object.assign(info, { used: false }));
    }
    e._key = key; e._links = JSON.stringify(links || []); e.updatedAt = Date.now();
    await A.set('master', e.id, e);
    return e;
  }

  S.saveEntry = async function (entry) {
    const list = await S.listMaster(); const prev = list.find(x => x.id === entry.id);
    entry = Object.assign({ createdAt: Date.now() }, prev || {}, entry);
    entry.members = entry.members.map(m => { const old = prev && (prev.members || []).find(o => o.token === m.token); return Object.assign({}, old || {}, m); });
    const rest = list.filter(x => x.id !== entry.id); rest.push(entry);
    const links = computeLinks(rest);
    await publish(entry, links[entry.id]);
    for (const o of rest) { if (o.id === entry.id) continue; const l = JSON.stringify(links[o.id]); if (l !== (o._links || '[]')) { await publish(o, links[o.id]); } }
    await S.syncTeams(entry.sport);
    return entry;
  };
  S.deleteEntry = async function (id) {
    const list = await S.listMaster(); const e = list.find(x => x.id === id); if (!e) return;
    if (e._key) await A.del('entries', e._key);
    for (const m of e.members) { await A.del('passes', m.token); }
    await A.del('master', id);
    const rest = list.filter(x => x.id !== id); const links = computeLinks(rest);
    for (const o of rest) { const l = JSON.stringify(links[o.id]); if (l !== (o._links || '[]')) await publish(o, links[o.id]); }
    await S.syncTeams(e.sport);
  };
  S.resetDevices = async function (id) { const e = (await S.listMaster()).find(x => x.id === id); if (e && e._key) await A.update('entries', e._key, { devices: {} }); };
  S.regenerateCode = async function (id) { const e = (await S.listMaster()).find(x => x.id === id); e.code = S.newCode(); await publish(e, JSON.parse(e._links || '[]')); return e.code; };

  /* ----- tournaments ----- */
  const kindOf = sport => (sport === 'football' ? 'football' : sport);
  S.getTournament = k => A.get('tournament', k);
  S.watchTournamentDoc = (k, cb) => A.watch('tournament', k, cb);
  S.saveTournament = async function (k, doc) { doc.rev = (doc.rev || 0) + 1; doc.updatedAt = Date.now(); await A.set('tournament', k, doc); return doc; };
  S.syncTeams = async function (sport) {
    const k = kindOf(sport); const list = (await S.listMaster()).filter(e => e.sport === sport);
    let doc = await A.get('tournament', k) || { teams: [], matches: [], seedOverride: {}, settings: E.defaultSettings(k === 'football' ? 'football' : 'pickle') };
    const old = {}; (doc.teams || []).forEach(t => old[t.id] = t);
    doc.teams = list.map(e => k === 'football' ? { id: e.id, name: e.name, group: (old[e.id] || {}).group || '' } : { id: e.id, name: e.name });
    await S.saveTournament(k, doc); return doc;
  };
  S.generateFixtures = async function (k) {
    const doc = await A.get('tournament', k); if (!doc) return null;
    if (k === 'football') { doc.teams.forEach((t, i) => { if (!t.group) t.group = 'ABC'[Math.floor(i / 4) % 3]; }); doc.matches = E.footballFixtures(doc.teams); }
    else doc.matches = E.pickleFixtures(doc.teams);
    doc.seedOverride = {};
    doc.matches = E.autoSchedule(k === 'football' ? 'football' : 'pickle', doc.matches, doc.settings || E.defaultSettings(k === 'football' ? 'football' : 'pickle'));
    return S.saveTournament(k, doc);
  };
  S.loadPlaceholders = async function () {
    const seed = root.GOP.seed.entries();
    for (const e of seed) { e.members.forEach(m => m.token = randStr(16)); await S.saveEntry(e); }
    for (const k of ['football', 'ps', 'pd']) await S.generateFixtures(k);
  };
  S.demoResults = async function () { // fills random plausible results for the group stage / round robin (testing aid)
    let s = 7; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (const k of ['football', 'ps', 'pd']) {
      const d = await A.get('tournament', k); if (!d) continue;
      d.matches.forEach(m => { if (m.stage === 'group') { m.status = 'final'; m.sa = Math.floor(r() * 5); m.sb = Math.floor(r() * 4); } else if (m.stage === 'rr') { m.status = 'final'; const w = r() > .5; m.sa = w ? 11 : Math.floor(r() * 10); m.sb = w ? Math.floor(r() * 10) : 11; } });
      await S.saveTournament(k, d);
    }
  };
  S.clearResults = async function () {
    for (const k of ['football', 'ps', 'pd']) { const d = await A.get('tournament', k); if (!d) continue; d.matches.forEach(m => { m.status = 'scheduled'; m.sa = null; m.sb = null; m.pa = null; m.pb = null; }); d.seedOverride = {}; await S.saveTournament(k, d); }
  };
  S.wipeEverything = async function () {
    const list = await S.listMaster();
    for (const e of list) { if (e._key) await A.del('entries', e._key); for (const m of e.members) await A.del('passes', m.token); await A.del('master', e.id); }
    for (const g of await A.list('gate')) await A.del('gate', g._id);
    for (const k of ['football', 'ps', 'pd']) await A.del('tournament', k);
  };

  /* ----- gate ----- */
  S.scan = async function (raw, how) {
    const token = String(raw || '').trim().toUpperCase().replace(/^GOP1[:.]/, '');
    if (!/^[A-Z0-9]{16}$/.test(token)) return { ok: false, reason: 'invalid' };
    return A.tx(async t => {
      const p = await t.get('passes', token); if (!p) return { ok: false, reason: 'invalid' };
      if (p.used) return { ok: false, reason: 'used', pass: p };
      const gk = gateKey(Object.assign({ token }, p)); const g = await t.get('gate', gk);
      if (g) return { ok: false, reason: 'person', pass: p, gate: g };
      const now = Date.now();
      t.update('passes', token, { used: true, usedAt: now, via: how || 'scan' });
      t.set('gate', gk, { at: now, entryId: p.entryId, entryName: p.entryName, name: p.name, enroll: p.enroll || '', token, sport: p.sport });
      return { ok: true, pass: Object.assign({}, p, { used: true, usedAt: now }) };
    });
  };
  S.undoAdmit = async function (token) {
    const p = await A.get('passes', token); if (!p) return; await A.update('passes', token, { used: false, usedAt: null }); await A.del('gate', gateKey(Object.assign({ token }, p)));
  };

  /* ----- backup ----- */
  S.exportAll = async function () { const o = { v: 1, at: Date.now(), master: await S.listMaster(), tournament: {} }; for (const k of ['football', 'ps', 'pd']) o.tournament[k] = await A.get('tournament', k); return o; };
  S.importAll = async function (o) {
    if (!o || o.v !== 1) throw new Error('This is not a GameOnn backup file.');
    await S.wipeEverything();
    for (const e of o.master) { delete e._id; delete e._key; delete e._links; await S.saveEntry(e); }
    for (const k of ['football', 'ps', 'pd']) if (o.tournament[k]) { const cur = await A.get('tournament', k); const d = o.tournament[k]; d.rev = (cur && cur.rev) || 0; await S.saveTournament(k, d); }
  };

  root.GOP.store = S;
})(window);
