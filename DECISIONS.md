# DECISIONS.md — decyzje projektowe

Format: data · decyzja · powód.

## Zmiana architektury (2026-11-29) — obowiązuje zamiast wpisów o backendzie niżej

- **Aplikacja tylko frontend, bez własnego serwera (na Twoją prośbę).** Instrukcje projektu przewidywały backend na Cloudflare Workers z kluczami w `wrangler secrets`; na Twoje polecenie wszystko działa w przeglądarce: kolekcja i ustawienia w IndexedDB, zapytania do Discogs (i opcjonalnie Claude) wprost z przeglądarki. Usunięte: `api/` (Worker), `npm run dev:full`, `deploy`, `deploy:api`, `public/_headers`, `.env.example`. Wpisy o backendzie, CORS i limitach na urządzenie niżej są historyczne.
- **Token Discogs i klucz Anthropic wpisujesz w Ustawieniach; zostają tylko w tej przeglądarce (IndexedDB, tabela `settings`) i nie trafiają do kopii JSON** (kopie zawierają tylko ustawienia z białej listy). Cena tego wyboru: token jest dostępny dla każdego, kto ma dostęp do tej przeglądarki, i dla skryptów z tej samej domeny (`arturlizakowski.github.io` jest wspólna dla stron GitHub Pages wszystkich Twoich repozytoriów). Dla aplikacji jednej osoby to akceptowalne; na wspólnym urządzeniu token trzeba usunąć.
- **IndexedDB, nie localStorage.** Prosiłeś o „przeglądarkę / local storage” — IndexedDB to też pamięć przeglądarki, ale bez limitu ~5 MB i blokowania strony przy zapisie; 272 wydania z tracklistami i danymi rynkowymi mogłyby przekroczyć limit localStorage.
- **Token w parametrze `token`, nie w nagłówku `Authorization`.** Discogs obsługuje oba sposoby; bez własnych nagłówków zapytanie jest „proste” w sensie CORS, więc przeglądarka nie wysyła preflightu (zapytania z nagłówkiem `Authorization` wymagałyby, żeby Discogs odpowiadał na `OPTIONS`). Wada: token jest w adresie zapytania (widoczny w narzędziach deweloperskich tej przeglądarki). Ze środowiska budowania nie da się sprawdzić prawdziwego API (brak dostępu do api.discogs.com) — klient jest pokryty testami na realistycznych odpowiedziach, a ostateczny test to Twoje „Sprawdź połączenie”.
- **Claude z przeglądarki** z nagłówkiem `anthropic-dangerous-direct-browser-access: true` (Anthropic wymaga go przy wywołaniach z przeglądarki, bo klucz jest wtedy po stronie użytkownika). Funkcja opcjonalna; bez klucza ekran okładki wyjaśnia, co zrobić.
- **Logika z Workera przeniesiona do `src/discogs/`** (normalizacja odpowiedzi, warianty kodu kreskowego, dopasowanie okładek) razem z testami jednostkowymi — zachowanie wyszukiwania się nie zmieniło.
- **Testy e2e (Playwright) usunięte na Twoją prośbę.** Instrukcje projektu wymagały ich po każdym etapie; zostały typecheck, lint, testy jednostkowe (Vitest) i build — lokalnie (`npm run check`) i w CI. Interfejs nie jest już sprawdzany automatycznie w przeglądarce, więc zmiany ekranów warto przeklikać ręcznie.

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

## UX i dostępność

- **2026-11-28 · Brak toastu „gotowa do pracy offline”.** Pojawiał się przy pierwszym uruchomieniu i zasłaniał przyciski, a nic nie wnosił; zostaje tylko toast o nowej wersji.
- **2026-11-28 · Testy dostępności axe-core (`@axe-core/playwright`) w e2e.** Automatyczna kontrola kontrastu i semantyki w obu motywach; uzupełnia ręczny test VoiceOver na iPhonie.
- **2026-11-28 · Ekrany ładowane leniwie (React.lazy).** Mniejszy start aplikacji; wszystkie części są w precache, więc offline działa tak samo.
- **2026-11-28 · Na iOS pliki eksportu przez arkusz udostępniania.** W aplikacji z ekranu początkowego `<a download>` bywa zawodne; arkusz pozwala „Zachowaj w Plikach”.

## Backend

- **2026-11-28 · Worker jako osobny pakiet `api/` w npm workspaces.** Jedno `npm install` w katalogu głównym instaluje frontend i backend; wspólne typy z `shared/`.
- **2026-11-28 · Endpointy bez prefiksu, ale `/api/...` też działa.** Worker może stać na własnej domenie (`krazek-api.<konto>.workers.dev`) albo pod `/api` domeny frontendu.
- **2026-11-28 · Model Claude konfigurowalny (`CLAUDE_MODEL`, domyślnie `claude-haiku-4-5`).** Najtańszy aktualny model z obsługą obrazów wystarcza do odczytania okładki; nazwa modelu nie jest wpisana w kod na sztywno. Odpowiedź wymuszona narzędziem (`tool_choice`) — zawsze poprawny JSON.
- **2026-11-28 · Cache: pamięć + KV albo Cache API.** Dokumentacja Cloudflare podaje, że Cache API nie działa na `*.workers.dev`; dlatego opcjonalny KV (`CACHE_KV`) — darmowy limit zapisów KV wystarczy dla jednej osoby.
- **2026-11-28 · Limity przez binding Rate Limiting** (okna 10/60 s to ograniczenie Cloudflare). Klucz: `X-Device-Id` (UUID z aplikacji) lub IP; dodatkowo limit na IP, bo identyfikator urządzenia można podmienić.
- **2026-11-28 · CORS:** żądanie z nieznanym `Origin` → 403 (nie tylko brak nagłówków CORS). Żądania bez `Origin` (curl) przechodzą, ale podlegają limitom.
- **2026-11-28 · Waluta cen:** lista walut `curr_abbr` Discogs (EUR, USD, GBP, CAD, AUD, JPY, CHF, MXN, BRL, NZD, SEK, ZAR) — PLN nie jest obsługiwany przez Discogs, domyślnie EUR.
- **2026-11-28 · `npm audit`: 4 ostrzeżenia „moderate” w `glob`/`minimatch` (zależność `workbox-build` używana tylko przy buildzie).** Proponowana naprawa to downgrade `vite-plugin-pwa` do 1.x — nie stosuję, bo nie dotyczy kodu w przeglądarce ani Workera.

- **2026-11-28 · Tryb demo zawsze widoczny na ekranach wyszukiwania.** Użytkownik zeskanował prawdziwe płyty w trybie demo i dostał „brak w Discogs”. Baner + osobne komunikaty pustych wyników dla trybu demo; liczby przykładowych płyt nie wpisuję w tekst („kilkanaście”), żeby nie rozjechała się z danymi.
- **2026-11-28 · Kolejność prób przy wyszukiwaniu po kodzie:** cyfry → wariant UPC/EAN z/bez zera → zapis ze spacjami → `q=<cyfry>` z filtrem `sameBarcode`. Dokumentacja Discogs podaje przykład parametru `barcode` ze spacjami, a wytyczne bazy każą wpisywać kod „jak na wydaniu”; nie da się tego zweryfikować z tego środowiska (brak dostępu do api.discogs.com), więc tańsze próby idą pierwsze, a każda odpowiedź jest w cache.

- **2026-11-28 · „Wersja na iOS” = wdrożona PWA instalowana z Safari.** Tak zakładają instrukcje projektu. Natywna aplikacja z App Store wymagałaby Maca z Xcode i konta Apple Developer — poza zakresem.
- **2026-11-28 · Wdrożenie jednym poleceniem (`npm run deploy`) uruchamiane przez Ciebie.** Środowisko budowania nie ma dostępu do Cloudflare, a logowanie (`wrangler login`) wymaga Twojej przeglądarki; skrypt robi resztę sam i jest idempotentny.
- **2026-11-28 · Frontend nadal na Cloudflare Pages.** Wrangler 4.169 przekierowuje nowe projekty Pages do Workers Static Assets tylko przy uruchomieniu przez agenta AI; instrukcje projektu wskazują Pages, więc zostaje Pages (Ty uruchamiasz skrypt, bez przekierowania).
- **2026-11-28 · Bez KV przy pierwszym wdrożeniu.** Cache API nie działa na `*.workers.dev`, zostaje cache w pamięci izolatu; dla jednej osoby limit Discogs (60/min) wystarcza. KV można dodać później (DEPLOY.md §5.4).
- **2026-11-28 · Domena Pages w CORS po wdrożeniu frontendu.** Adres Pages znamy dopiero po pierwszym wdrożeniu (może mieć losową końcówkę), więc skrypt dopisuje go do `ALLOWED_ORIGINS` w `wrangler.toml` (trwale, w repozytorium) i ponownie wdraża Workera.

- **2026-11-29 · Publiczne repozytorium `krazek` na GitHubie, bez licencji.** Kod widoczny dla wszystkich, ale bez licencji wszystkie prawa zastrzeżone (nikt nie może go legalnie kopiować ani używać).
- **2026-11-29 · Dane testowe zanonimizowane także w historii.** Pliki `collection-export.csv` (testy jednostkowe i e2e) zawierały 7 wierszy z Twojej kolekcji z cenami zakupu, datami i identyfikatorami. Przed pierwszym wysłaniem na GitHuba ceny, daty i `UniqueId` zastąpiłem fikcyjnymi we wszystkich commitach (`git filter-branch`, historia nie była jeszcze nigdzie wysłana); tytuły i ID wydań Discogs zostały, bo to dane publiczne.
- **2026-11-29 · CI w GitHub Actions z WebKit.** Workflow `.github/workflows/ci.yml` uruchamia to samo co `npm run check` (typecheck, lint, Vitest, build, Playwright) na Chromium i WebKit — runnery GitHuba mogą pobrać WebKit, którego nie było w środowisku budowania.

- **2026-11-29 · Frontend na GitHub Pages (na Twoją prośbę), backend nadal na Cloudflare Workers.** Instrukcje projektu wskazywały Cloudflare Pages; oba warianty działają (`npm run deploy` = całość na Cloudflare, GitHub Pages = workflow + `npm run deploy:api`). Backend nie może przejść na GitHub Pages — tam są tylko pliki statyczne, a token Discogs musi zostać po stronie serwera.
- **2026-11-29 · Ścieżka bazowa przez `VITE_BASE`.** Domyślnie `/` (Cloudflare, lokalnie, testy e2e); dla GitHub Pages `/krazek/`: `base` w Vite, `basename` routera, `id`/`start_url`/`scope` manifestu, ikony względne, `navigateFallback` service workera. Sprawdzone na imitacji GitHub Pages: start → `/krazek/welcome`, bezpośredni link (`404.html`), nawigacja, zakres SW `/krazek/`, otwarcie offline, manifest i ikony bez błędów.
- **2026-11-29 · Publikacja na GitHub Pages w tym samym workflow co testy** (zadanie `pages` z `needs: check`) — nie da się opublikować wersji z czerwonymi testami. Adres backendu jako zmienna repozytorium `VITE_API_URL` (nie sekret — i tak trafia do publicznego kodu JS); bez niej publikuje się tryb demo.
- **2026-11-29 · `404.html` tylko w buildzie dla GitHub Pages.** Na Cloudflare Pages obecność `404.html` wyłącza tryb SPA, więc kopia powstaje w kroku workflow, nie w zwykłym buildzie.

- **2026-11-29 · Odporność na wklejenie przykładu `curl` z Discogs.** Strona tokenów Discogs pokazuje `curl … -H "Authorization: Discogs token=YOUR_TOKEN"`; zdarzyło się wklejenie tego zamiast tokenu. Worker, `npm run dev:full` i `npm run deploy` wyciągają sam token z takiego tekstu (`shared/discogsToken.ts`), `YOUR_TOKEN` traktują jak brak tokenu, a pole „Adres API” w Ustawieniach nie przyjmuje adresów `discogs.com` (zapisany wcześniej taki adres jest ignorowany).

## Testy i środowisko

- **2026-11-28 · WebKit w Playwright niedostępny w środowisku budowania.** Pobranie przeglądarki WebKit blokuje allowlista sieci (`playwright.download.prss.microsoft.com`, `cdn.playwright.dev`). Projekt `webkit` jest skonfigurowany i uruchomisz go lokalnie po `npx playwright install webkit`. Zastępczo testy biegną też w projekcie `mobile-chromium` (viewport telefonu, dotyk). Ostateczna weryfikacja Safari: test na fizycznym iPhonie.
- **2026-11-28 · WebKit — ponowna próba (sesja „działanie lokalne”).** `playwright install webkit` nadal kończy się 403 z allowlisty. Testy WebKit uruchomisz na Windows (Playwright obsługuje tam WebKit bez dodatkowych pakietów systemowych).
- **2026-11-28 · `npm run dev:full` jako własny skrypt Node (`scripts/dev-full.mjs`) zamiast pakietu `concurrently`.** Zero nowych zależności; `shell: true` jest wymagane do uruchomienia `npm.cmd` na Windows (Node ≥ 20.12), drzewo procesów zatrzymywane przez `taskkill /T` (Windows) lub grupę procesów (macOS/Linux).
- **2026-11-28 · `/health` podaje `services: { discogs, vision }`.** Tylko informacja, czy klucz jest ustawiony — nigdy jego wartość. Najczęstszy problem przy uruchomieniu lokalnym to brak `api/.dev.vars`; teraz widać go w Ustawieniach zamiast ogólnego błędu przy pierwszym wyszukiwaniu.
- **2026-11-28 · `engines.node >= 20.19` w `package.json`.** Minimalna wersja wymagana przez Vite 8; `npm install` ostrzeże przy starszym Node.
- **2026-11-28 · E2E na buildzie produkcyjnym (`vite preview`) w trybie demo.** Testuje prawdziwy service worker i manifest.
- **2026-11-28 · Fałszywa kamera Chromium:** `global-setup` generuje wideo Y4M z kodem EAN-13 (5902898173314, Kali – V8T z danych demo); Chromium odtwarza je jako obraz z kamery.
