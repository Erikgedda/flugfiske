// Shared top list: every landed fish goes to a Supabase table that all players read.
// Without a configured project (CONFIG.shared.url/key empty), or when the database
// cannot be reached, the game falls back to the local top list in Store.
//
// Table (see README): catches(id, created_at, stretch, name, player, species, weight, fly)

const Shared = {
  lists: null,       // latest top lists for the current stretch: { all: [...], Harr: [...], ... }, or null
  get list() { return this.lists && this.lists.all; },
  failed: false,     // last request failed: the panel shows the local list instead
  timer: null,

  get enabled() { return !!(CONFIG.shared.url && CONFIG.shared.key); },

  headers(extra) {
    const k = CONFIG.shared.key;
    const h = { apikey: k, 'Content-Type': 'application/json', ...extra };
    if (k.startsWith('eyJ')) h.Authorization = `Bearer ${k}`; // legacy anon key (JWT)
    return h;
  },

  endpoint(query) { return `${CONFIG.shared.url.replace(/\/$/, '')}/rest/v1/catches${query || ''}`; },

  async refresh(stretchId) {
    if (!this.enabled) return null;
    try {
      const fetchList = async listId => {
        const q = `?select=id,created_at,name,player,species,weight,fly&stretch=eq.${encodeURIComponent(stretchId)}` +
          (listId === 'all' ? '' : `&species=eq.${encodeURIComponent(listId)}`) +
          `&order=weight.desc,created_at.asc&limit=${CONFIG.records.keep}`;
        const res = await fetch(this.endpoint(q), { headers: this.headers() });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()).map(r => ({ id: r.id, name: r.name, player: r.player, species: r.species,
          weight: Number(r.weight), fly: r.fly, date: r.created_at }));
      };
      const lists = await Promise.all(RECORD_LISTS.map(l => fetchList(l.id)));
      this.lists = Object.fromEntries(RECORD_LISTS.map((l, i) => [l.id, lists[i]]));
      this.failed = false;
    } catch (e) {
      console.warn('Gemensam topplista gick inte att läsa', e);
      this.failed = true;
    }
    HUD.update();
    return this.lists;
  },

  // Saves a landed fish and returns its places { all, species } (0-based, -1 = not on that list),
  // or null if the database could not be reached.
  async submit(stretchId, entry) {
    if (!this.enabled) return null;
    try {
      const token = await Account.token(); // only signed-in players can add to the shared list
      if (!token) return null;
      const res = await fetch(this.endpoint(), {
        method: 'POST',
        headers: { ...this.headers({ Prefer: 'return=representation' }), Authorization: `Bearer ${token}` },
        body: JSON.stringify({ stretch: stretchId, name: entry.name, player: entry.player,
          species: entry.species, weight: Math.round(entry.weight * 100) / 100, fly: entry.fly }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const [row] = await res.json();
      const lists = await this.refresh(stretchId);
      if (!lists || this.failed) return null;
      const at = l => (l || []).findIndex(r => r.id === row.id);
      return { all: at(lists.all), species: at(lists[entry.species]) };
    } catch (e) {
      console.warn('Kunde inte spara till den gemensamma topplistan', e);
      this.failed = true;
      HUD.update();
      return null;
    }
  },

  start(stretchId) {
    if (!this.enabled) return;
    this.refresh(stretchId);
    clearInterval(this.timer);
    this.timer = setInterval(() => this.refresh(stretchId), CONFIG.shared.refreshEvery * 1000);
  },
};
