# गुरबाणी शबद संग्रह (Gurbani Shabad Archive)

A serene, searchable web archive of **31 curated Gurbani shabads, saloks, and devotional tracks** in **phonetic Hindi (Devanagari)**, extracted verbatim from the shared [Gemini conversation](https://share.gemini.google/gkfWrLJoBgFe) and published with GitHub Pages.

🌐 **Live Site:** [https://dg-code-source.github.io/gurbani/](https://dg-code-source.github.io/gurbani/)

## Features

- **Instant search** across Devanagari lyrics, Hindi/English titles, authors, singers, summaries, and collections (press `/` to focus)
- **Collection filters** + **Saved bookmarks** filter (stored locally in your browser)
- **Serene ivory / deep navy / saffron-gold theme** with **Light & Dark mode** toggle
- **Adjustable Devanagari font size** (`A−` / `A+`), remembered across visits
- **Two reading modes:** Card Grid and Continuous **Book View**, plus a distraction-free **Reader Modal** (`←` / `→` navigation, `Esc` to close, deep-linkable `#id` URLs)
- **YouTube listen links** on every shabad, including direct timestamps and alternate version links for *Nanak Shah Fakir*
- **One-click Copy Lyrics** button and **Print-friendly** stylesheets (print the whole view or a single shabad from the Reader)
- **Offline/local ready:** zero build step and zero runtime dependencies (`data.js` works even over `file://`)

## Collections Included (31 Unique Entries)

| Collection | Count | Notes |
|---|---:|---|
| **हर का बिलोवना संग्रह** (*Har Ka Bilovana Playlist*) | 7 | Playlist `PLdGD_iQrbXeEiGz0futRZBV58bDuFBtbO` |
| **नानक शाह फ़कीर** (*Nanak Shah Fakir Jukebox*) | 11 | All 13 jukebox tracks consolidated with `&t=` timestamps |
| **बाबा शेख़ फ़रीद सलोक** (*Baba Sheikh Farid Salok*) | 2 | Playlist `PLdGD_iQrbXeGcefEtCkf3jthZUtR1cmb7` |
| **संत व भगत बाणी संग्रह** (*Sant & Bhagat Bani Playlist*) | 6 | Playlist `PLdGD_iQrbXeHvxvrLuguLAsZCR44OZA__` |
| **अन्य प्रमुख शबद** (*Individual & Radio Shabads*) | 5 | Standalone & radio YouTube selections |

### Deduplication Notes

- Turns 2–3 (refusal/excerpt for *Main Banjaran Raam Ki*) are consolidated into Turn 1's full Devanagari lyrics (with optional Romanized transliteration and pronunciation notes preserved).
- Turn 12 (unidentified link for `dXPFQIA1koI`) is consolidated into Turn 13 (*Mera Saha Mai Har Darshan*).
- *Nanak Shah Fakir* Track 10 (*Nanak Aaya — Ensemble Version*, `37:37`) is linked as an alternate timestamp on Track 9 (*Nanak Aaya*).
- *Nanak Shah Fakir* Tracks 11 (`43:02`) and 12 (`48:28`, Edited) are combined into a single *Waheguru Waheguru* simran entry with both timestamp links.

## Structure

```text
.
├── index.html          # Main portal HTML
├── styles.css          # Ivory/navy/saffron theme, dark mode, print styles
├── app.js              # Vanilla JS search, filters, reader, bookmarks, copy
├── data.js             # Browser-ready dataset (works with file:// and Pages)
├── data/
│   └── shabads.json    # Structured JSON archive
├── assets/
│   └── favicon.svg     # ੴ SVG favicon
└── .nojekyll           # Serves static files directly on GitHub Pages
```
