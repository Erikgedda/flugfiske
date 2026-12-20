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

  records(stretchId) { return this.data.records[stretchId] || []; },

  // Adds a catch to the stretch's top list. Returns its place (0-based) or -1 if it did not make the list.
  addRecord(stretchId, entry) {
    const list = (this.data.records[stretchId] = this.records(stretchId).concat(entry));
    list.sort((a, b) => b.weight - a.weight);
    list.length = Math.min(list.length, CONFIG.records.keep);
    this.save();
    return list.indexOf(entry);
  },
};
