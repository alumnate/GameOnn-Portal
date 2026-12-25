/* Shared UI helpers */
(function (root) {
  const U = {};
  U.$ = (s, r) => (r || document).querySelector(s);
  U.$$ = (s, r) => [...(r || document).querySelectorAll(s)];
  U.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.sleep = ms => new Promise(r => setTimeout(r, ms));
  U.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.documentElement.classList.add('js');
  let tt; U.toast = function (msg, bad) { let t = U.$('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); } t.textContent = msg; t.classList.toggle('bad', !!bad); t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); };
  let locks = 0; U.lock = () => { if (locks++ === 0) document.body.classList.add('locked'); }; U.unlock = () => { if (--locks <= 0) { locks = 0; document.body.classList.remove('locked'); } };
  U.splitFold = function (el) {
    if (el.dataset.split) return; el.dataset.split = '1'; const txt = el.textContent.replace(/\s+/g, ' ').trim(); let i = 0; el.innerHTML = '';
    txt.split(' ').forEach((w, wi) => { if (wi) el.appendChild(document.createTextNode(' ')); const ws = document.createElement('span'); ws.className = 'w'; [...w].forEach(ch => { const c = document.createElement('span'); c.className = 'c'; c.textContent = ch; c.style.setProperty('--i', Math.min(i++, 40)); ws.appendChild(c); }); el.appendChild(ws); });
    el.setAttribute('aria-label', txt);
  };
  U.fold = (scope, on) => U.$$('.fold', scope).forEach(el => { U.splitFold(el); requestAnimationFrame(() => el.classList.toggle('in', on !== false)); });
  U.observe = function (scope) { const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) e.target.classList.add('in'); }), { threshold: .12 }); U.$$('.rise,.fold', scope).forEach(el => { if (el.classList.contains('fold')) U.splitFold(el); io.observe(el); }); };
  U.loader = function (after) { const l = U.$('#loader'); if (!l) { after && after(); return; } if (U.reduce) { l.remove(); after && after(); return; } setTimeout(() => { l.classList.add('done'); setTimeout(() => after && after(), 550); setTimeout(() => l.remove(), 1400); }, 1150); };
  U.qr = function (text, cell) { const q = root.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: cell || 4, margin: 0, scalable: true }); };
  U.modal = id => { const m = U.$('#' + id); return { el: m, open() { m.classList.add('open'); U.lock(); }, close() { if (m.classList.contains('open')) { m.classList.remove('open'); U.unlock(); } } }; };
  U.bindModal = function (id) { const m = U.modal(id); U.$$('[data-mclose]', m.el).forEach(b => b.addEventListener('click', m.close)); return m; };
  U.ago = ts => { if (!ts) return ''; const d = new Date(ts); const h = d.getHours(), mi = d.getMinutes(); return `${h % 12 || 12}:${String(mi).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
  U.confirm = function (title, text, okLabel, danger) {
    return new Promise(res => {
      let m = U.$('#confirmM'); if (!m) { m = document.createElement('div'); m.id = 'confirmM'; m.className = 'modal'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.style.zIndex = 450; m.innerHTML = '<div class="scrim"></div><div class="box" style="width:min(100%,460px)"><h3 id="cT"></h3><p id="cP" style="color:#c3c8b9;margin-top:12px"></p><div class="acts"><button class="btn btn-ghost" id="cNo">Cancel</button><button class="btn btn-pink" id="cYes"></button></div></div>'; document.body.appendChild(m); }
      U.$('#cT', m).textContent = title; U.$('#cP', m).textContent = text; const y = U.$('#cYes', m); y.textContent = okLabel || 'Confirm'; y.className = 'btn ' + (danger ? 'btn-red' : 'btn-pink');
      const done = v => { m.classList.remove('open'); y.onclick = n.onclick = null; U.unlock(); res(v); }; const n = U.$('#cNo', m); y.onclick = () => done(true); n.onclick = () => done(false); U.$('.scrim', m).onclick = () => done(false);
      m.classList.add('open'); U.lock(); setTimeout(() => n.focus(), 40);
    });
  };
  root.GOP = root.GOP || {}; root.GOP.ui = U;
})(window);
