# DECISIONS.md — decyzje projektowe

Format: data · decyzja · powód.

## Produkt

- **2026-11-28 · Nazwa: „Krążek”.** Instrukcje miały placeholder `[NAZWA]`. Krótkie polskie słowo na płytę (winyl i CD), własne, bez skojarzeń z istniejącymi aplikacjami. `short_name` w manifeście też „Krążek” (iOS dobrze wyświetla polskie znaki). Identyfikatory w kodzie: `krazek`.
- **2026-11-28 · SPEC.md przepisany pod PWA.** Wcześniejsza specyfikacja (Swift/SwiftUI) przestała obowiązywać, bo instrukcje projektu zmieniły stos na Vite + React. Z poprzedniej wersji zostały: podział `releases` / `collection` (wydanie vs fizyczny egzemplarz) i import pliku „Collection Export” (Twoja kolekcja: 272 egzemplarze).
- **2026-11-28 · Brak instrukcji CLAUDE.md w folderze.** Instrukcje projektu zapisałem jako `CLAUDE.md` w repozytorium, żeby kolejne sesje miały je pod ręką.
- **2026-11-28 · Onboarding tylko przy starcie z `/`.** `/` to `start_url` z manifestu. Bezpośrednie linki (i testy e2e) nie są przekierowywane — prostsze niż flaga testowa w kodzie produkcyjnym.
- **2026-11-28 · Strona startowa po onboardingu: Kolekcja.** Pusta kolekcja i tak prowadzi do skanera przyciskiem.
- **2026-11-28 · Twoja kolekcja nie jest wbudowana w aplikację.** Aplikacja będzie pod publicznym adresem; wbudowanie prywatnych danych (ceny, notatki) ujawniłoby je. Kolekcję wczytasz z pliku CSV w Ustawieniach (iPhone: aplikacja Pliki). Dane przykładowe trybu demo pochodzą z 15 publicznych wydań z Discogs.

## Technologia

- **2026-11-28 · Szablon Vite 8 + React 19 + TypeScript 7 + oxlint.** Domyślny szablon `create-vite`; lint przez oxlint (szybki, ma reguły react-hooks i jsx-a11y) zamiast ESLinta — mniej zależności. Reguła `only-export-components` wyłączona (dotyczy tylko HMR, a providery kontekstu eksportują hooki).
- **2026-11-28 · React Router 8 (pakiet `react-router`), `createBrowserRouter`.** Stabilne API `RouterProvider`/`NavLink`/`useNavigate`.
- **2026-11-28 · Tailwind CSS 4** (plugin `@tailwindcss/vite`), ciemny motyw przez klasę `.dark` na `<html>` (ustawienie System/Jasny/Ciemny), kolory semantyczne jako zmienne CSS (`--bg`, `--surface`, `--accent`…).
- **2026-11-28 · Własne i18n zamiast biblioteki.** Słownik PL jest źródłem kluczy, EN jest typowany `Record<MessageKey, string>` — brak klucza = błąd kompilacji. Liczba mnoga przez `Intl.PluralRules` (PL: one/few/many).
- **2026-11-28 · Dynamic Type na iOS:** `font: -apple-system-body` na `<html>` (w `@supports`), wszystkie rozmiary w `rem`.
- **2026-11-28 · Brak przypadkowego zoomu bez blokowania powiększania:** pola formularzy ≥ 16 px (Safari nie przybliża), `touch-action: manipulation`; nie używamy `maximum-scale=1` (dostępność).
- **2026-11-28 · Brak przewijania tła:** `body` bez przewijania (`overscroll-behavior: none`), przewija się tylko `<main>`; arkusze jako natywny `<dialog>` (modalny, blokuje tło).
- **2026-11-28 · Service worker w trybie `prompt`.** Nowa wersja nie przeładowuje się sama w trakcie edycji — toast „Odśwież”. SW wyłączony w `npm run dev`, włączony w buildzie.
- **2026-11-28 · Okładki z Discogs w runtime cache (CacheFirst, 180 dni, odpowiedzi opaque).** Kolekcja pokazuje okładki offline.
- **2026-11-28 · Kontrakt API w `shared/apiTypes.ts`,** importowany przez frontend i Worker — jedna definicja typów żądań i odpowiedzi.
- **2026-11-28 · Model danych:** `releases` (cache metadanych Discogs) + `collection` (egzemplarze) + `wishlist` + `settings`. Rekord częściowy (bez `fetchedAt`) nigdy nie nadpisuje pełnego. Wydanie bez odwołań jest usuwane.

## Testy i środowisko

- **2026-11-28 · WebKit w Playwright niedostępny w środowisku budowania.** Pobranie przeglądarki WebKit blokuje allowlista sieci (`playwright.download.prss.microsoft.com`, `cdn.playwright.dev`). Projekt `webkit` jest skonfigurowany i uruchomisz go lokalnie po `npx playwright install webkit`. Zastępczo testy biegną też w projekcie `mobile-chromium` (viewport telefonu, dotyk). Ostateczna weryfikacja Safari: test na fizycznym iPhonie.
- **2026-11-28 · E2E na buildzie produkcyjnym (`vite preview`) w trybie demo.** Testuje prawdziwy service worker i manifest.
- **2026-11-28 · Fałszywa kamera Chromium:** `global-setup` generuje wideo Y4M z kodem EAN-13 (5902898173314, Kali – V8T z danych demo); Chromium odtwarza je jako obraz z kamery.
