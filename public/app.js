// Connects the order book page (index.html) to this app's own server (/api).
// It provides window.claude.use('db' | 'user' | 'assets'), the same interface the page was written for,
// so the page itself barely changes. Data refreshes every few seconds so all outlets stay in step.
(function () {
  'use strict';

  const POLL_MS = 5000;

  async function api(url, opt) {
    opt = opt || {};
    const headers = Object.assign({ 'content-type': 'application/json' }, opt.headers || {});
    const r = await fetch(url, Object.assign({ credentials: 'same-origin' }, opt, { headers }));
    if (r.status === 401) { location.href = '/login.html'; throw new Error('Please sign in.'); }
    let j = {};
    try { j = await r.json(); } catch (e) { /* empty */ }
    if (!r.ok) throw new Error(j.error || ('Server error ' + r.status));
    return j;
  }

  const meP = fetch('/api/me', { credentials: 'same-origin' })
    .then(r => (r.ok ? r.json() : null))
    .catch(() => null)
    .then(me => {
      if (!me) { location.replace('/login.html'); return null; }
      window.DJ_ME = me;
      setup(me);
      return me;
    });

  // ---------- live refresh ----------
  const subs = new Set();
  async function poll(s) {
    try {
      const j = await api(s.url);
      const str = JSON.stringify(j);
      if (str !== s.last) { s.last = str; s.fn(j); }
      s.failed = false;
    } catch (e) {
      if (!s.failed && s.err) s.err(e);
      s.failed = true;
    }
  }
  function pollAll() { subs.forEach(poll); }
  setInterval(() => { if (!document.hidden) pollAll(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) pollAll(); });

  function subscribe(url, map, fn, err) {
    const s = { url, fn: j => fn(map(j)), err, last: null };
    subs.add(s);
    poll(s);
    return () => subs.delete(s);
  }
  const collSnap = j => ({ docs: (j.docs || []).map(d => ({ id: d.id, data: () => d.data })), metadata: { fromCache: false } });
  const docSnap = j => ({ id: j.id, exists: !!j.exists, data: () => (j.exists ? j.data : undefined), metadata: { fromCache: false } });
  const enc = encodeURIComponent;

  const db = Object.freeze({
    collection(name) {
      const url = '/api/docs?coll=' + enc(name);
      return {
        onSnapshot: (fn, err) => subscribe(url, collSnap, fn, err),
        get: async () => collSnap(await api(url)),
      };
    },
    doc(path) {
      const url = '/api/docs?path=' + enc(path);
      return {
        onSnapshot: (fn, err) => subscribe(url, docSnap, fn, err),
        get: async () => docSnap(await api(url)),
        set: async data => { await api(url, { method: 'PUT', body: JSON.stringify({ data }) }); setTimeout(pollAll, 30); },
        delete: async () => { await api(url, { method: 'DELETE' }); setTimeout(pollAll, 30); },
      };
    },
  });

  function userNs(me) {
    return Object.freeze({
      isOwner: async () => me.role === 'hq',
      canEdit: async () => me.role === 'hq',
      can: async () => true,
      id: async () => me.id,
      me: async () => ({ id: me.id, name: me.name }),
      profiles: async ids => {
        const out = {};
        (ids || []).forEach(id => {
          const [role, outlet, ...rest] = String(id).split(':');
          const name = rest.join(':');
          out[id] = { id, name: name ? name + (role === 'hq' ? ' (HQ)' : outlet ? ' (' + outlet + ')' : '') : '' };
        });
        return out;
      },
    });
  }

  const assets = Object.freeze({
    upload: async blob => {
      const r = await fetch('/api/upload', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/octet-stream', 'x-file-type': blob.type || 'application/octet-stream' },
        body: blob,
      });
      if (r.status === 401) { location.href = '/login.html'; throw new Error('Please sign in.'); }
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || 'Upload failed');
      return j;
    },
  });

  window.claude = Object.freeze({
    use: async name => {
      const me = await meP;
      if (!me) return null;
      if (name === 'db') return db;
      if (name === 'user') return userNs(me);
      if (name === 'assets') return assets;
      return null;
    },
  });

  // ---------- signed-in bar, outlet lock ----------
  const slug = n => n.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

  function setup(me) {
    const css = document.createElement('style');
    css.textContent = '.djbar{background:#3a0508;color:#ffe3de;font:14px/1.4 Inter,system-ui,sans-serif;padding:6px 16px;display:flex;gap:12px;align-items:center;justify-content:flex-end;flex-wrap:wrap}'
      + '.djbar b{color:#f5b800}.djbar button{background:transparent;color:#fff;border:1.5px solid rgba(255,255,255,.4);border-radius:8px;min-height:32px;padding:0 12px;font:600 13px Inter,sans-serif;cursor:pointer}'
      + (me.role === 'outlet' ? '#obAll,.tabs button[data-v=menu],#oDel,#clearSamples{display:none!important}' : '');
    document.head.appendChild(css);

    const addBar = () => {
      const bar = document.createElement('div');
      bar.className = 'djbar';
      const who = document.createElement('span');
      who.append('Signed in as 已登录: ');
      const b = document.createElement('b');
      b.textContent = me.name;
      who.append(b, ' · ' + (me.role === 'hq' ? 'HQ 总部' : me.outlet + ' outlet 门市'));
      const out = document.createElement('button');
      out.type = 'button';
      out.textContent = 'Sign out 登出';
      out.onclick = async () => { try { await fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }); } catch (e) {} location.href = '/login.html'; };
      bar.append(who, out);
      document.body.prepend(bar);
    };
    if (document.body) addBar(); else document.addEventListener('DOMContentLoaded', addBar);

    if (me.role === 'outlet') {
      const s = slug(me.outlet);
      const lock = () => {
        const h = location.hash.slice(1).toLowerCase();
        if (h !== s && !h.startsWith(s + '-')) {
          const view = ['orders', 'prep', 'payments', 'sales'].find(v => h === v || h.endsWith('-' + v)) || 'orders';
          location.hash = s + '-' + view;
        }
      };
      lock();
      window.addEventListener('hashchange', lock);
    }
  }
})();
