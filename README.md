# धार्मिक गीत व गुरबाणी संग्रह (Religious Songs & Gurbani Archive)

A serene, searchable web archive of **48 curated Gurbani shabads, aartis, bhajans, saloks, and Sanskrit mantras**, published with GitHub Pages.

🌐 **Live Site:** [https://dg-code-source.github.io/religious-songs/](https://dg-code-source.github.io/religious-songs/)

## Standalone Markdown Lyric Documents

- **[gurbani-lyrics.md](gurbani-lyrics.md)** — 32 Gurbani shabads & banis (including complete Salok Mahala 9 — titles and phonetic Devanagari lyrics only)
- **[bhajan-lyrics.md](bhajan-lyrics.md)** — 17 bhajans, aartis, mantras, shlokas, and Gurbani meanings (timestamps and sender metadata stripped)

## Features

- **Tradition & collection filters:** Browse **All (48)**, **Gurbani (33)**, **Bhajans & Mantras (15)**, individual sub-collections, or your **Saved** bookmarks
- **Instant search** across Devanagari lyrics, Hindi/English titles, authors, singers, summaries, and translations (press `/` to focus)
- **Word-meaning overlay (all 33 Gurbani entries):** Click, tap, or press `Enter` on any underlined Gurbani word in Reader Modal or Book View to open a floating popover with its **Hindi** and **English** meaning, Roman pronunciation, compound split (when applicable), and archive frequency — keeping the main text pure and uncluttered
- **Serene ivory / deep navy / saffron-gold theme** with **Light & Dark mode** toggle
- **Adjustable Devanagari font size** (`A−` / `A+`), remembered across visits
- **Two reading modes:** Card Grid and Continuous **Book View**, plus a distraction-free **Reader Modal** (`←` / `→` navigation, `Esc` to close, deep-linkable `#id` URLs)
- **YouTube listen links** & **reference links** where available (including direct timestamps for *Nanak Shah Fakir*)
- **One-click Copy Lyrics** button and **Print-friendly** stylesheets
- **Offline/local ready:** zero build step and zero runtime dependencies (`data.js` works even over `file://`)

## Collections (48 Unique Entries)

| Tradition | Collection | Count |
|---|---|---:|
| **Gurbani** | **हर का बिलोवना संग्रह** (*Har Ka Bilovana Playlist*) | 7 |
| **Gurbani** | **नानक शाह फ़कीर** (*Nanak Shah Fakir Jukebox*) | 11 |
| **Gurbani** | **बाबा शेख़ फ़रीद सलोक** (*Baba Sheikh Farid Salok*) | 2 |
| **Gurbani** | **संत व भगत बाणी संग्रह** (*Sant & Bhagat Bani Playlist*) | 6 |
| **Gurbani** | **अन्य प्रमुख शबद** (*Individual & Radio Shabads*) | 5 |
| **Gurbani** | **गुरबाणी व अर्थ** (*Gurbani with Meanings*) | 2 |
| **Bhajans & Mantras** | **आरती व भजन** (*Aarti & Bhajan*) | 5 |
| **Bhajans & Mantras** | **मंत्र व श्लोक** (*Mantras & Shlokas*) | 10 |

## Structure

```text
.
├── index.html          # Main portal HTML
├── styles.css          # Ivory/navy/saffron theme, dark mode, print styles
├── app.js              # Vanilla JS search, tradition/collection filters, reader, bookmarks, copy
├── data.js             # Browser-ready dataset (48 entries)
├── gurbani-glossary.js # Word-by-word Hindi/English glossary for all 33 Gurbani entries (1,547 terms)
├── data/
│   └── shabads.json    # Structured JSON archive
├── gurbani-lyrics.md   # Gurbani titles & lyrics only
├── bhajan-lyrics.md    # Bhajans, aartis, mantras & shlokas (clean markdown)
├── assets/
│   └── favicon.svg     # ੴ SVG favicon
└── .nojekyll           # Serves static files directly on GitHub Pages
```
