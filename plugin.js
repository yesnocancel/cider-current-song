// Go to Current Song — Cmd+L as in Apple Music.
// Opens the album or playlist the current song is playing from and scrolls to the song. If it is playing
// from anything else (a station, the Songs list, a search result), opens the song's album.
// Plain JavaScript, no build step. Edit and reload Cider to apply changes.

const ID = 'yesnocancel.current-song';
const NAME = 'Go to Current Song';
const IS_MAC = /mac/i.test(navigator.platform);
const PAGE_TIMEOUT = 8000; // how long to wait for the page's tracks
const ROW = '[data-playlist-track-index], [data-album-track-index]';
const CSS = `
@keyframes current-song-flash{from{background-color:color-mix(in srgb,var(--keyColor,#fa2d48) 45%,transparent)}}
.current-song-flash{animation:current-song-flash 1.6s ease-out}
`;

const app = () => window.CiderApp;
const PS = () => window.__PLUGINSYS__;
const store = () => PS()?.Stores?.appleMusicStore;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const notify = (subtitle, type = 'info') => { try { PS().Notifications.notify({ title: NAME, subtitle, type }); } catch {} };
const cleanPath = (p) => (p || '').split('?')[0].replace(/\/$/, '');
const currentPath = () => { try { return cleanPath(app().PodRouter().currentPath); } catch { return ''; } };

// ---------- where is the song playing from? ----------
function currentEntry() {
  const s = store();
  const entry = s?.queue?.[s.queuePosition];
  const track = s?.nowPlayingItem ?? entry?.track;
  return track ? { entry, track } : null;
}

// Library ids start with "l." (albums) and "p." (playlists); catalog playlists start with "pl.".
function containerPath(c) {
  if (!c?.id) return null;
  const id = String(c.id);
  if (c.type === 'album') return `/am/container/${id.startsWith('l.') ? 'library-album' : 'album'}/${id}`;
  if (c.type === 'playlist') return id.startsWith('p.') ? `/am/container/library-playlist/${id}/` : `/am/container/playlist/${id}`;
  return null;
}

async function albumPath({ entry, track }) {
  const known = containerPath(entry?.albumContainer);
  if (known) return known;
  const related = track.relationships?.albums?.data?.[0]?.id;
  if (related) return containerPath({ type: 'album', id: related });
  const pp = track.attributes?.playParams;
  const kind = /music-?video/i.test(track.type ?? pp?.kind ?? '') ? 'music-videos' : 'songs';
  const ids = [track.id, pp?.id, pp?.catalogId].filter(Boolean).map(String);
  const libraryId = ids.find((id) => id.startsWith('i.'));
  const catalogId = ids.find((id) => /^\d+$/.test(id));
  const urls = [
    libraryId && `/v1/me/library/${kind}/${libraryId}/albums`,
    catalogId && `/v1/catalog/$STOREFRONT/${kind}/${catalogId}/albums`,
  ].filter(Boolean);
  for (const url of urls) {
    try {
      const id = (await app().v3(url))?.data?.data?.[0]?.id;
      if (id) return containerPath({ type: 'album', id });
    } catch (err) { console.warn('[current-song] album lookup failed', url, err); }
  }
  return null;
}

// ---------- scroll to the song ----------
function trackIds({ entry, track }) {
  const ids = new Set();
  for (const t of [entry?.track, track]) {
    const pp = t?.attributes?.playParams;
    for (const id of [t?.id, pp?.id, pp?.catalogId]) if (id) ids.add(String(id));
  }
  return ids;
}

// The song's likely position in the list. Only a starting point: the list may be sorted differently.
function guessIndex(entry) {
  const s = store(), id = entry?.containerContext?.id;
  if (!id) return -1;
  const order = s.queueOriginal?.length ? s.queueOriginal : s.queue;
  return order
    .filter((e) => e.containerContext?.id === id && !e.containerContext.isManuallyQueued)
    .findIndex((e) => (entry.uid ? e.uid === entry.uid : e === entry));
}

const rowIndex = (row) => Number(row.dataset.playlistTrackIndex ?? row.dataset.albumTrackIndex);
const visibleRows = (ignore) => [...document.querySelectorAll(ROW)].filter((r) => r.getClientRects().length && !ignore?.has(r));
const rowId = (row) => row.dataset.itemId ?? row.querySelector('[data-item-id]')?.dataset.itemId;

function scrollerOf(row) {
  for (let e = row.parentElement; e; e = e.parentElement) {
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll|overlay/.test(getComputedStyle(e).overflowY)) return e;
  }
  return null;
}

let run = 0; // a new key press, or the user scrolling, cancels the search in progress
async function reveal(path, ids, guess, oldRows) {
  const me = ++run;
  const cancel = () => { if (run === me) run++; };
  const events = ['wheel', 'pointerdown', 'touchstart'];
  events.forEach((t) => window.addEventListener(t, cancel, { capture: true, passive: true }));
  try {
    // Until the new page has replaced the old one, the old page's rows are still in the document.
    const start = performance.now();
    let rows = [];
    for (;;) {
      if (run !== me) return;
      const waited = performance.now() - start;
      if (currentPath() === cleanPath(path)) rows = visibleRows(waited < 1500 ? oldRows : null);
      if (rows.length) break;
      if (waited > PAGE_TIMEOUT) return;
      await sleep(50);
    }
    const ignore = performance.now() - start < 1500 ? oldRows : null;
    const find = () => visibleRows(ignore).find((r) => ids.has(rowId(r)));
    let row = find();

    // Long lists only render the rows near the viewport: try the likely position, then go through the list.
    const scroller = scrollerOf(rows[0]);
    if (!row && scroller) {
      const before = scroller.scrollTop;
      const at = async (top) => { scroller.scrollTop = top; await sleep(40); return run === me ? find() : null; };
      if (guess >= 0) {
        const r = rows[0].getBoundingClientRect(), box = scroller.getBoundingClientRect();
        row = await at(before + r.top - box.top + (guess - rowIndex(rows[0])) * r.height - scroller.clientHeight / 2);
      }
      for (let top = 0; !row && run === me && top < scroller.scrollHeight; top += scroller.clientHeight * 0.9) row = await at(top);
      if (!row && run === me) scroller.scrollTop = before;
    }
    if (!row || run !== me) return;

    row.scrollIntoView({ block: 'center' });
    await sleep(250); // a page that is still settling can move the row or render it anew
    if (run !== me) return;
    row = find() ?? row;
    row.scrollIntoView({ block: 'center' });
    row.classList.remove('current-song-flash');
    void row.offsetWidth; // restart the animation
    row.classList.add('current-song-flash');
    setTimeout(() => row.classList.remove('current-song-flash'), 1700);
  } finally {
    events.forEach((t) => window.removeEventListener(t, cancel, { capture: true }));
  }
}

async function goToCurrentSong() {
  try {
    const now = currentEntry();
    if (!now) { notify('Nothing is playing.'); return; }
    const me = ++run;
    const path = containerPath(now.entry?.containerContext) ?? await albumPath(now);
    if (run !== me) return;
    if (!path) { notify('No album or playlist found for this song.', 'warning'); return; }
    const samePage = currentPath() === cleanPath(path);
    const oldRows = samePage ? null : new Set(document.querySelectorAll(ROW));
    if (!samePage) app().pluginRouter.push(path);
    await reveal(path, trackIds(now), guessIndex(now.entry), oldRows);
  } catch (err) {
    console.error('[current-song] failed', err);
    notify('Could not open the current song: ' + (err?.message ?? err), 'warning');
  }
}

function onKeydown(e) {
  if (e.code !== 'KeyL' && e.key?.toLowerCase() !== 'l') return;
  if (e.shiftKey || e.altKey || (IS_MAC ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey)) return;
  // Runs before Cider's own shortcuts. On Windows and Linux Ctrl+L would open Listen Now.
  e.preventDefault(); e.stopImmediatePropagation();
  if (!e.repeat) goToCurrentSong();
}

function setup() {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style);
  window.addEventListener('keydown', onKeydown, true);
  PS()?.Components?.MainMenu?.addMenuItem?.({ label: NAME, onClick: goToCurrentSong });
  console.log('[current-song] ready');
}

export default {
  ce_prefix: 'current-song',
  identifier: ID,
  name: NAME,
  description: 'Cmd+L (Ctrl+L on Windows and Linux) opens the album or playlist the current song is playing from and scrolls to the song, like in Apple Music.',
  version: '1.0.0',
  author: 'Fabian Hartmann',
  repo: 'https://github.com/yesnocancel/cider-current-song',
  pluginKitVersion: '4',
  entry: { 'plugin.js': { type: 'main' } },
  setup() {
    try { setup(); } catch (err) { console.error('[current-song] setup failed', err); }
  },
};
