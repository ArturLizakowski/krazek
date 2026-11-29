# Krążek

[![CI](https://github.com/ArturLizakowski/krazek/actions/workflows/ci.yml/badge.svg)](https://github.com/ArturLizakowski/krazek/actions/workflows/ci.yml)

PWA do skanowania i katalogowania płyt winylowych, CD i kaset. Główny cel: iPhone (Safari, aplikacja na ekranie początkowym); działa też na Androidzie i komputerze.

**Tylko frontend — bez własnego serwera.** Kolekcja, ustawienia i Twój token Discogs są zapisane w przeglądarce (IndexedDB); aplikacja łączy się z Discogs bezpośrednio.

- **Skan kodu kreskowego** (EAN-13/UPC-A) aparatem — zxing-wasm, bo Safari nie ma `BarcodeDetector`.
- **Ręczne wyszukiwanie**, szczegóły wydania z tracklistą i cenami z Discogs.
- **Zdjęcie okładki** → Claude (vision) → dopasowanie w Discogs (opcjonalnie, z Twoim kluczem Anthropic).
- **Kolekcja** offline: stan wg Goldmine, ceny, półki, filtry, sortowanie, wartość; **lista życzeń**.
- **Kopia zapasowa** JSON (bez kluczy), eksport/import CSV (także plik „Collection Export” z innej aplikacji i eksport Discogs).
- PL/EN, tryb jasny/ciemny, dostępność, działanie offline.

Aplikacja: <https://arturlizakowski.github.io/krazek/> · Dokumenty: [SPEC.md](SPEC.md), [DEPLOY.md](DEPLOY.md), [PROGRESS.md](PROGRESS.md), [DECISIONS.md](DECISIONS.md), [CLAUDE.md](CLAUDE.md).

## Szybki start

```bash
npm install
npm run dev          # http://localhost:5173
```

Bez tokenu działa tryb demo (kilkanaście przykładowych płyt). Prawdziwe dane: **Ustawienia → Połączenie z Discogs → Token Discogs** (token z <https://www.discogs.com/settings/developers>).

## Polecenia

| Polecenie | Co robi |
|---|---|
| `npm run dev` | serwer deweloperski (bez service workera) |
| `npm run build` / `npm run preview` | build produkcyjny / podgląd na :4173 (z service workerem) |
| `npm run typecheck` | TypeScript |
| `npm run lint` | oxlint |
| `npm test` | Vitest |
| `npm run check` | wszystko powyżej po kolei (to samo robi CI) |

Publikacja: każdy `git push` do `main` po zielonych testach publikuje aplikację na GitHub Pages (workflow `CI`, zadanie `pages`).

## Struktura

```
src/
  api/          wybór klienta: Discogs bezpośrednio (direct.ts) albo tryb demo (mock + dane przykładowe)
  discogs/      zapytania do Discogs z przeglądarki, normalizacja danych, rozpoznawanie okładek (Claude)
  components/   wspólne komponenty (arkusze, formularze, stany ekranów)
  db/           Dexie: releases, collection, wishlist, settings + repozytorium
  i18n/         słowniki PL (źródło kluczy) i EN
  lib/          CSV, kopia JSON, kompresja zdjęć, formatowanie, filtry kolekcji
  pages/        ekrany
  scanner/      kamera i dekodowanie kodów
  state/        konteksty React (ustawienia, API, i18n, toasty, uzupełnianie danych)
shared/         typy danych, kody kreskowe, normalizacja tokenu Discogs
```

## Licencje i dane

Dane o wydaniach i cenach pochodzą z Discogs. Ta aplikacja korzysta z API Discogs, ale nie jest powiązana z Discogs, sponsorowana ani popierana przez Discogs. „Discogs” jest znakiem towarowym Zink Media, LLC.
