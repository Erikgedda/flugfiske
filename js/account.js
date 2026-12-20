// Player accounts: username + password through Supabase Auth, progress saved in the `players` table.
// Supabase Auth wants an email address, so each username maps to a made-up address built from a hash
// of the name (no mail is ever sent: "Confirm email" is off in the project). See supabase-accounts.sql.

const Account = {
  SESSION_KEY: 'flugfiske.session',
  session: null,   // { access_token, refresh_token, expires_at, user: { id } }
  saveTimer: null,

  get available() { return Shared.enabled; },
  get signedIn() { return !!this.session; },

  async emailFor(name) {
    const bytes = new TextEncoder().encode(Store.keyFor(name));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    const hex = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
    return `p${hex}@${CONFIG.shared.emailDomain}`;
  },

  url(path) { return `${CONFIG.shared.url.replace(/\/$/, '')}${path}`; },

  async auth(path, body) {
    const res = await fetch(this.url(`/auth/v1/${path}`), {
      method: 'POST', headers: { apikey: CONFIG.shared.key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { const e = new Error(json.msg || json.error_description || json.message || `HTTP ${res.status}`); e.code = json.error_code || json.code; e.status = res.status; throw e; }
    return json;
  },

  keep(s) {
    if (!s || !s.access_token) throw new Error('Inget inloggningssvar');
    this.session = { access_token: s.access_token, refresh_token: s.refresh_token,
      expires_at: s.expires_at || Math.floor(Date.now() / 1000) + (s.expires_in || 3600),
      user: { id: s.user.id, name: (s.user.user_metadata && s.user.user_metadata.username) || (this.session && this.session.user.name) || null } };
    try { localStorage.setItem(this.SESSION_KEY, JSON.stringify(this.session)); } catch (e) { /* private mode */ }
  },

  forget() {
    this.session = null;
    try { localStorage.removeItem(this.SESSION_KEY); } catch (e) { /* ignore */ }
  },

  // A valid access token, refreshed when it is about to run out. null when signed out.
  async token() {
    if (!this.session) return null;
    if (this.session.expires_at - 60 < Date.now() / 1000) {
      try { this.keep(await this.auth('token?grant_type=refresh_token', { refresh_token: this.session.refresh_token })); }
      catch (e) { if (e.status) this.forget(); throw e; }
    }
    return this.session.access_token;
  },

  async rest(path, opts = {}) {
    const token = await this.token();
    const res = await fetch(this.url(`/rest/v1/${path}`), { ...opts, headers: {
      apikey: CONFIG.shared.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.message || `HTTP ${res.status}`); }
    const text = await res.text(); // 'return=minimal' answers 201 with an empty body
    return text ? JSON.parse(text) : null;
  },

  // ---------- sign up / in / out ----------
  async signUp(name, password, localPlayer) {
    name = name.trim().replace(/\s+/g, ' ');
    try { this.keep(await this.auth('signup', { email: await this.emailFor(name), password, data: { username: name } })); }
    catch (e) { throw this.explain(e); }
    // Bring this device's progress for the same name into the new account.
    const p = localPlayer ? JSON.parse(JSON.stringify(localPlayer)) : null;
    const player = this.blankPlayer(name, p);
    await this.rest('players', { method: 'POST', headers: { Prefer: 'return=minimal' },
      body: JSON.stringify({ id: this.session.user.id, name, key: player.key, data: this.dataOf(player) }) });
    return { player, imported: p ? p.stats.landed : 0 };
  },

  async signIn(name, password) {
    try { this.keep(await this.auth('token?grant_type=password', { email: await this.emailFor(name), password })); }
    catch (e) { throw this.explain(e); }
    return this.loadPlayer();
  },

  // Signed in from an earlier visit: refresh the session and load the player.
  async resume() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(this.SESSION_KEY)); } catch (e) { s = null; }
    if (!s) return null;
    this.session = s;
    try { return await this.loadPlayer(); }
    catch (e) { if (!this.session) return null; throw e; }
  },

  async loadPlayer() {
    const rows = await this.rest(`players?select=name,key,data&id=eq.${this.session.user.id}`);
    let r = rows[0];
    if (!r) { // account created but its row was never written (e.g. the network dropped): create it now
      const name = this.session.user.name;
      if (!name) { this.forget(); throw new Error('Kontot saknar spelardata.'); }
      r = { name, key: Store.keyFor(name), data: {} };
      await this.rest('players', { method: 'POST', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ id: this.session.user.id, name, key: r.key, data: {} }) });
    }
    const player = this.blankPlayer(r.name, r.data);
    player.lastPlayed = new Date().toISOString();
    return player;
  },

  async signOut(player) {
    const s = this.session;
    await this.flush(player); // the player is already gone from Game: save it as it was
    if (this.session !== s) return; // someone signed in again meanwhile: keep that session
    const token = s && s.access_token;
    this.forget();
    if (token) fetch(this.url('/auth/v1/logout'), { method: 'POST', headers: { apikey: CONFIG.shared.key, Authorization: `Bearer ${token}` } }).catch(() => {});
  },

  // ---------- progress ----------
  blankPlayer(name, d) {
    d = d || {};
    return {
      key: Store.keyFor(name), name, account: true,
      created: d.created || new Date().toISOString(), lastPlayed: d.lastPlayed || null,
      stats: Object.assign({ casts: 0, takes: 0, landed: 0, lost: 0 }, d.stats),
      catches: d.catches || [], unlocked: d.unlocked || [],
    };
  },
  dataOf(p) { return { created: p.created, lastPlayed: p.lastPlayed, stats: p.stats, catches: p.catches, unlocked: p.unlocked }; },

  // Called on every Store.save(): the account's row is written a moment later, once per burst.
  schedule() {
    if (!this.session || !Game.player || !Game.player.account) return;
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flush(), 1500);
  },
  async flush(player = Game.player) {
    clearTimeout(this.saveTimer); this.saveTimer = null;
    if (!this.session || !player || !player.account) return;
    try {
      await this.rest(`players?id=eq.${this.session.user.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' },
        body: JSON.stringify({ data: this.dataOf(player), updated_at: new Date().toISOString() }) });
      this.unsaved = false;
    } catch (e) {
      console.warn('Kunde inte spara till kontot', e);
      this.unsaved = true;
      if (player === Game.player) this.saveTimer = setTimeout(() => this.flush(), 15000); // try again later
    }
  },

  explain(e) {
    const m = (e.message || '').toLowerCase();
    if (e.code === 'user_already_exists' || m.includes('already registered')) return new Error('Namnet är upptaget. Välj ett annat, eller logga in om det är ditt.');
    if (e.code === 'invalid_credentials' || m.includes('invalid login')) return new Error('Fel namn eller lösenord.');
    if (e.code === 'weak_password' || m.includes('password should be')) return new Error('Lösenordet måste vara minst 6 tecken.');
    if (e.code === 'over_request_rate_limit' || e.status === 429) return new Error('För många försök just nu. Vänta en stund och försök igen.');
    if (!e.status) return new Error('Får ingen kontakt med servern. Kontrollera nätet.');
    return new Error(`Det gick inte: ${e.message}`);
  },
};
