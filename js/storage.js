// Saved data in the browser's localStorage: players (catches, stats, unlocked flies)
// and the all-time top list for each river stretch.
// Shape: { players: { [nameKey]: Player }, records: { [stretchId]: Record[] } }

const Store = {
  KEY: 'flugfiske.v1',
  data: null,

  init() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(this.KEY)); } catch (e) { d = null; }
    this.data = d && typeof d === 'object' ? d : {};
    this.data.players = this.data.players || {};
    this.data.records = this.data.records || {};
  },

  save() {
    try { localStorage.setItem(this.KEY, JSON.stringify(this.data)); }
    catch (e) { console.warn('Kunde inte spara', e); }
    if (typeof Account !== 'undefined') Account.schedule(); // an account's progress also goes to the database
  },

  // "Gammelgäddan" and " gammelgäddan " are the same player.
  keyFor(name) { return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('sv-SE'); },

  findPlayer(name) { return this.data.players[this.keyFor(name)] || null; },

  getOrCreatePlayer(name) {
    const key = this.keyFor(name);
    let p = this.data.players[key];
    if (!p) {
      p = this.data.players[key] = {
        key,
        name: name.trim().replace(/\s+/g, ' '),
        created: new Date().toISOString(),
        lastPlayed: null,
        stats: { casts: 0, takes: 0, landed: 0, lost: 0 },
        catches: [],   // newest first: { species, weight, fly, stretch, date }
        unlocked: [],  // fly ids unlocked by this player
      };
    }
    p.lastPlayed = new Date().toISOString();
    this.save();
    return p;
  },

  players() {
    return Object.values(this.data.players).sort((a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || ''));
  },

  // Top list for a stretch: listId 'all' or a species name ('Harr').
  records(stretchId, listId = 'all') {
    const all = (this.data.records[stretchId] || []).slice().sort((a, b) => b.weight - a.weight);
    return (listId === 'all' ? all : all.filter(r => r.species === listId)).slice(0, CONFIG.records.keep);
  },

  // Adds a catch. Keeps every entry that is in the top N overall or in its species' top N.
  // Returns its places (0-based, -1 = not on that list): { all, species }.
  addRecord(stretchId, entry) {
    this.data.records[stretchId] = (this.data.records[stretchId] || []).concat(entry);
    const all = this.records(stretchId), own = this.records(stretchId, entry.species);
    const keep = new Set([...all, ...RECORD_LISTS.slice(1).flatMap(l => this.records(stretchId, l.id))]);
    this.data.records[stretchId] = this.data.records[stretchId].filter(r => keep.has(r));
    this.save();
    return { all: all.indexOf(entry), species: own.indexOf(entry) };
  },
};
