# PROGRESS.md — postęp prac

## Etap 1 — SPEC, szkielet, routing, zakładki, Dexie ✅ (2026-11-28)

- `SPEC.md` dla PWA, `CLAUDE.md` (instrukcje projektu), `DECISIONS.md`.
- Vite 8 + React 19 + TypeScript (strict) + Tailwind 4 + vite-plugin-pwa (manifest `standalone`, service worker, ikony, apple-touch-icon, theme-color, safe area).
- Routing (React Router), dolne zakładki: Skanuj, Kolekcja, Lista życzeń, Ustawienia.
- Dexie: tabele `releases`, `collection`, `wishlist`, `settings` + repozytorium (dodawanie egzemplarzy, scalanie danych wydań, lista życzeń, wyszukiwanie po kodzie).
- i18n PL/EN z kontrolą kluczy, motyw jasny/ciemny/systemowy, toasty, baner offline.
- Testy: Vitest 19 ✅ (kody kreskowe, i18n, repozytorium), Playwright 8 ✅ (chromium + mobile-chromium). WebKit — patrz DECISIONS.md.

## Etap 2 — warstwa API + mocki ✅ (2026-11-28)

- Kontrakt `shared/apiTypes.ts` (wspólny z backendem), pomocnicze funkcje kodów kreskowych w `shared/barcode.ts`.
- `HttpApiClient`: nagłówek `X-Device-Id`, timeouty (20 s, /identify 60 s), przerwanie żądania, mapowanie błędów (`rate_limited` z `retryAfter`, offline, sieć, 404…), tłumaczenie błędów na komunikaty.
- `MockApiClient` (tryb demo): 15 prawdziwych wydań z Discogs (z Twojej kolekcji), generowane okładki, syntetyczne ceny w wybranej walucie, wyszukiwanie po kodzie (z wariantami UPC/EAN), wykonawcy, tytule, nr. kat., rozpoznawanie okładki.
- Wybór klienta: adres z Ustawień → `VITE_API_URL` → tryb demo. Sekcja „Połączenie z serwerem” z testem połączenia.
- Testy: Vitest 37 ✅, Playwright 14 ✅ (chromium + mobile-chromium).

## Etap 3 — backend (Cloudflare Worker) ✅ (2026-11-28)

- `api/` (npm workspace): `GET /health`, `GET /search`, `GET /release/:id`, `POST /identify`; działa z prefiksem `/api` i bez.
- Discogs: token w nagłówku, wymagany `User-Agent`, timeout 10 s, ponowienie wyszukiwania po kodzie z drugim zapisem UPC/EAN, normalizacja odpowiedzi do wspólnego kontraktu.
- `/identify`: multipart (JPEG/PNG/WebP ≤ 4 MB) → Claude vision (wymuszone narzędzie `report_release` → `{artist, title, confidence, visibleText}`) → dopasowanie w Discogs (dokładne → fraza → odczytany tekst), maks. 5 kandydatów; 422 gdy nic nie odczytano.
- Cache: pamięć izolatu + KV (jeśli podpięte) albo Cache API; wyszukiwanie i wydania 6 h.
- Limity: 60/min na urządzenie, 6/min dla `/identify`, 300/min na IP (binding Rate Limiting; w testach limiter w pamięci).
- CORS tylko dla `ALLOWED_ORIGINS` (także wzorce `https://*.domena`), obce originy → 403.
- Sekrety tylko w `wrangler secret` / `.dev.vars` (szablon `.dev.vars.example`).
- Testy Worker: 34 ✅; `wrangler deploy --dry-run` ✅; lokalny `wrangler dev` odpowiada poprawnie (health, 503 bez tokenu, 403 dla obcego originu).

## Etap 4 — skaner kodów EAN-13/UPC-A ✅ (2026-11-28)

- Kamera: `getUserMedia` (`facingMode: environment`), stany: uruchamianie, aktywna, brak zgody (z instrukcją dla iPhone'a), brak aparatu, brak HTTPS, błąd; zwalnianie aparatu po ukryciu karty; latarka tam, gdzie przeglądarka ją obsługuje.
- Detekcja: natywny `BarcodeDetector`, jeśli obsługuje EAN-13; w przeciwnym razie `barcode-detector` + zxing-wasm (plik WASM serwowany z własnej domeny i w cache service workera — skaner działa offline).
- Akceptacja kodu: poprawna suma kontrolna + ten sam kod w 2 klatkach; wibracja (Android).
- Ręczne wpisanie kodu z walidacją; po udanej zgodzie skaner startuje sam przy kolejnej wizycie.
- Wyniki dla kodu: dopasowania lokalne („Masz już w kolekcji”), kandydaci z Discogs, 1 wynik → od razu wydanie, 0 → zdjęcie okładki / ręczne wyszukiwanie, offline, błąd z ponowieniem.
- Testy: Vitest 41 ✅, Playwright 26 ✅ — w tym odczyt kodu z fałszywej kamery Chromium przez zxing-wasm.

## Etap 5 — zdjęcie okładki + ręczne wyszukiwanie ✅ (2026-11-28)

- Wybór formatu LP / CD / kaseta (natywne przyciski radio), „Zrób zdjęcie” (`capture="environment"`) i „Wybierz z galerii”.
- Kompresja w przeglądarce: dłuższy bok ≤ 1024 px, JPEG 0,82, z orientacją EXIF; ponowne kodowanie usuwa metadane (np. GPS).
- Wynik rozpoznania (wykonawca, tytuł, pewność, odczytany tekst) + do 5 kandydatów; „Nie ma właściwego wydania?” → wyszukiwanie z wypełnionymi polami.
- Wyszukiwanie ręczne: wykonawca, tytuł, nr katalogowy, dowolna fraza, format; zapytanie w adresie URL; „Pokaż więcej”; stany: podpowiedź, ładowanie, brak wyników, błąd, offline.
- Testy: Vitest 44 ✅, Playwright 40 ✅.

## Etap 6 — szczegóły wydania + dodawanie do kolekcji ✅ (2026-11-28)

- Szczegóły: okładka, tytuł, wykonawcy (bez numerów rozróżniających Discogs), format/rok/kraj, wytwórnia, nr kat., gatunki i style, kody, tracklista z nagłówkami stron, ceny (najniższa oferta, liczba ofert, data), link do Discogs, atrybucja.
- Dane natychmiast z wyniku wyszukiwania lub z lokalnej bazy, potem odświeżenie z API; dla posiadanych wydań świeże dane (np. ceny) zapisują się lokalnie, więc działają offline.
- Arkusz „Dodaj do kolekcji” (natywny `<dialog>`): stan płyty i okładki wg Goldmine z opisami, cena zakupu z walutą (parsowanie „129,99”, „1 299,50”), notatka; rozwijane: półka, pozycja, kolor, data zakupu (z podpowiedziami z kolekcji).
- Posiadane egzemplarze na stronie wydania, „Dodaj kolejny egzemplarz”, przełącznik listy życzeń; po dodaniu prośba o trwałe przechowywanie (`navigator.storage.persist()`).
- Testy: Vitest 49 ✅, Playwright 50 ✅.

## Etap 7 — kolekcja, lista życzeń, eksport i import ✅ (2026-11-28)

- Kolekcja: siatka/lista (zapamiętywana), wyszukiwanie (wykonawca, tytuł, wytwórnia, nr kat., kod, notatki, kolor — bez polskich znaków), filtry (format, stan, półka, gatunek), 8 sposobów sortowania, stan w adresie URL.
- Podsumowanie: liczba pozycji, wydano (suma cen zakupu wg walut), szacunkowa wartość rynkowa (najniższe oferty Discogs) z informacją, ile pozycji ma cenę.
- Egzemplarz: edycja wszystkich pól, usuwanie z potwierdzeniem; link do wydania.
- Lista życzeń: najniższa cena, „Kupione – do kolekcji” (wpis znika z listy), usuwanie z „Cofnij”.
- Kopia JSON: eksport (bez identyfikatora urządzenia), przywracanie „Scal” / „Zastąp” z walidacją pliku.
- CSV: eksport (UTF-8 z BOM), import trzech formatów: eksport Krążka, „Collection Export” z Twojej obecnej aplikacji (półki, kolory, tracklisty, gatunki z przecinkami), eksport kolekcji Discogs; ponowny import nie dubluje pozycji.
- Uzupełnianie danych z Discogs w tle (≤ 1 zapytanie/s, ponowienie po limicie, postęp w Ustawieniach i na liście kolekcji).
- Na iOS zapis plików przez arkusz udostępniania („Zachowaj w Plikach”), gdzie indziej zwykłe pobranie.
- Testy: Vitest 68 + Worker 34 ✅, Playwright 68 ✅.

## Etap 8 — onboarding, ustawienia, PL/EN, tryb ciemny, dostępność, offline ✅ (2026-11-28)

- Wprowadzenie (3 kroki) przy pierwszym starcie z ikony; pomijanie, ponowne uruchomienie z Ustawień, skrót do importu CSV i instrukcji instalacji.
- Ekran „Dodaj do ekranu początkowego”: kroki dla iPhone'a (Udostępnij → Do ekranu początkowego → Dodaj), przycisk instalacji w Chrome/Edge/Android, informacja gdy zainstalowana; baner w kolekcji na iOS (można ukryć na stałe).
- Ustawienia: język, motyw, waluty, dane, instalacja, połączenie, polityka prywatności (PL/EN), atrybucja Discogs, wersja.
- Dostępność: testy axe (WCAG 2.1 AA) na 9 ekranach w trybie jasnym i ciemnym — 0 poważnych naruszeń; pola dotyku ≥ 44 px; tekst skaluje się (Dynamic Type na iOS); fokus przenoszony na nowy ekran; `prefers-reduced-motion`.
- Offline: zainstalowana aplikacja otwiera się bez sieci (precache wszystkich ekranów i skanera), baner offline, granica błędu dla ekranów z przyciskiem „Spróbuj ponownie”.
- Podział kodu na ekrany; dane demo ładowane dopiero w trybie demo (główny plik JS 482 kB → bez ostrzeżeń buildu).
- Testy: Vitest 68 + Worker 34 ✅, Playwright 90 ✅ (2 pominięte celowo).

## Etap 9 — wdrożenie: przygotowane, czeka na Twoją decyzję ⏸

- `DEPLOY.md`: uruchomienie lokalne (demo i z backendem), test na iPhonie przez tunel HTTPS, kroki wdrożenia Workera i Pages, CORS, weryfikacja manifestu i service workera, import kolekcji, rozwiązywanie problemów.
- `public/_headers` (nagłówki bezpieczeństwa, `Permissions-Policy: camera=(self)`, cache dla `sw.js` i zasobów), `.env.example`, skrypty `pages:deploy` i `api:deploy`.
- `wrangler deploy --dry-run` przechodzi; samo wdrożenie wymaga Twojego logowania do Cloudflare oraz kluczy Discogs i Anthropic.
- Środowisko budowania nie ma dostępu do api.discogs.com ani api.anthropic.com — integracja jest pokryta testami na realistycznych odpowiedziach; prawdziwe klucze sprawdzimy przy wdrożeniu.

## Działanie lokalne ✅ (2026-11-28)

- Sprawdzone środowisko: Node 22.23, npm 10.9, Git 2.43, Wrangler 4.169 (w projekcie), Playwright 1.63 z Chromium. WebKit nadal niedostępny — pobieranie blokuje allowlista sieci (403), patrz DECISIONS.md.
- `npm run dev:full` — jedno polecenie uruchamia Worker (:8787) i aplikację (:5173) skierowaną na ten Worker; działa na macOS, Linuksie i Windows, `Ctrl+C` zatrzymuje oba procesy. Bez `api/.dev.vars` z `DISCOGS_TOKEN` wyświetla instrukcję zamiast startować.
- `/health` zwraca, które klucze ma serwer (`services.discogs`, `services.vision`, bez wartości); „Sprawdź połączenie” w Ustawieniach ostrzega o brakującym kluczu.
- Uzupełnianie danych zatrzymuje się od razu, gdy serwer nie ma tokenu Discogs (zamiast liczyć 243 błędy).
- Import prawdziwego pliku „Collection Export Mon Sep 07 2026.csv” sprawdzony: 272 egzemplarze, 243 wydania, 0 błędów, ponowny import nic nie dubluje (test jednorazowy, plik nie trafił do repozytorium).
- Lokalny test w przeglądarce: aplikacja w trybie „Serwer: http://localhost:8787”, test połączenia, CORS (obcy origin → 403), zatrzymanie obu procesów.
- `DEPLOY.md`: uruchomienie z backendem jednym poleceniem, instrukcja dla Windows krok po kroku, import Twojej kolekcji lokalnie, nowe pozycje w rozwiązywaniu problemów.
- Testy: Vitest 68 + Worker 35 ✅, Playwright 90 ✅ (chromium + mobile-chromium, 2 pominięte celowo).

## Poprawka: „zeskanowałem płyty i nie ma wyników” ✅ (2026-11-28)

- Przyczyna: aplikacja działała w trybie demo (`npm run dev`, brak `api/.dev.vars`). Tryb demo nie pyta Discogs i zna tylko 15 przykładowych wydań, a komunikat mówił „nie pasuje do żadnego wydania w Discogs”, co wprowadzało w błąd.
- Tryb demo jest teraz widoczny: baner na ekranach Skanuj / Okładka / Szukaj i na wynikach („Jak połączyć z Discogs”), w pustych wynikach prawdziwy powód zamiast „brak w Discogs”, w Ustawieniach → Połączenie z serwerem 3 kroki uruchomienia z tokenem.
- Backend: wyszukiwanie po kodzie próbuje dodatkowo zapisu ze spacjami (jak na okładce, np. `5 902898 173314`), a na końcu wyszukiwania tekstowego z filtrem dokładnego dopasowania kodu — więcej trafień dla płyt, których kod w Discogs wpisano niestandardowo.
- Testy: Vitest 69 + Worker 36 ✅, Playwright 92 ✅ (2 pominięte celowo).

## Etap 9 — wdrożenie jednym poleceniem ✅ przygotowane, czeka na Twoje uruchomienie (2026-11-28)

- `npm run deploy` (`scripts/deploy.mjs`, Windows/macOS/Linux): logowanie do Cloudflare (przeglądarka), wybór konta, Worker, sekrety z `api/.dev.vars` (`wrangler secret bulk`, tylko niepuste), build z adresem Workera, projekt i wdrożenie Pages, dopisanie domeny Pages do `ALLOWED_ORIGINS` i ponowne wdrożenie Workera, sprawdzenie `/health` (z nagłówkiem `Origin`), strony, manifestu (`display: standalone`) i `sw.js`; na końcu adres i kroki dla iPhone'a.
- Adresy odczytywane z pliku wyjściowego wranglera (`WRANGLER_OUTPUT_FILE_PATH`, wpisy `deploy` i `pages-deploy-detailed`), z zapasowym odczytem z tekstu; domena produkcyjna Pages wyliczana z adresu wdrożenia (działa też, gdy nazwa `krazek` jest zajęta).
- Sprawdzone w symulacji z atrapą wranglera: kolejność kroków, konto przekazane do wszystkich poleceń, tylko niepuste sekrety, adres Workera w zbudowanej aplikacji, jednokrotna zmiana `ALLOWED_ORIGINS`, ponowne uruchomienie bez błędów. Prawdziwego wdrożenia nie da się wykonać z tego środowiska (brak dostępu do api.cloudflare.com, logowanie wymaga Twojej przeglądarki).
- `DEPLOY.md` §5: wersja na iPhone'a krok po kroku, ręczne wdrożenie jako plan B, nowe pozycje w rozwiązywaniu problemów.
- Testy: Vitest 73 (w tym 4 dla pomocników wdrożenia) + Worker 36 ✅, Playwright 92 ✅.

## Publikacja na GitHubie ✅ (2026-11-29)

- Publiczne repozytorium: <https://github.com/ArturLizakowski/krazek> (bez licencji). Przed wysłaniem dane testowe z Twojej kolekcji (ceny, daty, identyfikatory) zastąpione fikcyjnymi w całej historii; sprawdzone na klonie z GitHuba — 0 wystąpień.
- CI (GitHub Actions): typecheck, lint, Vitest, build, Playwright na Chromium, mobile Chromium i — pierwszy raz — WebKit.
- Pierwszy przebieg: 134 testy ✅, 2 ❌ w WebKit, 1 niestabilny w Chromium:
  - oba błędy WebKit wynikają z ograniczenia Playwrighta (w trybie offline WebKit nie przepuszcza nawigacji ani doładowania kodu przez service worker — „internal error”); test skanera offline w WebKit sprawdza teraz stan offline na już otwartym ekranie, test „aplikacja otwiera się bez sieci” w WebKit jest pominięty z opisem — na iPhonie sprawdzisz to trybem samolotowym (DEPLOY.md §5.3);
  - niestabilny test banera instalacji: przeładowanie strony zdarzało się, zanim zapis do IndexedDB się zakończył — test czeka teraz na zapis (`readSetting`).
- `actions/upload-artifact@v6` (Node.js 24), plakietka CI w README, DEPLOY.md §5a: praca z GitHubem z Windows.

## GitHub Pages ✅ przygotowane (2026-11-29)

- Konfigurowalna ścieżka bazowa (`VITE_BASE`), build dla `/krazek/` z poprawnym manifestem, zakresem service workera i routingiem; `404.html` dla bezpośrednich linków.
- Workflow CI: po zielonych testach zadanie `pages` buduje i publikuje aplikację na <https://arturlizakowski.github.io/krazek/>; adres backendu ze zmiennej repozytorium `VITE_API_URL`.
- `npm run deploy:api` — tylko backend (Worker + sekrety + CORS dla `https://arturlizakowski.github.io`), na końcu instrukcja ustawienia `VITE_API_URL`; `ALLOWED_ORIGINS` zawiera już GitHub Pages.
- Sprawdzone: imitacja GitHub Pages w Chromium (start, link bezpośredni ze statusem 404 → aplikacja, nawigacja, SW `/krazek/`, offline, manifest, ikony, 0 błędnych odpowiedzi), symulacja `deploy:api` z atrapą wranglera, testy pomocników (Vitest 75).

## Poprawka: błąd połączenia przez adres/przykład z Discogs ✅ (2026-11-29)

- Pole „Adres API” odrzuca adresy Discogs z wyjaśnieniem; zapisany wcześniej adres Discogs jest pomijany (wraca tryb demo albo adres z konfiguracji).
- Token Discogs: Worker, `dev:full` i `deploy` biorą sam token z wklejonego przykładu `curl`/nagłówka; `YOUR_TOKEN` = brak tokenu (`/health` pokazuje `discogs: false`, `dev:full` wypisuje, co wkleić).
- Testy: Vitest 81 + Worker 37 ✅, Playwright 94 ✅ (nowy test pola „Adres API”).

## Tylko frontend: bez serwera, dane i token w przeglądarce ✅ (2026-11-29)

- Usunięty backend (`api/`, Cloudflare Worker) i skrypty wdrożenia; aplikacja łączy się z Discogs bezpośrednio z przeglądarki (`src/discogs/`: klient z tokenem w parametrze `token`, normalizacja, warianty kodu kreskowego, cache w pamięci strony), rozpoznawanie okładek — bezpośrednio z Claude API (opcjonalny klucz Anthropic).
- Ustawienia → **Połączenie z Discogs**: token (wklejony sam, z nagłówkiem albo cały przykład `curl`), opcjonalny klucz Anthropic, „Sprawdź połączenie” pokazuje nazwę konta Discogs, usuwanie kluczy; zapisane tylko w tej przeglądarce, poza kopiami JSON. Bez tokenu — tryb demo.
- Ekran okładki bez klucza Anthropic wyjaśnia, co zrobić; komunikaty błędów i polityka prywatności opisują brak serwera.
- Testy e2e (Playwright) usunięte na Twoją prośbę; CI: typecheck, lint, Vitest, build, publikacja na GitHub Pages.
- Sprawdzone w przeglądarce (Chromium) na atrapie Discogs: wklejenie całego `curl` → zapisany sam token, test połączenia z nazwą konta, skan kodu → strona wydania, zapytania bez nagłówka `Authorization` z tokenem w parametrze, klucz Anthropic (walidacja `sk-ant-`), usunięcie tokenu → tryb demo, w IndexedDB tylko klucz `discogsToken` (bez starych `apiUrl`/`deviceId`).
- Testy: Vitest 80 ✅, typecheck, lint i build bez błędów.

## Do zrobienia

- [ ] Wysłanie zmian na GitHuba (`git pull --ff-only ..\krazek-update.bundle main`, `git push`) i zielony CI z publikacją
- [ ] Na iPhonie: otworzyć https://arturlizakowski.github.io/krazek/, dodać do ekranu początkowego, wkleić token Discogs w Ustawieniach, zaimportować CSV
