# PROGRESS.md — postęp prac

## Etap 1 — SPEC, szkielet, routing, zakładki, Dexie ✅ (2026-11-28)

- `SPEC.md` dla PWA, `CLAUDE.md` (instrukcje projektu), `DECISIONS.md`.
- Vite 8 + React 19 + TypeScript (strict) + Tailwind 4 + vite-plugin-pwa (manifest `standalone`, service worker, ikony, apple-touch-icon, theme-color, safe area).
- Routing (React Router), dolne zakładki: Skanuj, Kolekcja, Lista życzeń, Ustawienia.
- Dexie: tabele `releases`, `collection`, `wishlist`, `settings` + repozytorium (dodawanie egzemplarzy, scalanie danych wydań, lista życzeń, wyszukiwanie po kodzie).
- i18n PL/EN z kontrolą kluczy, motyw jasny/ciemny/systemowy, toasty, baner offline.
- Testy: Vitest 19 ✅ (kody kreskowe, i18n, repozytorium), Playwright 8 ✅ (chromium + mobile-chromium). WebKit — patrz DECISIONS.md.

## Do zrobienia

- [ ] Etap 2 — warstwa API + mocki
- [ ] Etap 3 — backend Worker
- [ ] Etap 4 — skaner kodów
- [ ] Etap 5 — zdjęcie okładki + ręczne wyszukiwanie
- [ ] Etap 6 — szczegóły wydania + dodawanie
- [ ] Etap 7 — kolekcja, lista życzeń, eksport/import
- [ ] Etap 8 — onboarding, ustawienia, PL/EN, dostępność, offline
- [ ] Etap 9 — wdrożenie (po Twojej decyzji; najpierw uruchomienie lokalne)
