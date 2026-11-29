# Krążek

[![CI](https://github.com/ArturLizakowski/krazek/actions/workflows/ci.yml/badge.svg)](https://github.com/ArturLizakowski/krazek/actions/workflows/ci.yml)

PWA do skanowania i katalogowania płyt winylowych, CD i kaset. Główny cel: iPhone (Safari, aplikacja na ekranie początkowym); działa też na Androidzie i komputerze.

- **Skan kodu kreskowego** (EAN-13/UPC-A) aparatem — zxing-wasm, bo Safari nie ma `BarcodeDetector`.
- **Zdjęcie okładki** → Claude (vision) → dopasowanie w Discogs (do 5 kandydatów).
- **Ręczne wyszukiwanie**, szczegóły wydania z tracklistą i cenami z Discogs.
- **Kolekcja** offline (IndexedDB): stan wg Goldmine, ceny, półki, filtry, sortowanie, wartość; **lista życzeń**.
- **Kopia zapasowa** JSON, eksport/import CSV (także plik „Collection Export” z innej aplikacji i eksport Discogs).
- PL/EN, tryb jasny/ciemny, dostępność (WCAG 2.1 AA wg axe), działanie offline.

Dokumenty: [SPEC.md](SPEC.md) (specyfikacja), [DEPLOY.md](DEPLOY.md) (uruchomienie i wdrożenie), [PROGRESS.md](PROGRESS.md), [DECISIONS.md](DECISIONS.md), [CLAUDE.md](CLAUDE.md) (instrukcje projektu).

## Szybki start

```bash
npm install          # instaluje też backend (npm workspaces)
npm run dev          # http://localhost:5173 — tryb demo z danymi przykładowymi
```

Z prawdziwymi danymi z Discogs (frontend + Worker jednym poleceniem):

```bash
cp api/.dev.vars.example api/.dev.vars   # Windows: copy api\.dev.vars.example api\.dev.vars
# wpisz DISCOGS_TOKEN (i opcjonalnie ANTHROPIC_API_KEY) w api/.dev.vars
npm run dev:full     # Worker :8787 + aplikacja :5173
```

Wersja na iPhone'a: **GitHub Pages** — <https://arturlizakowski.github.io/krazek/> (publikuje się sama po `git push`, backend: `npm run deploy:api`) albo całość na Cloudflare: `npm run deploy`. Potem w Safari „Do ekranu początkowego”.

Szczegóły, Windows i iPhone — [DEPLOY.md](DEPLOY.md).

## Polecenia

| Polecenie | Co robi |
|---|---|
| `npm run dev` | serwer deweloperski (bez service workera), tryb demo |
| `npm run dev:full` | Worker + serwer deweloperski razem, z prawdziwym Discogs (wymaga `api/.dev.vars`) |
| `npm run build` / `npm run preview` | build produkcyjny / podgląd na :4173 (z service workerem) |
| `npm run api:dev` | Worker lokalnie na :8787 (wymaga `api/.dev.vars`) |
| `npm run typecheck` | TypeScript (frontend + Worker) |
| `npm run lint` | oxlint |
| `npm test` | Vitest (frontend + Worker) |
| `npm run e2e` | Playwright (build + podgląd + testy) |
| `npm run check` | wszystko powyżej po kolei |
| `npm run deploy` | **pełne wdrożenie na Cloudflare jednym poleceniem** (logowanie, Worker, sekrety, Pages, CORS, sprawdzenie) |
| `npm run deploy:api` | tylko backend (Worker) — dla aplikacji na GitHub Pages; wypisuje wartość zmiennej `VITE_API_URL` |
| `npm run pages:deploy` | build i wdrożenie frontendu na Cloudflare Pages |
| `npm run api:deploy` | wdrożenie Workera |

Przed pierwszym `npm run e2e` zainstaluj przeglądarki: `npx playwright install chromium webkit`. Projekt `webkit` (silnik Safari) jest pomijany, jeśli WebKit nie jest zainstalowany.

## Struktura

```
src/
  api/          klient HTTP, tryb demo (mock + dane przykładowe)
  components/   wspólne komponenty (arkusze, formularze, stany ekranów)
  db/           Dexie: releases, collection, wishlist, settings + repozytorium
  i18n/         słowniki PL (źródło kluczy) i EN
  lib/          CSV, kopia JSON, kompresja zdjęć, formatowanie, filtry kolekcji
  pages/        ekrany
  scanner/      kamera i dekodowanie kodów
  state/        konteksty React (ustawienia, API, i18n, toasty, uzupełnianie danych)
shared/         kontrakt API i kody kreskowe (wspólne z backendem)
api/            Cloudflare Worker: /search, /release/:id, /identify, /health
e2e/            testy Playwright (fałszywa kamera z kodem EAN-13)
```

## Licencje i dane

Dane o wydaniach i cenach pochodzą z Discogs. Ta aplikacja korzysta z API Discogs, ale nie jest powiązana z Discogs, sponsorowana ani popierana przez Discogs. „Discogs” jest znakiem towarowym Zink Media, LLC.
