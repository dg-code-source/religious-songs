(function () {
  'use strict';

  const DATA = window.GURBANI_DATA;
  if (!DATA || !Array.isArray(DATA.shabads)) {
    console.error('GURBANI_DATA missing');
    return;
  }

  const GLOSSARY = window.GURBANI_GLOSSARY && typeof window.GURBANI_GLOSSARY === 'object'
    ? window.GURBANI_GLOSSARY
    : {};
  const HAS_GLOSSARY = Object.keys(GLOSSARY).length > 0;
  const GURBANI_TOKEN_RE = /([\u0900-\u0963\u0971-\u097F]+|ੴ)/g;

  const STORAGE_BOOKMARKS = 'gurbani_bookmarks_v1';
  const STORAGE_THEME = 'gurbani_theme';
  const STORAGE_FONT = 'gurbani_font_size';
  const STORAGE_VIEW = 'gurbani_view_mode';
  const STORAGE_PRINT_PREFS = 'gurbani_print_prefs_v1';

  const PRINT_SIZE_CONFIG = {
    A4: { label: 'A4', cssSize: '210mm 297mm', margin: '15mm', marginFooter: '15mm 15mm 18mm', pageNumSize: '8pt', cutout: false },
    A5: { label: 'A5', cssSize: '148mm 210mm', margin: '10mm', marginFooter: '10mm 10mm 13mm', pageNumSize: '7pt', cutout: false },
    A6: { label: 'A6', cssSize: '105mm 148mm', margin: '7.5mm', marginFooter: '7.5mm 7.5mm 10mm', pageNumSize: '6pt', cutout: false },
    A7: { label: 'A7', cssSize: '74mm 105mm', margin: '4.5mm', marginFooter: '4.5mm 4.5mm 7.5mm', pageNumSize: '4.8pt', cutout: true, cols: 2, rows: 2, perSheet: 4, tallLines: 24 },
    A8: { label: 'A8', cssSize: '52mm 74mm', margin: '3.5mm', marginFooter: '3.5mm 3.5mm 6mm', pageNumSize: '4pt', cutout: true, cols: 3, rows: 3, perSheet: 9, tallLines: 18 }
  };

  const FONT_MIN = 0.9;
  const FONT_MAX = 1.85;
  const FONT_DEFAULT = 1.18;
  const FONT_STEP = 0.1;

  const state = {
    tradition: 'all',
    collection: 'all',
    query: '',
    bookmarks: loadBookmarks(),
    viewMode: loadViewMode(),
    fontSize: loadFontSize(),
    filtered: [],
    readerIndex: -1,
    showRoman: false,
    activeWordEl: null,
    printOpen: false,
    printPrefs: loadPrintPrefs(),
    printScope: 'all',
    printRomanOverride: null,
    pdfManifest: null,
    pdfManifestPromise: null
  };

  // DOM Elements
  const els = {
    search: document.getElementById('search-input'),
    clearSearch: document.getElementById('clear-search'),
    traditionBar: document.getElementById('tradition-bar'),
    filterBar: document.getElementById('filter-bar'),
    container: document.getElementById('shabad-container'),
    resultsCount: document.getElementById('results-count'),
    collectionDesc: document.getElementById('collection-desc'),
    emptyState: document.getElementById('empty-state'),
    emptyMessage: document.getElementById('empty-message'),
    resetFilters: document.getElementById('reset-filters-btn'),
    fontDec: document.getElementById('font-dec'),
    fontInc: document.getElementById('font-inc'),
    fontPct: document.getElementById('font-pct'),
    viewToggle: document.getElementById('view-toggle'),
    viewToggleLabel: document.getElementById('view-toggle-label'),
    printPageBtn: document.getElementById('print-page-btn'),
    themeToggle: document.getElementById('theme-toggle'),
    statShabads: document.getElementById('stat-shabads'),
    statCollections: document.getElementById('stat-collections'),
    statLines: document.getElementById('stat-lines'),
    // Reader Modal
    modal: document.getElementById('reader-modal'),
    readerArticle: document.getElementById('reader-article'),
    readerPrev: document.getElementById('reader-prev'),
    readerNext: document.getElementById('reader-next'),
    readerPos: document.getElementById('reader-position'),
    readerFontDec: document.getElementById('reader-font-dec'),
    readerFontInc: document.getElementById('reader-font-inc'),
    readerBookmark: document.getElementById('reader-bookmark'),
    readerCopy: document.getElementById('reader-copy'),
    readerPrint: document.getElementById('reader-print'),
    readerClose: document.getElementById('reader-close'),
    // Word Meaning Popover
    wordPopover: document.getElementById('word-popover'),
    wpDev: document.getElementById('wp-dev'),
    wpClose: document.getElementById('wp-close'),
    wpRoman: document.getElementById('wp-roman'),
    wpSplit: document.getElementById('wp-split'),
    wpHiRow: document.getElementById('wp-hi-row'),
    wpHi: document.getElementById('wp-hi'),
    wpEnRow: document.getElementById('wp-en-row'),
    wpEn: document.getElementById('wp-en'),
    wpNote: document.getElementById('wp-note'),
    wpFreq: document.getElementById('wp-freq'),
    // Print Studio
    printModal: document.getElementById('print-modal'),
    printModalClose: document.getElementById('print-modal-close'),
    printScopeLabel: document.getElementById('print-scope-label'),
    printScopeGroup: document.getElementById('print-scope-group'),
    printCutoutGroup: document.getElementById('print-cutout-group'),
    printCutoutHint: document.getElementById('print-cutout-hint'),
    printPaginationGroup: document.getElementById('print-pagination-group'),
    printScaleDec: document.getElementById('print-scale-dec'),
    printScaleInc: document.getElementById('print-scale-inc'),
    printScalePct: document.getElementById('print-scale-pct'),
    printOptMeta: document.getElementById('print-opt-meta'),
    printOptRoman: document.getElementById('print-opt-roman'),
    printOptNotes: document.getElementById('print-opt-notes'),
    printOptHeader: document.getElementById('print-opt-header'),
    printPreviewStage: document.getElementById('print-preview-stage'),
    printPreviewMeta: document.getElementById('print-preview-meta'),
    printVectorTip: document.getElementById('print-vector-tip'),
    printCancelBtn: document.getElementById('print-cancel-btn'),
    printSaveHtmlBtn: document.getElementById('print-save-html-btn'),
    printSavePdfBtn: document.getElementById('print-save-pdf-btn'),
    printConfirmBtn: document.getElementById('print-confirm-btn'),
    printRoot: document.getElementById('print-root'),
    toast: document.getElementById('toast')
  };

  const collectionMap = new Map(DATA.collections.map(c => [c.id, c]));
  const gurbaniWordFreq = buildGurbaniWordFreq();

  let toastTimer = null;

  function loadBookmarks() {
    try {
      const raw = localStorage.getItem(STORAGE_BOOKMARKS);
      const arr = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveBookmarks() {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify([...state.bookmarks]));
    } catch {}
  }

  function loadFontSize() {
    try {
      const v = parseFloat(localStorage.getItem(STORAGE_FONT));
      if (!Number.isNaN(v) && v >= FONT_MIN && v <= FONT_MAX) return v;
    } catch {}
    return FONT_DEFAULT;
  }

  function applyFontSize(size) {
    const clamped = Math.max(FONT_MIN, Math.min(FONT_MAX, Math.round(size * 100) / 100));
    state.fontSize = clamped;
    document.documentElement.style.setProperty('--lyric-size', clamped + 'rem');
    const pct = Math.round((clamped / FONT_DEFAULT) * 100);
    els.fontPct.textContent = pct + '%';
    try {
      localStorage.setItem(STORAGE_FONT, String(clamped));
    } catch {}
  }

  function loadViewMode() {
    try {
      return localStorage.getItem(STORAGE_VIEW) === 'book' ? 'book' : 'grid';
    } catch {
      return 'grid';
    }
  }

  function applyViewMode(mode) {
    state.viewMode = mode;
    const isBook = mode === 'book';
    els.container.className = isBook ? 'shabad-book' : 'shabad-grid';
    els.viewToggle.setAttribute('aria-pressed', String(isBook));
    els.viewToggleLabel.textContent = isBook ? 'Card View' : 'Book View';
    try {
      localStorage.setItem(STORAGE_VIEW, mode);
    } catch {}
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function highlightText(text, query) {
    const safe = escapeHtml(text);
    if (!query) return safe;
    const tokens = query
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!tokens.length) return safe;
    const re = new RegExp('(' + tokens.join('|') + ')', 'gi');
    return safe.replace(re, '<mark>$1</mark>');
  }

  function buildGurbaniWordFreq() {
    const counts = new Map();
    DATA.shabads.forEach(s => {
      if ((s.tradition || 'gurbani') !== 'gurbani') return;
      s.stanzas.forEach(st => {
        st.split('\n').forEach((line, li) => {
          if (s.id === 'mool-mantar-japji-pauri-1' && li === 1) return;
          const trimmed = line.trim();
          if (trimmed.startsWith('(Returns to refrain:')) return;
          const cleaned = trimmed.replace('(repeated to close)', '');
          const matches = cleaned.match(GURBANI_TOKEN_RE);
          if (!matches) return;
          matches.forEach(tok => {
            counts.set(tok, (counts.get(tok) || 0) + 1);
          });
        });
      });
    });
    return counts;
  }

  function wrapGurbaniWords(text, query) {
    let out = '';
    let last = 0;
    GURBANI_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = GURBANI_TOKEN_RE.exec(text)) !== null) {
      if (m.index > last) {
        out += highlightText(text.slice(last, m.index), query);
      }
      const tok = m[0];
      if (Object.prototype.hasOwnProperty.call(GLOSSARY, tok)) {
        out +=
          '<span class="g-word" role="button" tabindex="0" data-word="' +
          escapeHtml(tok) + '">' + highlightText(tok, query) + '</span>';
      } else {
        out += highlightText(tok, query);
      }
      last = m.index + tok.length;
    }
    if (last < text.length) {
      out += highlightText(text.slice(last), query);
    }
    return out;
  }

  function formatLyricLine(line, query, clickableGurbani) {
    const trimmed = line.trim();
    if (trimmed.startsWith('(Returns to refrain:')) {
      return '<span class="refrain-cue">' + highlightText(line, query) + '</span>';
    }
    if (trimmed.endsWith('(repeated to close)')) {
      const cueIdx = line.lastIndexOf('(repeated to close)');
      const prefix = line.slice(0, cueIdx);
      const cue = line.slice(cueIdx);
      return (
        (clickableGurbani ? wrapGurbaniWords(prefix, query) : highlightText(prefix, query)) +
        '<span class="refrain-cue">' + highlightText(cue, query) + '</span>'
      );
    }
    return clickableGurbani ? wrapGurbaniWords(line, query) : highlightText(line, query);
  }

  function positionWordPopover(anchorEl) {
    const pop = els.wordPopover;
    if (!pop || !anchorEl) return;
    const r = anchorEl.getBoundingClientRect();
    const pw = Math.min(340, window.innerWidth - 24);
    const left = Math.max(12, Math.min(r.left, window.innerWidth - pw - 12));
    const below = r.bottom + 8;
    const ph = pop.offsetHeight || 160;
    const top = below + ph > window.innerHeight - 12 ? Math.max(12, r.top - ph - 8) : below;
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function hideWordPopover() {
    if (els.wordPopover) els.wordPopover.hidden = true;
    if (state.activeWordEl) {
      state.activeWordEl.classList.remove('active-word');
      state.activeWordEl = null;
    }
  }

  function showWordPopover(anchorEl) {
    if (!els.wordPopover || !anchorEl) return;
    if (state.activeWordEl === anchorEl && !els.wordPopover.hidden) {
      hideWordPopover();
      return;
    }

    const word = anchorEl.getAttribute('data-word') || anchorEl.textContent.trim();
    const entry = Object.prototype.hasOwnProperty.call(GLOSSARY, word) ? GLOSSARY[word] : null;
    const roman = entry ? (entry[0] || '') : '';
    const en = entry ? (entry[1] || '') : '';
    const hi = entry ? (entry[2] || '') : '';
    const split = entry && entry[3] ? entry[3] : '';

    if (state.activeWordEl) state.activeWordEl.classList.remove('active-word');
    state.activeWordEl = anchorEl;
    anchorEl.classList.add('active-word');

    els.wpDev.textContent = word;
    els.wpRoman.textContent = roman;
    els.wpRoman.hidden = !roman;
    els.wpSplit.textContent = split;
    els.wpSplit.hidden = !split;
    els.wpHi.textContent = hi;
    els.wpHiRow.hidden = !hi;
    els.wpEn.textContent = en;
    els.wpEnRow.hidden = !en;

    if (!hi && !en) {
      els.wpNote.textContent = 'No meaning entry available for this word yet.';
      els.wpNote.hidden = false;
    } else {
      els.wpNote.hidden = true;
    }

    const count = gurbaniWordFreq.get(word) || 0;
    if (count > 0) {
      els.wpFreq.textContent = 'Appears ' + count + ' time' + (count === 1 ? '' : 's') + ' across Gurbani archive';
      els.wpFreq.hidden = false;
    } else {
      els.wpFreq.hidden = true;
    }

    els.wordPopover.hidden = false;
    positionWordPopover(anchorEl);
  }

  function showToast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove('show'), 2200);
  }

  function getYouTubeIcon() {
    return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2C0 8.1 0 12 0 12s0 3.9.5 5.8a3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1C24 15.9 24 12 24 12s0-3.9-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>';
  }

  function getBookmarkIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
  }

  function getCopyIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
  }

  function copyShabad(shabad) {
    const lines = [shabad.titleHi + (shabad.titleEn ? ' (' + shabad.titleEn + ')' : '')];
    if (shabad.author) lines.push(shabad.author);
    if (shabad.artist) lines.push('Sung by: ' + shabad.artist);
    lines.push('');
    lines.push(shabad.stanzas.join('\n\n'));
    if (shabad.youtubeUrl) {
      lines.push('');
      lines.push('Listen: ' + shabad.youtubeUrl);
    } else if (shabad.sourceUrl) {
      lines.push('');
      lines.push('Reference: ' + shabad.sourceUrl);
    }
    const text = lines.join('\n');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast('Copied "' + shabad.titleEn + '"'),
        () => fallbackCopy(text, shabad.titleEn)
      );
    } else {
      fallbackCopy(text, shabad.titleEn);
    }
  }

  function fallbackCopy(text, title) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Copied "' + title + '"');
    } catch {
      showToast('Copy failed — please select text manually');
    }
    document.body.removeChild(ta);
  }

  function toggleBookmark(id) {
    if (state.bookmarks.has(id)) {
      state.bookmarks.delete(id);
      showToast('Removed from Saved');
    } else {
      state.bookmarks.add(id);
      showToast('Saved to bookmarks');
    }
    saveBookmarks();
    renderFilters();
    renderCards();
    if (state.readerIndex >= 0) syncReaderBookmark();
  }

  function getLinkIcon() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>';
  }

  function renderStats() {
    const totalLines = DATA.shabads.reduce((acc, s) => acc + (s.lineCount || 0), 0);
    els.statShabads.textContent = DATA.shabads.length + ' Songs';
    els.statCollections.textContent = DATA.collections.length + ' Collections';
    els.statLines.textContent = totalLines + ' Lines';
  }

  function renderFilters() {
    const gurbaniCount = DATA.shabads.filter(s => (s.tradition || 'gurbani') === 'gurbani').length;
    const bhajanCount = DATA.shabads.filter(s => s.tradition === 'bhajan').length;

    const traditionPills = [
      { id: 'all', label: 'All Songs', count: DATA.shabads.length },
      { id: 'gurbani', label: 'Gurbani', count: gurbaniCount },
      { id: 'bhajan', label: 'Bhajans & Mantras', count: bhajanCount },
      { id: 'saved', label: '★ Saved', count: state.bookmarks.size }
    ];

    els.traditionBar.innerHTML = traditionPills
      .map(p => {
        const active = state.tradition === p.id;
        return (
          '<button type="button" role="tab" aria-selected="' + active + '" ' +
          'class="filter-pill tradition-pill' + (active ? ' active' : '') + '" data-tradition="' + escapeHtml(p.id) + '">' +
          '<span>' + escapeHtml(p.label) + '</span>' +
          '<span class="pill-count">(' + p.count + ')</span>' +
          '</button>'
        );
      })
      .join('');

    els.traditionBar.querySelectorAll('.tradition-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.tradition = btn.getAttribute('data-tradition');
        state.collection = 'all';
        renderFilters();
        applyAndRender();
      });
    });

    const visibleCollections =
      state.tradition === 'saved'
        ? []
        : DATA.collections.filter(c => state.tradition === 'all' || c.tradition === state.tradition);

    if (!visibleCollections.length) {
      els.filterBar.classList.add('hidden');
      els.filterBar.innerHTML = '';
      return;
    }

    els.filterBar.classList.remove('hidden');
    const colBaseCount =
      state.tradition === 'all'
        ? DATA.shabads.length
        : state.tradition === 'gurbani'
          ? gurbaniCount
          : bhajanCount;

    const pills = [
      { id: 'all', label: 'All Collections', count: colBaseCount },
      ...visibleCollections.map(c => ({
        id: c.id,
        label: c.name.replace(' Playlist', '').replace(' Jukebox', ''),
        count: DATA.shabads.filter(s => s.collection === c.id).length
      }))
    ];

    els.filterBar.innerHTML = pills
      .map(p => {
        const active = state.collection === p.id;
        return (
          '<button type="button" role="tab" aria-selected="' + active + '" ' +
          'class="filter-pill sub-pill' + (active ? ' active' : '') + '" data-collection="' + escapeHtml(p.id) + '">' +
          '<span>' + escapeHtml(p.label) + '</span>' +
          '<span class="pill-count">(' + p.count + ')</span>' +
          '</button>'
        );
      })
      .join('');

    els.filterBar.querySelectorAll('.filter-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        state.collection = btn.getAttribute('data-collection');
        renderFilters();
        applyAndRender();
      });
    });
  }

  function matchesQuery(shabad, query) {
    if (!query) return true;
    const col = collectionMap.get(shabad.collection);
    const haystack = [
      shabad.titleHi,
      shabad.titleEn,
      shabad.author || '',
      shabad.artist || '',
      shabad.summary || '',
      shabad.note || '',
      col ? col.name + ' ' + col.nameHi : '',
      shabad.stanzas.join(' '),
      (shabad.romanStanzas || []).join(' ')
    ]
      .join(' ')
      .toLowerCase();
    return query
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .every(tok => haystack.includes(tok));
  }

  function applyAndRender() {
    hideWordPopover();
    const q = state.query.trim();
    state.filtered = DATA.shabads.filter(s => {
      const trad = s.tradition || 'gurbani';
      if (state.tradition === 'saved' && !state.bookmarks.has(s.id)) return false;
      if (state.tradition !== 'all' && state.tradition !== 'saved' && trad !== state.tradition) return false;
      if (state.collection !== 'all' && s.collection !== state.collection) return false;
      return matchesQuery(s, q);
    });

    // Update results bar
    if (state.tradition === 'saved') {
      els.resultsCount.textContent =
        state.filtered.length + ' saved item' + (state.filtered.length === 1 ? '' : 's');
      els.collectionDesc.textContent =
        state.bookmarks.size === 0
          ? 'Bookmark any song, shabad, or mantra to build your personal quick-read collection (stored in this browser).'
          : 'Your bookmarked items stored locally in this browser.';
    } else if (state.collection !== 'all') {
      const col = collectionMap.get(state.collection);
      els.resultsCount.textContent =
        'Showing ' + state.filtered.length + ' item' + (state.filtered.length === 1 ? '' : 's') +
        (q ? ' matching "' + q + '"' : '');
      els.collectionDesc.textContent = col ? col.description : '';
    } else {
      els.resultsCount.textContent =
        'Showing ' + state.filtered.length + ' of ' + DATA.shabads.length + ' songs & mantras' +
        (q ? ' matching "' + q + '"' : '');
      els.collectionDesc.textContent = q
        ? ''
        : 'Click any title to open the serene reader view, or switch to Book View for continuous reading.';
    }

    renderCards();
  }

  function renderCards() {
    const q = state.query.trim();
    if (state.filtered.length === 0) {
      els.container.innerHTML = '';
      els.emptyState.classList.remove('hidden');
      els.emptyMessage.textContent =
        state.tradition === 'saved' && state.bookmarks.size === 0
          ? 'Tap the bookmark icon on any item to save it here for quick reading.'
          : 'Try a different search term or switch back to all collections.';
      return;
    }

    els.emptyState.classList.add('hidden');
    const isBook = state.viewMode === 'book';

    els.container.innerHTML = state.filtered
      .map((s, idx) => {
        const col = collectionMap.get(s.collection);
        const bookmarked = state.bookmarks.has(s.id);
        const ytLabel = s.timestamp ? 'Listen (' + s.timestamp + ')' : 'Listen';

        const metaParts = [];
        if (s.author) metaParts.push('<span>' + highlightText(s.author, q) + '</span>');
        if (s.artist) metaParts.push('<span>' + highlightText(s.artist, q) + '</span>');

        const isGurbani = (s.tradition || 'gurbani') === 'gurbani';
        const isMeaningPair = s.id === 'mool-mantar-japji-pauri-1';
        let lyricsHtml = '';
        if (isBook) {
          const hintHtml = isGurbani && HAS_GLOSSARY
            ? '<p class="book-word-hint no-print">Tap any underlined word for Hindi &amp; English meaning</p>'
            : '';
          lyricsHtml =
            hintHtml +
            s.stanzas
              .map((st, si) => {
                const sec = s.sections && s.sections[si];
                const labelHtml = sec
                  ? '<a class="book-section-label" href="' + escapeHtml(sec.url || s.youtubeUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(sec.label) + '</a>'
                  : '';
                const lines = st
                  .split('\n')
                  .map((line, li) => formatLyricLine(line, q, isGurbani && !(isMeaningPair && li === 1)))
                  .join('\n');
                return labelHtml + '<p class="book-stanza">' + lines + '</p>';
              })
              .join('');
        } else {
          const previewRaw = s.stanzas.slice(0, 2).join('\n');
          const previewLines = previewRaw
            .split('\n')
            .map(line => formatLyricLine(line, q, false))
            .join('\n');
          lyricsHtml = '<p class="card-preview clamped">' + previewLines + '</p>';
        }

        const altLinksHtml = (s.altLinks || [])
          .map(
            a =>
              '<a class="yt-link" href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer">' +
              getYouTubeIcon() + '<span>' + escapeHtml(a.label) + '</span></a>'
          )
          .join('');

        const primaryLinkHtml = s.youtubeUrl
          ? '<a class="yt-link" href="' + escapeHtml(s.youtubeUrl) + '" target="_blank" rel="noopener noreferrer">' +
              getYouTubeIcon() + '<span>' + escapeHtml(ytLabel) + '</span></a>'
          : (s.sourceUrl
              ? '<a class="yt-link ref-link" href="' + escapeHtml(s.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' +
                  getLinkIcon() + '<span>' + escapeHtml(s.sourceLabel || 'Reference') + '</span></a>'
              : '');

        return (
          '<article class="shabad-card" data-id="' + escapeHtml(s.id) + '" data-idx="' + idx + '">' +
            '<div class="card-top">' +
              '<span class="collection-badge">' + escapeHtml(col ? col.nameHi : s.collection) + '</span>' +
              '<div class="card-quick-actions">' +
                '<button type="button" class="card-icon-btn js-bookmark' + (bookmarked ? ' bookmarked' : '') + '" ' +
                  'data-id="' + escapeHtml(s.id) + '" title="' + (bookmarked ? 'Remove bookmark' : 'Bookmark shabad') + '" ' +
                  'aria-label="' + (bookmarked ? 'Remove bookmark' : 'Bookmark shabad') + '">' +
                  getBookmarkIcon() +
                '</button>' +
                '<button type="button" class="card-icon-btn js-copy" data-id="' + escapeHtml(s.id) + '" ' +
                  'title="Copy lyrics" aria-label="Copy lyrics">' +
                  getCopyIcon() +
                '</button>' +
              '</div>' +
            '</div>' +
            '<h2 class="card-title-hi js-open-reader" data-idx="' + idx + '">' + highlightText(s.titleHi, q) + '</h2>' +
            '<p class="card-title-en">' + highlightText(s.titleEn, q) + '</p>' +
            (metaParts.length ? '<div class="card-meta">' + metaParts.join(' &middot; ') + '</div>' : '') +
            (isBook
              ? '<div class="card-preview">' + lyricsHtml + '</div>'
              : lyricsHtml) +
            (isBook && s.note ? '<div class="book-note">' + escapeHtml(s.note) + '</div>' : '') +
            (!isBook && s.summary ? '<p class="card-summary">' + highlightText(s.summary, q) + '</p>' : '') +
            '<div class="card-footer">' +
              '<div class="card-links">' +
                '<button type="button" class="read-btn js-open-reader" data-idx="' + idx + '">' +
                  (isBook ? 'Focus Mode' : 'Read') +
                '</button>' +
                primaryLinkHtml +
                altLinksHtml +
              '</div>' +
              '<span class="line-count">' + s.lineCount + ' lines</span>' +
            '</div>' +
          '</article>'
        );
      })
      .join('');

    // Wire events
    els.container.querySelectorAll('.js-open-reader').forEach(el => {
      el.addEventListener('click', () => {
        const idx = parseInt(el.getAttribute('data-idx'), 10);
        if (!Number.isNaN(idx)) openReader(idx);
      });
    });

    els.container.querySelectorAll('.js-bookmark').forEach(btn => {
      btn.addEventListener('click', () => toggleBookmark(btn.getAttribute('data-id')));
    });

    els.container.querySelectorAll('.js-copy').forEach(btn => {
      btn.addEventListener('click', () => {
        const s = DATA.shabads.find(item => item.id === btn.getAttribute('data-id'));
        if (s) copyShabad(s);
      });
    });
  }

  // Reader Modal
  function openReader(idx) {
    if (idx < 0 || idx >= state.filtered.length) return;
    state.readerIndex = idx;
    state.showRoman = false;
    renderReader();
    els.modal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    const shabad = state.filtered[idx];
    if (history.replaceState) {
      history.replaceState(null, '', '#' + shabad.id);
    }
  }

  function closeReader() {
    hideWordPopover();
    state.readerIndex = -1;
    els.modal.classList.add('hidden');
    document.body.style.overflow = '';
    if (history.replaceState && window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function syncReaderBookmark() {
    const s = state.filtered[state.readerIndex];
    if (!s) return;
    const saved = state.bookmarks.has(s.id);
    els.readerBookmark.classList.toggle('bookmarked', saved);
    els.readerBookmark.setAttribute('title', saved ? 'Remove bookmark' : 'Save bookmark');
    els.readerBookmark.setAttribute('aria-label', saved ? 'Remove bookmark' : 'Save bookmark');
  }

  function renderReader() {
    hideWordPopover();
    const s = state.filtered[state.readerIndex];
    if (!s) return;
    const col = collectionMap.get(s.collection);

    els.readerPos.textContent = (state.readerIndex + 1) + ' / ' + state.filtered.length;
    els.readerPrev.disabled = state.readerIndex === 0;
    els.readerNext.disabled = state.readerIndex === state.filtered.length - 1;
    syncReaderBookmark();

    const meta = [];
    if (col) meta.push('<span>' + escapeHtml(col.nameHi) + '</span>');
    if (s.author) meta.push('<span>' + escapeHtml(s.author) + '</span>');
    if (s.artist) meta.push('<span>Sung by: ' + escapeHtml(s.artist) + '</span>');

    const ytLabel = s.timestamp ? 'Listen on YouTube (' + s.timestamp + ')' : 'Listen on YouTube';
    const altHtml = (s.altLinks || [])
      .map(
        a =>
          '<a class="yt-link" href="' + escapeHtml(a.url) + '" target="_blank" rel="noopener noreferrer">' +
          getYouTubeIcon() + '<span>' + escapeHtml(a.label) + '</span></a>'
      )
      .join('');

    const hasRoman = Array.isArray(s.romanStanzas) && s.romanStanzas.length > 0;
    const toggleRomanHtml = hasRoman
      ? '<button type="button" id="toggle-roman-btn" class="reader-toggle-roman' + (state.showRoman ? ' active' : '') + '">' +
        (state.showRoman ? 'Hide Roman transliteration' : 'Show Roman transliteration') + '</button>'
      : '';

    const isGurbani = (s.tradition || 'gurbani') === 'gurbani';
    const isMeaningPair = s.id === 'mool-mantar-japji-pauri-1';
    const wordHintHtml = isGurbani && HAS_GLOSSARY
      ? '<p class="word-click-hint no-print">Tap any underlined word for Hindi &amp; English meaning</p>'
      : '';

    const lyricsHtml = s.stanzas
      .map((st, si) => {
        const sec = s.sections && s.sections[si];
        const labelHtml = sec
          ? '<a class="reader-stanza-label" href="' + escapeHtml(sec.url || s.youtubeUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(sec.label) + '</a>'
          : '';
        const hLines = st.split('\n');
        const rLines = hasRoman && s.romanStanzas[si] ? s.romanStanzas[si].split('\n') : [];

        const bodyHtml = hLines
          .map((line, li) => {
            const deva = '<div>' + formatLyricLine(line, '', isGurbani && !(isMeaningPair && li === 1)) + '</div>';
            const rom =
              state.showRoman && rLines[li]
                ? '<div class="reader-roman-line">' + escapeHtml(rLines[li]) + '</div>'
                : '';
            return deva + rom;
          })
          .join('');

        return '<div class="reader-stanza">' + labelHtml + bodyHtml + '</div>';
      })
      .join('');

    const notesItems = [];
    if (s.note) notesItems.push('<li>' + escapeHtml(s.note) + '</li>');
    (s.pronunciationNotes || []).forEach(n => notesItems.push('<li>' + escapeHtml(n) + '</li>'));
    const notesHtml = notesItems.length
      ? '<div class="reader-notes-box"><h3>Notes</h3><ul>' + notesItems.join('') + '</ul></div>'
      : '';

    const primaryReaderLink = s.youtubeUrl
      ? '<a class="yt-link" href="' + escapeHtml(s.youtubeUrl) + '" target="_blank" rel="noopener noreferrer">' +
          getYouTubeIcon() + '<span>' + escapeHtml(ytLabel) + '</span></a>'
      : (s.sourceUrl
          ? '<a class="yt-link ref-link" href="' + escapeHtml(s.sourceUrl) + '" target="_blank" rel="noopener noreferrer">' +
              getLinkIcon() + '<span>' + escapeHtml(s.sourceLabel || 'Reference') + '</span></a>'
          : '');

    const linksWrap = (primaryReaderLink || altHtml)
      ? '<div class="reader-links">' + primaryReaderLink + altHtml + '</div>'
      : '';

    els.readerArticle.innerHTML =
      '<div class="reader-header">' +
        '<div class="reader-emblem" aria-hidden="true">ੴ</div>' +
        '<h2 id="reader-title" class="reader-title-hi">' + escapeHtml(s.titleHi) + '</h2>' +
        '<p class="reader-title-en">' + escapeHtml(s.titleEn) + '</p>' +
        (meta.length ? '<div class="reader-meta">' + meta.join(' &middot; ') + '</div>' : '') +
        (s.summary ? '<p class="reader-summary">' + escapeHtml(s.summary) + '</p>' : '') +
        linksWrap +
        toggleRomanHtml +
        wordHintHtml +
      '</div>' +
      '<div class="reader-lyrics">' + lyricsHtml + '</div>' +
      notesHtml;

    els.readerArticle.scrollTop = 0;

    const rBtn = document.getElementById('toggle-roman-btn');
    if (rBtn) {
      rBtn.addEventListener('click', () => {
        state.showRoman = !state.showRoman;
        renderReader();
      });
    }
  }

  function loadPrintPrefs() {
    const defaults = {
      pageSize: 'A4',
      cutout: false,
      pageBreak: 'flow',
      scale: 1,
      includeMeta: true,
      includeRoman: false,
      includeNotes: true,
      includeHeader: true
    };
    try {
      const raw = localStorage.getItem(STORAGE_PRINT_PREFS);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') return defaults;
      return {
        pageSize: PRINT_SIZE_CONFIG[parsed.pageSize] ? parsed.pageSize : 'A4',
        cutout: Boolean(parsed.cutout),
        pageBreak: parsed.pageBreak === 'per-song' ? 'per-song' : 'flow',
        scale: typeof parsed.scale === 'number' ? Math.max(0.8, Math.min(1.35, parsed.scale)) : 1,
        includeMeta: parsed.includeMeta !== false,
        includeRoman: Boolean(parsed.includeRoman),
        includeNotes: parsed.includeNotes !== false,
        includeHeader: parsed.includeHeader !== false
      };
    } catch {
      return defaults;
    }
  }

  function savePrintPrefs() {
    try {
      localStorage.setItem(STORAGE_PRINT_PREFS, JSON.stringify(state.printPrefs));
    } catch {}
  }

  function getPrintSongs() {
    if (state.printScope === 'single' && state.readerIndex >= 0 && state.filtered[state.readerIndex]) {
      return [state.filtered[state.readerIndex]];
    }
    return state.filtered.slice();
  }

  function getEffectiveIncludeRoman() {
    return state.printRomanOverride !== null
      ? state.printRomanOverride
      : state.printPrefs.includeRoman;
  }

  function loadPdfManifest() {
    if (state.pdfManifest) return Promise.resolve(state.pdfManifest);
    if (state.pdfManifestPromise) return state.pdfManifestPromise;
    state.pdfManifestPromise = fetch('pdfs/manifest.json', { cache: 'no-cache' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data && typeof data === 'object') {
          state.pdfManifest = data;
          if (state.printOpen) syncPrintModalUI();
        }
        return state.pdfManifest;
      })
      .catch(() => null);
    return state.pdfManifestPromise;
  }

  function songHasRoman(s) {
    return Array.isArray(s && s.romanStanzas) && s.romanStanzas.length > 0;
  }

  function songHasNotes(s) {
    return Boolean(
      s && (s.summary || s.note || (Array.isArray(s.pronunciationNotes) && s.pronunciationNotes.length > 0))
    );
  }

  function getPrebuiltPdfEntry(songs) {
    const manifest = state.pdfManifest;
    if (!manifest || !manifest.files || !songs.length) return null;
    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    if (
      Math.abs(prefs.scale - 1) >= 0.001 ||
      prefs.includeMeta !== true ||
      prefs.includeHeader !== true
    ) {
      return null;
    }

    const defaultNotes = !cfg.cutout;
    const wantRoman = getEffectiveIncludeRoman();
    const wantNotes = prefs.includeNotes;

    let key = null;
    if (songs.length === 1 && !prefs.cutout) {
      const s = songs[0];
      const hasRoman = songHasRoman(s);
      const hasNotes = songHasNotes(s);
      const effRoman = hasRoman && wantRoman;
      const effNotes = hasNotes && wantNotes;
      const defaultEffNotes = hasNotes && defaultNotes;
      const notesChanged = hasNotes && effNotes !== defaultEffNotes;

      const base = 'song:' + s.id + ':' + prefs.pageSize;
      if (!effRoman && !notesChanged) {
        key = base;
      } else if (effRoman && !notesChanged) {
        key = base + ':roman';
      } else if (!effRoman && notesChanged) {
        key = base + (effNotes ? ':notes' : ':no-notes');
      } else {
        key = base + (effNotes ? ':roman-notes' : ':roman-no-notes');
      }
    } else if (
      state.printScope === 'all' &&
      !state.query.trim() &&
      state.tradition !== 'saved'
    ) {
      const groupHasRoman = songs.some(songHasRoman);
      const groupHasNotes = songs.some(songHasNotes);
      const effRoman = groupHasRoman && wantRoman;
      const effNotes = groupHasNotes && wantNotes;
      const defaultEffNotes = groupHasNotes && defaultNotes;
      if (!effRoman && effNotes === defaultEffNotes) {
        const groupName = state.collection !== 'all' ? state.collection : state.tradition;
        const mode = cfg.cutout && prefs.cutout ? 'cutout' : prefs.pageBreak;
        key = 'group:' + groupName + ':' + prefs.pageSize + ':' + mode;
      }
    }

    if (!key || !Object.prototype.hasOwnProperty.call(manifest.files, key)) {
      return null;
    }
    const relPath = manifest.files[key];
    return {
      url: relPath,
      filename: relPath.split('/').pop() || ('religious-songs-' + prefs.pageSize + '.pdf')
    };
  }

  function openPrintModal(scope) {
    hideWordPopover();
    const canSingle = state.readerIndex >= 0 && Boolean(state.filtered[state.readerIndex]);
    state.printScope = scope === 'single' && canSingle ? 'single' : 'all';
    state.printRomanOverride = canSingle && scope === 'single' && state.showRoman ? true : null;
    if (getPrintSongs().length === 0) {
      showToast('No songs visible to print');
      return;
    }
    if (document.fonts && document.fonts.load) {
      document.fonts.load('400 16px "Noto Serif Devanagari"').catch(() => {});
      document.fonts.load('700 16px "Noto Serif Devanagari"').catch(() => {});
    }
    loadPdfManifest();
    state.printOpen = true;
    els.printScopeGroup.classList.toggle('hidden', !canSingle);
    syncPrintModalUI();
    els.printModal.classList.remove('hidden');
    if (state.readerIndex < 0) {
      document.body.style.overflow = 'hidden';
    }
  }

  function closePrintModal() {
    state.printOpen = false;
    state.printRomanOverride = null;
    els.printModal.classList.add('hidden');
    if (state.readerIndex < 0) {
      document.body.style.overflow = '';
    }
  }

  function syncPrintModalUI() {
    const prefs = state.printPrefs;
    const songs = getPrintSongs();
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isPocket = cfg.cutout;
    const isCutout = isPocket && prefs.cutout;

    els.printScopeLabel.textContent =
      songs.length === 1
        ? 'Printing 1 song: ' + (songs[0].titleEn || songs[0].titleHi)
        : 'Printing ' + songs.length + ' visible song' + (songs.length === 1 ? '' : 's') + ' (full lyrics)';

    els.printModal.querySelectorAll('[data-print-scope]').forEach(btn => {
      const active = btn.getAttribute('data-print-scope') === state.printScope;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.printModal.querySelectorAll('[data-page-size]').forEach(btn => {
      const active = btn.getAttribute('data-page-size') === prefs.pageSize;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.printCutoutGroup.classList.toggle('hidden', !isPocket);
    if (isPocket) {
      els.printModal.querySelectorAll('[data-cutout]').forEach(btn => {
        const active = (btn.getAttribute('data-cutout') === 'true') === prefs.cutout;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      els.printCutoutHint.textContent = prefs.cutout
        ? 'Prints ' + cfg.cols + '×' + cfg.rows + ' = ' + cfg.perSheet + ' true-size ' + cfg.label + ' cards per A4 sheet with dashed cut guides.'
        : 'Outputs exact ' + cfg.cssSize.replace(' ', ' × ') + ' pages for pocket printers or custom paper.';
    }

    els.printPaginationGroup.classList.toggle('hidden', songs.length <= 1 || isCutout);
    els.printModal.querySelectorAll('[data-page-break]').forEach(btn => {
      const active = btn.getAttribute('data-page-break') === prefs.pageBreak;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    els.printScalePct.textContent = Math.round(prefs.scale * 100) + '%';
    els.printOptMeta.checked = prefs.includeMeta;
    els.printOptRoman.checked = getEffectiveIncludeRoman();
    els.printOptNotes.checked = prefs.includeNotes;
    els.printOptHeader.checked = prefs.includeHeader;

    if (els.printVectorTip) {
      const prebuilt = getPrebuiltPdfEntry(songs);
      els.printVectorTip.innerHTML = prebuilt
        ? '<strong>Save PDF</strong> downloads a crisp, selectable live-text Hindi PDF directly.'
        : 'For custom layouts, <strong>Save PDF</strong> opens the print dialog — pick <strong>Save as PDF</strong> for live Hindi text.';
    }

    renderPrintPreview(songs, cfg, isCutout);
  }

  function renderPrintPreview(songs, cfg, isCutout) {
    const prefs = state.printPrefs;
    const sample = songs[0];
    if (!sample) return;

    const previewLines = sample.stanzas
      .slice(0, 2)
      .join('\n')
      .split('\n')
      .slice(0, isCutout ? 4 : 6)
      .map(l => escapeHtml(l.trim()))
      .join('\n');

    if (isCutout) {
      const count = cfg.perSheet;
      const cells = Array.from({ length: count }, (_, i) => {
        const item = songs[i];
        if (!item) {
          return '<div class="preview-cutout-cell" style="opacity:0.25;"></div>';
        }
        const firstLine = (item.stanzas[0] || '').split('\n')[0] || '';
        return (
          '<div class="preview-cutout-cell">' +
            '<div class="preview-emblem">ੴ</div>' +
            '<div class="preview-title">' + escapeHtml(item.titleHi) + '</div>' +
            '<div class="preview-lines">' + escapeHtml(firstLine.slice(0, 26)) + '</div>' +
          '</div>'
        );
      }).join('');

      els.printPreviewStage.innerHTML =
        '<div class="preview-paper is-cutout">' +
          '<div class="preview-cutout-grid grid-' + escapeHtml(prefs.pageSize) + '">' + cells + '</div>' +
        '</div>';
      const sheets = Math.ceil(songs.length / cfg.perSheet);
      els.printPreviewMeta.textContent =
        'A4 sheet (210 × 297 mm) • ' + cfg.cols + '×' + cfg.rows + ' ' + cfg.label + ' cut-out cards' +
        (sheets > 1 ? ' • ' + sheets + ' sheets' : '');
      return;
    }

    const scaleStyle = 'style="font-size:calc(1em * ' + prefs.scale.toFixed(2) + ');"';
    const metaHtml = prefs.includeMeta && sample.titleEn
      ? '<div class="preview-sub">' + escapeHtml(sample.titleEn) + '</div>'
      : '';
    const footerHtml = prefs.includeHeader
      ? '<div class="preview-footer">' + escapeHtml(cfg.label) + ' • Page 1</div>'
      : '';

    els.printPreviewStage.innerHTML =
      '<div class="preview-paper size-' + escapeHtml(prefs.pageSize) + '">' +
        '<div ' + scaleStyle + '>' +
          '<div class="preview-emblem">ੴ</div>' +
          '<div class="preview-title">' + escapeHtml(sample.titleHi) + '</div>' +
          metaHtml +
          '<div class="preview-lines">' + previewLines + '</div>' +
        '</div>' +
        footerHtml +
      '</div>';

    const modeText = songs.length > 1
      ? (prefs.pageBreak === 'per-song' ? 'One song per page' : 'Continuous flow')
      : 'Single song';
    els.printPreviewMeta.textContent =
      cfg.label + ' (' + cfg.cssSize.replace(' ', ' × ') + ') • ' + modeText + ' • ' + Math.round(prefs.scale * 100) + '% text';
  }

  function formatPrintLyricLine(line) {
    const trimmed = line.trim();
    if (trimmed.startsWith('(Returns to refrain:')) {
      return '<span class="print-refrain-cue">' + escapeHtml(line) + '</span>';
    }
    if (trimmed.endsWith('(repeated to close)')) {
      const cueIdx = line.lastIndexOf('(repeated to close)');
      return (
        escapeHtml(line.slice(0, cueIdx)) +
        '<span class="print-refrain-cue">' + escapeHtml(line.slice(cueIdx)) + '</span>'
      );
    }
    return escapeHtml(line);
  }

  function buildPrintHtml(songs) {
    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isCutout = cfg.cutout && prefs.cutout;
    const includeRoman = getEffectiveIncludeRoman();

    const docClasses = ['print-doc', 'ps-' + prefs.pageSize];
    if (isCutout) {
      docClasses.push('is-cutout');
    } else if (songs.length > 1 && prefs.pageBreak === 'per-song') {
      docClasses.push('is-per-song');
    }

    const headerHtml = prefs.includeHeader && !isCutout
      ? '<div class="print-doc-header">' +
          '<span class="print-doc-header-title">धार्मिक गीत व गुरबाणी संग्रह</span>' +
          '<span>' + escapeHtml(cfg.label) + (songs.length > 1 ? ' • ' + songs.length + ' songs' : '') + '</span>' +
        '</div>'
      : '';

    const cutoutNoteHtml =
      '<p class="print-cutout-note">Cut along dashed lines for true ' +
      escapeHtml(cfg.label) + ' cards (' + escapeHtml(cfg.cssSize.replace(' ', ' × ')) + ')</p>';

    const renderSongCard = s => {
      const col = collectionMap.get(s.collection);
      const metaParts = [];
      if (col) metaParts.push(col.nameHi);
      if (s.author) metaParts.push(s.author);
      if (s.artist) metaParts.push('Sung by: ' + s.artist);

      const hasRoman = includeRoman && Array.isArray(s.romanStanzas) && s.romanStanzas.length > 0;
      const stanzasHtml = s.stanzas.map((st, si) => {
        const sec = s.sections && s.sections[si];
        const secHtml = sec ? '<div class="print-stanza-label">' + escapeHtml(sec.label) + '</div>' : '';
        const hLines = st.split('\n');
        const rLines = hasRoman && s.romanStanzas[si] ? s.romanStanzas[si].split('\n') : [];
        const stanzaCls = hLines.length > 12 ? 'print-stanza print-stanza-long' : 'print-stanza';
        const linesHtml = hLines.map((line, li) => {
          const deva = '<div>' + formatPrintLyricLine(line) + '</div>';
          const rom = hasRoman && rLines[li]
            ? '<div class="print-roman-line">' + escapeHtml(rLines[li]) + '</div>'
            : '';
          return deva + rom;
        }).join('');
        return '<div class="' + stanzaCls + '">' + secHtml + linesHtml + '</div>';
      }).join('');

      const noteItems = [];
      if (prefs.includeNotes) {
        if (s.summary) noteItems.push('<p>' + escapeHtml(s.summary) + '</p>');
        const list = [];
        if (s.note) list.push('<li>' + escapeHtml(s.note) + '</li>');
        (s.pronunciationNotes || []).forEach(n => list.push('<li>' + escapeHtml(n) + '</li>'));
        if (list.length) noteItems.push('<ul>' + list.join('') + '</ul>');
      }

      const isTallCutout = isCutout && (s.lineCount || 0) > (cfg.tallLines || 24);
      return (
        '<article class="print-song' + (isTallCutout ? ' print-song-tall' : '') + '">' +
          '<header class="print-song-header">' +
            '<div class="print-song-emblem">ੴ</div>' +
            '<h2 class="print-song-title-hi">' + escapeHtml(s.titleHi) + '</h2>' +
            (prefs.includeMeta && s.titleEn
              ? '<div class="print-song-title-en">' + escapeHtml(s.titleEn) + '</div>'
              : '') +
            (prefs.includeMeta && metaParts.length
              ? '<div class="print-song-meta">' + escapeHtml(metaParts.join(' · ')) + '</div>'
              : '') +
          '</header>' +
          '<div class="print-song-lyrics">' + stanzasHtml + '</div>' +
          (noteItems.length ? '<div class="print-song-notes">' + noteItems.join('') + '</div>' : '') +
        '</article>'
      );
    };

    let bodyHtml = '';
    if (isCutout) {
      const pages = [];
      for (let i = 0; i < songs.length; i += cfg.perSheet) {
        const chunk = songs.slice(i, i + cfg.perSheet).map(renderSongCard).join('');
        pages.push(
          '<div class="print-cutout-page">' +
            cutoutNoteHtml +
            '<div class="print-cutout-grid">' + chunk + '</div>' +
          '</div>'
        );
      }
      bodyHtml = pages.join('');
    } else {
      bodyHtml = songs.map(renderSongCard).join('');
    }

    return (
      '<div class="' + docClasses.join(' ') + '" style="--p-scale:' + prefs.scale.toFixed(2) + ';">' +
        headerHtml +
        bodyHtml +
      '</div>'
    );
  }

  function buildPageRuleText() {
    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isCutout = cfg.cutout && prefs.cutout;
    const pageSize = isCutout ? '210mm 297mm' : cfg.cssSize;
    const showPageNum = prefs.includeHeader && !isCutout;
    const margin = isCutout ? '8mm' : (showPageNum ? cfg.marginFooter : cfg.margin);
    const footerCss = showPageNum
      ? '@bottom-center { content: counter(page) " / " counter(pages); font-family: Inter, sans-serif; font-size: ' + cfg.pageNumSize + '; color: #555; }'
      : '@bottom-center { content: none; }';
    return '@page { size: ' + pageSize + '; margin: ' + margin + '; ' + footerCss + ' }';
  }

  function applyDynamicPageRule() {
    let styleEl = document.getElementById('dynamic-print-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = buildPageRuleText();
  }

  function executePrint() {
    const songs = getPrintSongs();
    if (!songs.length) return;
    savePrintPrefs();
    hideWordPopover();

    els.printRoot.innerHTML = buildPrintHtml(songs);
    applyDynamicPageRule();
    closePrintModal();
    document.body.classList.add('has-print-job');

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('has-print-job');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  }

  function buildExportFilename(songs, ext) {
    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isCutout = cfg.cutout && prefs.cutout;
    const suffix = isCutout
      ? cfg.label + '-cutout'
      : cfg.label + (songs.length > 1 && prefs.pageBreak === 'per-song' ? '-per-song' : '');
    if (songs.length === 1) {
      const slug = (songs[0].id || songs[0].titleEn || 'song')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      return (slug || 'song') + '-' + suffix + '.' + ext;
    }
    const scope = state.tradition === 'saved'
      ? 'saved-songs'
      : (state.collection !== 'all'
          ? state.collection
          : (state.tradition !== 'all' ? state.tradition : 'religious-songs'));
    return scope + '-' + suffix + '.' + ext;
  }

  function buildStandaloneHtml(songs) {
    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isCutout = cfg.cutout && prefs.cutout;
    const docTitle = songs.length === 1
      ? (songs[0].titleHi + (songs[0].titleEn ? ' — ' + songs[0].titleEn : ''))
      : 'धार्मिक गीत व गुरबाणी संग्रह (' + songs.length + ' Songs)';
    const sheetWidth = isCutout ? '210mm' : cfg.cssSize.split(' ')[0];
    const sheetPad = isCutout ? '8mm' : cfg.margin;
    const pageRule = buildPageRuleText();
    const contentHtml = buildPrintHtml(songs);

    const standaloneCss = [
      ':root{--font-deva:"Noto Serif Devanagari","Kohinoor Devanagari","Mangal",serif;--font-display:"Cormorant Garamond",Georgia,serif;--font-ui:"Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;}',
      '*,*::before,*::after{box-sizing:border-box;}',
      'body{margin:0;background:#f3efe6;color:#111;font-family:var(--font-deva);line-height:1.6;-webkit-font-smoothing:antialiased;}',
      '.export-bar{position:sticky;top:0;z-index:10;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;background:#1b2a4a;color:#fff;font-family:var(--font-ui);font-size:13px;}',
      '.export-bar strong{font-weight:600;}',
      '.export-bar button{border:1px solid #f0c365;background:#f0c365;color:#111827;border-radius:999px;padding:7px 14px;font-family:var(--font-ui);font-size:13px;font-weight:600;cursor:pointer;}',
      '.export-sheet{width:min(100%,' + sheetWidth + ');margin:16px auto;padding:' + sheetPad + ';background:#fff;box-shadow:0 6px 28px rgba(0,0,0,0.12);border-radius:4px;}',
      '.print-doc{--p-title-hi:18pt;--p-title-en:11pt;--p-meta:9pt;--p-lyric:12.5pt;--p-line-h:1.85;--p-stanza-gap:9pt;--p-song-gap:14pt;--p-notes:8.5pt;--p-header:9pt;--p-emblem:15pt;--p-scale:1;font-family:var(--font-deva);color:#000;background:#fff;text-rendering:optimizeLegibility;font-kerning:normal;}',
      '.print-doc.ps-A4{--p-title-hi:18pt;--p-title-en:11pt;--p-meta:8.8pt;--p-lyric:12.5pt;--p-line-h:1.82;--p-stanza-gap:8.5pt;--p-song-gap:14pt;--p-notes:8.5pt;--p-header:8.5pt;--p-emblem:15pt;}',
      '.print-doc.ps-A5{--p-title-hi:14.5pt;--p-title-en:9pt;--p-meta:7.5pt;--p-lyric:10.2pt;--p-line-h:1.7;--p-stanza-gap:6.5pt;--p-song-gap:11pt;--p-notes:7.2pt;--p-header:7.2pt;--p-emblem:12pt;}',
      '.print-doc.ps-A6{--p-title-hi:11.5pt;--p-title-en:7.4pt;--p-meta:6.4pt;--p-lyric:8.4pt;--p-line-h:1.58;--p-stanza-gap:5pt;--p-song-gap:9pt;--p-notes:6.2pt;--p-header:6.2pt;--p-emblem:10pt;}',
      '.print-doc.ps-A7{--p-title-hi:9.2pt;--p-title-en:6.2pt;--p-meta:5.5pt;--p-lyric:7pt;--p-line-h:1.48;--p-stanza-gap:4pt;--p-song-gap:7pt;--p-notes:5.2pt;--p-header:5.2pt;--p-emblem:8.2pt;}',
      '.print-doc.ps-A8{--p-title-hi:7.2pt;--p-title-en:5pt;--p-meta:4.5pt;--p-lyric:5.6pt;--p-line-h:1.4;--p-stanza-gap:2.8pt;--p-song-gap:5.5pt;--p-notes:4.4pt;--p-header:4.4pt;--p-emblem:6.5pt;}',
      '.print-doc-header{display:flex;align-items:center;justify-content:space-between;gap:8pt;padding-bottom:4pt;margin-bottom:10pt;border-bottom:0.75pt solid #888;font-family:var(--font-ui);font-size:calc(var(--p-header)*var(--p-scale));color:#444;}',
      '.print-doc-header-title{font-weight:600;font-family:var(--font-deva);color:#111;}',
      '.print-song{margin-bottom:var(--p-song-gap);padding-bottom:calc(var(--p-song-gap)*0.6);border-bottom:0.5pt solid #ccc;}',
      '.print-song:last-child{border-bottom:none;margin-bottom:0;padding-bottom:0;}',
      '.print-doc.is-per-song .print-song{page-break-after:always;break-after:page;border-bottom:none;margin-bottom:0;padding-bottom:0;}',
      '.print-doc.is-per-song .print-song:last-child{page-break-after:auto;break-after:auto;}',
      '.print-song-header{text-align:center;margin-bottom:calc(var(--p-stanza-gap)*0.85);padding-bottom:calc(var(--p-stanza-gap)*0.45);border-bottom:0.5pt solid #bbb;page-break-after:avoid;break-after:avoid;}',
      '.print-song-emblem{font-family:var(--font-deva),"Noto Sans Gurmukhi","Kohinoor Gurmukhi",serif;font-size:calc(var(--p-emblem)*var(--p-scale));line-height:1;color:#222;margin-bottom:1.5pt;}',
      '.print-song-title-hi{margin:0;font-family:var(--font-deva);font-size:calc(var(--p-title-hi)*var(--p-scale));font-weight:700;line-height:1.3;color:#000;}',
      '.print-song-title-en{margin:1pt 0 0;font-family:var(--font-display);font-size:calc(var(--p-title-en)*var(--p-scale));font-weight:600;color:#333;}',
      '.print-song-meta{margin:2pt 0 0;font-family:var(--font-ui);font-size:calc(var(--p-meta)*var(--p-scale));color:#444;}',
      '.print-song-lyrics{font-family:var(--font-deva);font-size:calc(var(--p-lyric)*var(--p-scale));line-height:var(--p-line-h);text-align:center;color:#000;overflow-wrap:break-word;}',
      '.print-stanza{margin:0 0 var(--p-stanza-gap);page-break-inside:avoid;break-inside:avoid;}',
      '.print-stanza.print-stanza-long{page-break-inside:auto;break-inside:auto;orphans:3;widows:3;}',
      '.print-stanza:last-child{margin-bottom:0;}',
      '.print-stanza-label{font-family:var(--font-ui);font-size:calc(var(--p-meta)*var(--p-scale));font-weight:600;color:#333;margin-bottom:1.5pt;}',
      '.print-roman-line{font-family:var(--font-ui);font-size:0.78em;font-style:italic;color:#444;line-height:1.35;margin-bottom:1.5pt;}',
      '.print-refrain-cue{font-size:0.85em;font-style:italic;color:#444;}',
      '.print-song-notes{margin-top:calc(var(--p-stanza-gap)*0.85);padding:4pt 6pt;border:0.5pt solid #bbb;border-radius:2pt;font-family:var(--font-ui);font-size:calc(var(--p-notes)*var(--p-scale));line-height:1.4;color:#333;text-align:left;page-break-inside:avoid;break-inside:avoid;}',
      '.print-song-notes p{margin:0 0 2pt;}.print-song-notes ul{margin:0;padding-left:10pt;}',
      '.print-doc.is-cutout .print-cutout-page{page-break-after:always;break-after:page;}',
      '.print-doc.is-cutout .print-cutout-page:last-child{page-break-after:auto;break-after:auto;}',
      '.print-doc.is-cutout .print-cutout-grid{display:grid;justify-content:center;align-content:start;align-items:start;gap:5mm;overflow-x:auto;}',
      '.print-doc.ps-A7.is-cutout .print-cutout-grid{grid-template-columns:repeat(2,74mm);}',
      '.print-doc.ps-A8.is-cutout .print-cutout-grid{grid-template-columns:repeat(3,52mm);}',
      '.print-doc.is-cutout .print-song{margin:0!important;padding:4mm!important;border:0.6pt dashed #777!important;border-radius:0!important;page-break-inside:avoid;break-inside:avoid;page-break-after:auto!important;break-after:auto!important;display:flex;flex-direction:column;justify-content:flex-start;}',
      '.print-doc.is-cutout .print-song.print-song-tall{page-break-inside:auto;break-inside:auto;}',
      '.print-doc.ps-A7.is-cutout .print-song{width:74mm;min-height:105mm;}',
      '.print-doc.ps-A8.is-cutout .print-song{width:52mm;min-height:74mm;padding:3mm!important;}',
      '.print-cutout-note{font-family:var(--font-ui);font-size:7.5pt;color:#555;text-align:center;margin:0 0 4mm;}',
      '@media print{' + pageRule + 'body{background:#fff!important;}.no-print{display:none!important;}.export-sheet{width:100%!important;margin:0!important;padding:0!important;box-shadow:none!important;border-radius:0!important;}.print-doc.is-cutout .print-cutout-grid{overflow:visible!important;}}'
    ].join('\n');

    const sizeBadge = cfg.label + (isCutout ? ' cut-out on A4' : ' (' + cfg.cssSize.replace(' ', ' × ') + ')');
    return (
      '<!doctype html>\n<html lang="hi">\n<head>\n' +
      '<meta charset="utf-8">\n' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + escapeHtml(docTitle) + '</title>\n' +
      '<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
      '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
      '<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@400;500;600&family=Noto+Serif+Devanagari:wght@400;500;600;700&display=swap" rel="stylesheet">\n' +
      '<style>\n' + standaloneCss + '\n</style>\n' +
      '</head>\n<body>\n' +
      '<div class="export-bar no-print">' +
        '<span><strong>' + escapeHtml(sizeBadge) + '</strong> &middot; ' + songs.length + ' song' + (songs.length === 1 ? '' : 's') + '</span>' +
        '<button type="button" onclick="window.print()">Print / Save PDF</button>' +
      '</div>\n' +
      '<main class="export-sheet">\n' + contentHtml + '\n</main>\n' +
      '</body>\n</html>\n'
    );
  }

  function handleSaveHtmlClick() {
    const songs = getPrintSongs();
    if (!songs.length) return;
    savePrintPrefs();
    const filename = buildExportFilename(songs, 'html');
    const html = buildStandaloneHtml(songs);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
      URL.revokeObjectURL(url);
    }, 2000);
    showToast('Saved ' + filename);
    closePrintModal();
  }

  function handleSavePdfClick() {
    const songs = getPrintSongs();
    if (!songs.length) return;
    savePrintPrefs();
    const entry = getPrebuiltPdfEntry(songs);
    if (entry) {
      const a = document.createElement('a');
      a.href = entry.url;
      a.download = entry.filename;
      a.rel = 'noopener';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 1000);
      showToast('Downloading ' + entry.filename);
      closePrintModal();
      return;
    }
    showToast('Choose "Save as PDF" in the print dialog for live Hindi text');
    executePrint();
  }

  function printReaderOnly() {
    openPrintModal('single');
  }

  // Used by scripts/build_pdfs.py to render live-text vector PDFs with identical HTML/CSS
  window.__RENDER_PRINT_JOB__ = function (opts) {
    const ids = Array.isArray(opts && opts.songIds) ? opts.songIds : null;
    const songs = ids
      ? ids.map(id => DATA.shabads.find(s => s.id === id)).filter(Boolean)
      : DATA.shabads.slice();
    const prevPrefs = Object.assign({}, state.printPrefs);
    const prevOverride = state.printRomanOverride;
    const cfg = PRINT_SIZE_CONFIG[(opts && opts.pageSize) || 'A4'] || PRINT_SIZE_CONFIG.A4;
    state.printPrefs = {
      pageSize: cfg.label,
      cutout: Boolean(opts && opts.cutout),
      pageBreak: opts && opts.pageBreak === 'per-song' ? 'per-song' : 'flow',
      scale: typeof (opts && opts.scale) === 'number' ? opts.scale : 1,
      includeMeta: opts && typeof opts.includeMeta === 'boolean' ? opts.includeMeta : true,
      includeRoman: Boolean(opts && opts.includeRoman),
      includeNotes: opts && typeof opts.includeNotes === 'boolean' ? opts.includeNotes : !cfg.cutout,
      includeHeader: opts && typeof opts.includeHeader === 'boolean' ? opts.includeHeader : true
    };
    state.printRomanOverride = null;
    els.printRoot.innerHTML = buildPrintHtml(songs);
    applyDynamicPageRule();
    document.body.classList.add('has-print-job');
    state.printPrefs = prevPrefs;
    state.printRomanOverride = prevOverride;
    return {
      count: songs.length,
      pageSize: cfg.label,
      cutout: Boolean(opts && opts.cutout)
    };
  };

  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(STORAGE_THEME, next);
    } catch {}
  }

  // Event Bindings
  els.search.addEventListener('input', () => {
    state.query = els.search.value;
    els.clearSearch.classList.toggle('hidden', !state.query);
    applyAndRender();
  });

  els.clearSearch.addEventListener('click', () => {
    state.query = '';
    els.search.value = '';
    els.clearSearch.classList.add('hidden');
    applyAndRender();
    els.search.focus();
  });

  els.resetFilters.addEventListener('click', () => {
    state.tradition = 'all';
    state.collection = 'all';
    state.query = '';
    els.search.value = '';
    els.clearSearch.classList.add('hidden');
    renderFilters();
    applyAndRender();
  });

  els.fontDec.addEventListener('click', () => applyFontSize(state.fontSize - FONT_STEP));
  els.fontInc.addEventListener('click', () => applyFontSize(state.fontSize + FONT_STEP));
  els.readerFontDec.addEventListener('click', () => applyFontSize(state.fontSize - FONT_STEP));
  els.readerFontInc.addEventListener('click', () => applyFontSize(state.fontSize + FONT_STEP));

  els.viewToggle.addEventListener('click', () => {
    applyViewMode(state.viewMode === 'grid' ? 'book' : 'grid');
    renderCards();
  });

  els.printPageBtn.addEventListener('click', () => {
    openPrintModal('all');
  });

  // Print Studio Modal bindings
  els.printModalClose.addEventListener('click', closePrintModal);
  els.printCancelBtn.addEventListener('click', closePrintModal);
  els.printSaveHtmlBtn.addEventListener('click', handleSaveHtmlClick);
  els.printSavePdfBtn.addEventListener('click', handleSavePdfClick);
  els.printConfirmBtn.addEventListener('click', executePrint);
  els.printModal.addEventListener('click', e => {
    if (e.target === els.printModal) closePrintModal();
  });

  els.printModal.querySelectorAll('[data-print-scope]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.printScope = btn.getAttribute('data-print-scope');
      syncPrintModalUI();
    });
  });

  els.printModal.querySelectorAll('[data-page-size]').forEach(btn => {
    btn.addEventListener('click', () => {
      const next = btn.getAttribute('data-page-size');
      if (!PRINT_SIZE_CONFIG[next]) return;
      const prevPocket = Boolean((PRINT_SIZE_CONFIG[state.printPrefs.pageSize] || {}).cutout);
      const nextPocket = Boolean(PRINT_SIZE_CONFIG[next].cutout);
      state.printPrefs.pageSize = next;
      // Only auto-adjust defaults when crossing between normal and pocket sizes
      if (nextPocket && !prevPocket) {
        state.printPrefs.includeNotes = false;
      } else if (!nextPocket && prevPocket) {
        state.printPrefs.cutout = false;
        state.printPrefs.includeNotes = true;
      }
      savePrintPrefs();
      syncPrintModalUI();
    });
  });

  els.printModal.querySelectorAll('[data-cutout]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.printPrefs.cutout = btn.getAttribute('data-cutout') === 'true';
      savePrintPrefs();
      syncPrintModalUI();
    });
  });

  els.printModal.querySelectorAll('[data-page-break]').forEach(btn => {
    btn.addEventListener('click', () => {
      state.printPrefs.pageBreak = btn.getAttribute('data-page-break');
      savePrintPrefs();
      syncPrintModalUI();
    });
  });

  els.printScaleDec.addEventListener('click', () => {
    state.printPrefs.scale = Math.max(0.8, Math.round((state.printPrefs.scale - 0.05) * 100) / 100);
    savePrintPrefs();
    syncPrintModalUI();
  });

  els.printScaleInc.addEventListener('click', () => {
    state.printPrefs.scale = Math.min(1.35, Math.round((state.printPrefs.scale + 0.05) * 100) / 100);
    savePrintPrefs();
    syncPrintModalUI();
  });

  els.printOptMeta.addEventListener('change', () => {
    state.printPrefs.includeMeta = els.printOptMeta.checked;
    savePrintPrefs();
    syncPrintModalUI();
  });

  els.printOptRoman.addEventListener('change', () => {
    state.printRomanOverride = null;
    state.printPrefs.includeRoman = els.printOptRoman.checked;
    savePrintPrefs();
    syncPrintModalUI();
  });

  els.printOptNotes.addEventListener('change', () => {
    state.printPrefs.includeNotes = els.printOptNotes.checked;
    savePrintPrefs();
    syncPrintModalUI();
  });

  els.printOptHeader.addEventListener('change', () => {
    state.printPrefs.includeHeader = els.printOptHeader.checked;
    savePrintPrefs();
    syncPrintModalUI();
  });

  els.themeToggle.addEventListener('click', toggleTheme);

  els.readerClose.addEventListener('click', closeReader);
  els.modal.addEventListener('click', e => {
    if (e.target === els.modal) closeReader();
  });
  els.readerPrev.addEventListener('click', () => {
    if (state.readerIndex > 0) {
      state.readerIndex--;
      state.showRoman = false;
      renderReader();
      if (history.replaceState) {
        history.replaceState(null, '', '#' + state.filtered[state.readerIndex].id);
      }
    }
  });
  els.readerNext.addEventListener('click', () => {
    if (state.readerIndex < state.filtered.length - 1) {
      state.readerIndex++;
      state.showRoman = false;
      renderReader();
      if (history.replaceState) {
        history.replaceState(null, '', '#' + state.filtered[state.readerIndex].id);
      }
    }
  });
  els.readerBookmark.addEventListener('click', () => {
    const s = state.filtered[state.readerIndex];
    if (s) toggleBookmark(s.id);
  });
  els.readerCopy.addEventListener('click', () => {
    const s = state.filtered[state.readerIndex];
    if (s) copyShabad(s);
  });
  els.readerPrint.addEventListener('click', printReaderOnly);

  // Word Meaning Popover events (Book View + Reader Modal)
  function handleWordClick(e) {
    const wordEl = e.target.closest('.g-word');
    if (wordEl) {
      e.stopPropagation();
      showWordPopover(wordEl);
    }
  }

  function handleWordKeydown(e) {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const wordEl = e.target.closest('.g-word');
    if (wordEl) {
      e.preventDefault();
      showWordPopover(wordEl);
    }
  }

  els.container.addEventListener('click', handleWordClick);
  els.container.addEventListener('keydown', handleWordKeydown);
  els.readerArticle.addEventListener('click', handleWordClick);
  els.readerArticle.addEventListener('keydown', handleWordKeydown);
  els.readerArticle.addEventListener('scroll', hideWordPopover);

  if (els.wpClose) {
    els.wpClose.addEventListener('click', e => {
      e.stopPropagation();
      hideWordPopover();
    });
  }

  document.addEventListener('click', e => {
    if (!els.wordPopover || els.wordPopover.hidden) return;
    if (!els.wordPopover.contains(e.target) && !e.target.closest('.g-word')) {
      hideWordPopover();
    }
  });

  window.addEventListener('resize', hideWordPopover);
  window.addEventListener('scroll', hideWordPopover, { passive: true });

  document.addEventListener('keydown', e => {
    if (state.printOpen) {
      if (e.key === 'Escape') {
        closePrintModal();
      }
      return;
    }
    if (e.key === 'Escape' && els.wordPopover && !els.wordPopover.hidden) {
      hideWordPopover();
      return;
    }
    if (state.readerIndex >= 0) {
      if (e.key === 'Escape') {
        closeReader();
      } else if (e.key === 'ArrowLeft' && state.readerIndex > 0) {
        state.readerIndex--;
        state.showRoman = false;
        renderReader();
        if (history.replaceState) {
          history.replaceState(null, '', '#' + state.filtered[state.readerIndex].id);
        }
      } else if (e.key === 'ArrowRight' && state.readerIndex < state.filtered.length - 1) {
        state.readerIndex++;
        state.showRoman = false;
        renderReader();
        if (history.replaceState) {
          history.replaceState(null, '', '#' + state.filtered[state.readerIndex].id);
        }
      }
      return;
    }

    if (e.key === '/' && document.activeElement !== els.search && document.activeElement.tagName !== 'INPUT') {
      e.preventDefault();
      els.search.focus();
    }
  });

  // Init
  renderStats();
  applyFontSize(state.fontSize);
  applyViewMode(state.viewMode);
  renderFilters();
  applyAndRender();

  // Open deep-linked shabad if hash present
  if (window.location.hash) {
    const targetId = window.location.hash.slice(1);
    const idx = state.filtered.findIndex(s => s.id === targetId);
    if (idx >= 0) openReader(idx);
  }
})();
