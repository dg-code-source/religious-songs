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
    A4: { label: 'A4', cssSize: '210mm 297mm', wMm: 210, hMm: 297, marginMm: 15, margin: '15mm', cutout: false },
    A5: { label: 'A5', cssSize: '148mm 210mm', wMm: 148, hMm: 210, marginMm: 10, margin: '10mm', cutout: false },
    A7: { label: 'A7', cssSize: '74mm 105mm', wMm: 74, hMm: 105, marginMm: 4.5, margin: '4.5mm', cutout: true, cols: 2, rows: 2, perSheet: 4 },
    A8: { label: 'A8', cssSize: '52mm 74mm', wMm: 52, hMm: 74, marginMm: 3.5, margin: '3.5mm', cutout: true, cols: 3, rows: 3, perSheet: 9 }
  };

  const HTML2PDF_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.2/html2pdf.bundle.min.js';
  let html2pdfLoadPromise = null;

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
    printScope: 'all'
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
    printCancelBtn: document.getElementById('print-cancel-btn'),
    printSavePdfBtn: document.getElementById('print-save-pdf-btn'),
    printSavePdfLabel: document.getElementById('print-save-pdf-label'),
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

  function openPrintModal(scope) {
    hideWordPopover();
    const canSingle = state.readerIndex >= 0 && Boolean(state.filtered[state.readerIndex]);
    state.printScope = scope === 'single' && canSingle ? 'single' : 'all';
    if (canSingle && scope === 'single' && state.showRoman) {
      state.printPrefs.includeRoman = true;
    }
    if (getPrintSongs().length === 0) {
      showToast('No songs visible to print');
      return;
    }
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
    els.printOptRoman.checked = prefs.includeRoman;
    els.printOptNotes.checked = prefs.includeNotes;
    els.printOptHeader.checked = prefs.includeHeader;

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
      els.printPreviewMeta.textContent =
        'A4 sheet (210 × 297 mm) • ' + cfg.cols + '×' + cfg.rows + ' ' + cfg.label + ' cut-out cards';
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
      : (isCutout
          ? '<p class="print-cutout-note">Cut along dashed lines for true ' + escapeHtml(cfg.label) + ' cards (' + escapeHtml(cfg.cssSize.replace(' ', ' × ')) + ')</p>'
          : '');

    const songsHtml = songs.map(s => {
      const col = collectionMap.get(s.collection);
      const metaParts = [];
      if (col) metaParts.push(col.nameHi);
      if (s.author) metaParts.push(s.author);
      if (s.artist) metaParts.push('Sung by: ' + s.artist);

      const hasRoman = prefs.includeRoman && Array.isArray(s.romanStanzas) && s.romanStanzas.length > 0;
      const stanzasHtml = s.stanzas.map((st, si) => {
        const sec = s.sections && s.sections[si];
        const secHtml = sec ? '<div class="print-stanza-label">' + escapeHtml(sec.label) + '</div>' : '';
        const hLines = st.split('\n');
        const rLines = hasRoman && s.romanStanzas[si] ? s.romanStanzas[si].split('\n') : [];
        const linesHtml = hLines.map((line, li) => {
          const deva = '<div>' + formatPrintLyricLine(line) + '</div>';
          const rom = hasRoman && rLines[li]
            ? '<div class="print-roman-line">' + escapeHtml(rLines[li]) + '</div>'
            : '';
          return deva + rom;
        }).join('');
        return '<div class="print-stanza">' + secHtml + linesHtml + '</div>';
      }).join('');

      const noteItems = [];
      if (prefs.includeNotes) {
        if (s.summary) noteItems.push('<p>' + escapeHtml(s.summary) + '</p>');
        const list = [];
        if (s.note) list.push('<li>' + escapeHtml(s.note) + '</li>');
        (s.pronunciationNotes || []).forEach(n => list.push('<li>' + escapeHtml(n) + '</li>'));
        if (list.length) noteItems.push('<ul>' + list.join('') + '</ul>');
      }

      return (
        '<article class="print-song">' +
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
    }).join('');

    const bodyHtml = isCutout
      ? '<div class="print-cutout-grid">' + songsHtml + '</div>'
      : songsHtml;

    return (
      '<div class="' + docClasses.join(' ') + '" style="--p-scale:' + prefs.scale.toFixed(2) + ';">' +
        headerHtml +
        bodyHtml +
      '</div>'
    );
  }

  function applyDynamicPageRule() {
    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isCutout = cfg.cutout && prefs.cutout;
    const pageSize = isCutout ? '210mm 297mm' : cfg.cssSize;
    const margin = isCutout ? '8mm' : cfg.margin;
    const footerCss = prefs.includeHeader && !isCutout
      ? '@bottom-center { content: counter(page) " / " counter(pages); font-family: Inter, sans-serif; font-size: 7.5pt; color: #555; }'
      : '@bottom-center { content: none; }';

    let styleEl = document.getElementById('dynamic-print-page-style');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'dynamic-print-page-style';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = '@page { size: ' + pageSize + '; margin: ' + margin + '; ' + footerCss + ' }';
  }

  function executePrint() {
    const songs = getPrintSongs();
    if (!songs.length) return;
    savePrintPrefs();
    hideWordPopover();
    closePrintModal();

    els.printRoot.innerHTML = buildPrintHtml(songs);
    applyDynamicPageRule();
    document.body.classList.add('has-print-job');

    let cleaned = false;
    let fallbackTimer = null;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      document.body.classList.remove('has-print-job');
      window.removeEventListener('afterprint', cleanup);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
    window.addEventListener('afterprint', cleanup);
    // Long fallback for mobile browsers that omit afterprint
    fallbackTimer = setTimeout(cleanup, 60000);

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.print();
      });
    });
  }

  function loadHtml2Pdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (html2pdfLoadPromise) return html2pdfLoadPromise;
    html2pdfLoadPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = HTML2PDF_CDN;
      s.async = true;
      s.onload = () => {
        if (window.html2pdf) resolve(window.html2pdf);
        else reject(new Error('html2pdf failed to initialize'));
      };
      s.onerror = () => {
        html2pdfLoadPromise = null;
        reject(new Error('Could not load PDF generator'));
      };
      document.head.appendChild(s);
    });
    return html2pdfLoadPromise;
  }

  function waitForFontsSafe(timeoutMs) {
    if (!document.fonts || !document.fonts.ready) return Promise.resolve();
    return Promise.race([
      document.fonts.ready.catch(() => {}),
      new Promise(resolve => setTimeout(resolve, timeoutMs || 1500))
    ]);
  }

  function triggerBlobDownload(blob, filename) {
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
    }, 3000);
  }

  function buildPdfFilename(songs, cfg, isCutout) {
    const suffix = isCutout ? cfg.label + '-on-A4' : cfg.label;
    if (songs.length === 1) {
      const slug = (songs[0].id || songs[0].titleEn || 'song')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      return (slug || 'song') + '-' + suffix + '.pdf';
    }
    const scope = state.collection !== 'all'
      ? state.collection
      : (state.tradition !== 'all' ? state.tradition : 'religious-songs');
    return scope + '-' + suffix + '.pdf';
  }

  async function saveAsPdf() {
    const songs = getPrintSongs();
    if (!songs.length) return;
    savePrintPrefs();
    hideWordPopover();

    const prefs = state.printPrefs;
    const cfg = PRINT_SIZE_CONFIG[prefs.pageSize] || PRINT_SIZE_CONFIG.A4;
    const isCutout = cfg.cutout && prefs.cutout;
    const wMm = isCutout ? 210 : cfg.wMm;
    const hMm = isCutout ? 297 : cfg.hMm;
    const marginMm = isCutout ? 8 : cfg.marginMm;
    const contentWidthMm = Math.max(20, wMm - marginMm * 2);
    const filename = buildPdfFilename(songs, cfg, isCutout);

    els.printSavePdfBtn.disabled = true;
    els.printConfirmBtn.disabled = true;
    els.printSavePdfLabel.textContent = 'Saving…';
    showToast('Generating PDF…');

    let stage = null;
    try {
      const html2pdf = await loadHtml2Pdf();
      await waitForFontsSafe(1500);

      stage = document.createElement('div');
      stage.className = 'pdf-export-stage';
      stage.style.width = contentWidthMm + 'mm';
      stage.style.padding = '0';
      stage.innerHTML = buildPrintHtml(songs);
      document.body.appendChild(stage);

      // Let browser lay out fonts and Devanagari shaping inside visible viewport coords
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

      const target = stage.firstElementChild || stage;
      const measuredHeight = Math.max(1, target.scrollHeight || target.offsetHeight || 1000);
      const preferredScale = (prefs.pageSize === 'A7' || prefs.pageSize === 'A8') ? 2.5 : 2;
      // Stay safely under mobile browser HTML5 canvas height limits (~12,000 px)
      const maxSafeScale = Math.max(0.75, Math.min(preferredScale, 12000 / measuredHeight));

      const opt = {
        margin: marginMm,
        filename: filename,
        image: { type: 'jpeg', quality: 0.94 },
        html2canvas: {
          scale: maxSafeScale,
          useCORS: true,
          backgroundColor: '#ffffff',
          logging: false,
          scrollX: 0,
          scrollY: 0,
          windowWidth: Math.max(target.scrollWidth || 800, 320)
        },
        jsPDF: {
          unit: 'mm',
          format: [wMm, hMm],
          orientation: 'portrait'
        },
        pagebreak: {
          mode: ['css', 'legacy'],
          avoid: isCutout
            ? ['.print-cutout-grid .print-song']
            : ['.print-stanza', '.print-song-notes']
        }
      };

      const worker = html2pdf().set(opt).from(target).toPdf();
      const pdfBlob = await worker.outputPdf('blob');
      if (!pdfBlob || pdfBlob.size === 0) {
        throw new Error('Generated PDF was empty');
      }

      triggerBlobDownload(pdfBlob, filename);
      showToast('Saved ' + filename);
      closePrintModal();
    } catch (err) {
      console.error('PDF export failed:', err);
      showToast('PDF download failed — opening Print dialog');
      executePrint();
    } finally {
      if (stage && stage.parentNode) stage.parentNode.removeChild(stage);
      els.printSavePdfBtn.disabled = false;
      els.printConfirmBtn.disabled = false;
      els.printSavePdfLabel.textContent = 'Save PDF';
    }
  }

  function printReaderOnly() {
    openPrintModal('single');
  }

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
  els.printSavePdfBtn.addEventListener('click', saveAsPdf);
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
      state.printPrefs.pageSize = next;
      // Sensible defaults when switching between large and pocket sizes
      if (next === 'A7' || next === 'A8') {
        state.printPrefs.includeNotes = false;
      } else {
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
