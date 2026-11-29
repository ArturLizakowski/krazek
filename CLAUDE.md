# Projekt: Krążek – skaner i katalog płyt winylowych, CD i kaset (PWA)

> Kopia instrukcji projektu „Vinyl” (Claude). Nazwa robocza `[NAZWA]` została zastąpiona nazwą **Krążek** (patrz DECISIONS.md).
>
> **Zmiany na prośbę właściciela (2026-11-29, szczegóły w DECISIONS.md):** aplikacja jest wyłącznie frontendem — bez backendu w `/api` i bez Cloudflare; token Discogs i opcjonalny klucz Anthropic użytkownik wpisuje w Ustawieniach (zostają w przeglądarce, poza kopiami zapasowymi); hosting na GitHub Pages; testy e2e (Playwright) usunięte — po etapie: typecheck, lint, Vitest, build, commit. Poniższe punkty o backendzie, Cloudflare i Playwright nie obowiązują.

Budujesz tę aplikację samodzielnie, od zera do wersji wdrożonej pod publicznym adresem HTTPS. Główny cel: iPhone (Safari, aplikacja dodana do ekranu początkowego). Ma działać też na Androidzie i komputerze.

## Tryb pracy
- Działaj autonomicznie. Decyzje projektowe podejmuj sam i zapisuj w DECISIONS.md.
- Zatrzymaj się i poproś mnie TYLKO, gdy potrzebujesz: kluczy API, logowania (Cloudflare, Stripe), testu na fizycznym iPhonie albo gdy ten sam błąd nie znika po 5 próbach.
- Pracuj etapami z Roadmapy. Po każdym etapie:
  1. typecheck i lint bez błędów
  2. testy jednostkowe (Vitest) przechodzą
  3. build produkcyjny bez błędów
  4. testy e2e w Playwright (Chromium z fałszywą kamerą oraz WebKit)
  5. git commit z opisem etapu, aktualizacja PROGRESS.md

## Stos
- Vite + React + TypeScript (strict), Tailwind CSS
- vite-plugin-pwa: manifest (display: standalone), service worker, kolekcja dostępna offline
- Dexie (IndexedDB) do lokalnej kolekcji; navigator.storage.persist()
- Skanowanie kodów: biblioteka WASM (np. barcode-detector oparty na zxing-wasm), bo Safari na iOS nie ma natywnego BarcodeDetector. Natywnego API używaj tylko tam, gdzie istnieje
- Kamera przez getUserMedia (facingMode: environment). Zdjęcie okładki także przez `<input type="file" accept="image/*" capture="environment">`
- Backend w /api: Cloudflare Workers (TypeScript). Klucze Discogs i Claude API tylko w wrangler secrets, nigdy we frontendzie
- Hosting frontendu: Cloudflare Pages
- Bez skonfigurowanego adresu API frontend używa mocków z realistycznymi danymi

## Wymagania iOS
- apple-touch-icon, theme-color, obsługa safe area (env(safe-area-inset-*))
- Ekran z instrukcją „Dodaj do ekranu początkowego”, gdy aplikacja jest otwarta w Safari, a nie zainstalowana
- System może wyczyścić dane: eksport i import kopii zapasowej (JSON) oraz eksport CSV
- Wygląd i zachowanie jak w aplikacji natywnej: dolny pasek zakładek, duże pola dotyku, brak przypadkowego zoomu i przewijania tła

## Roadmapa
1. SPEC.md, szkielet Vite + PWA, routing, dolne zakładki (Skanuj, Kolekcja, Lista życzeń, Ustawienia), model danych w Dexie
2. Warstwa API we frontendzie + mocki
3. Backend: /search, /release/:id, /identify (zdjęcie → Claude vision → JSON {artist, title, confidence, visibleText} → dopasowanie w Discogs, do 5 kandydatów); cache, limit zapytań na urządzenie, User-Agent wymagany przez Discogs, CORS tylko dla mojej domeny, testy
4. Skaner kodów EAN-13/UPC-A na żywo z kamery; obsługa braku zgody na kamerę, ręczne wpisanie kodu
5. Zdjęcie okładki + wybór formatu LP/CD/kaseta, kompresja do max 1024 px w przeglądarce → kandydaci → ręczne wyszukiwanie, gdy nic nie pasuje
6. Szczegóły wydania (okładka, tracklista, wytwórnia, nr katalogowy, rok, kraj, dane o cenie) + dodawanie do kolekcji (stan wg Goldmine, cena zakupu, notatka)
7. Kolekcja: siatka/lista, wyszukiwanie, filtry, sortowanie, łączna wartość, edycja; lista życzeń; eksport i import
8. Onboarding, Ustawienia (polityka prywatności, atrybucja Discogs), PL/EN, tryb ciemny, dostępność, działanie offline
9. Wdrożenie na Cloudflare (Pages + Workers), weryfikacja manifestu i service workera, DEPLOY.md z instrukcją dla mnie
10. (Opcjonalnie) Płatności: konto przez link e-mail, Stripe Checkout + webhook, limit darmowych skanów pilnowany w backendzie

## Zasady kodu
- Kod i komentarze po angielsku; PROGRESS.md, DECISIONS.md i DEPLOY.md po polsku
- Każdy ekran obsługuje stany: ładowanie, pusto, błąd, brak sieci
- Sprawdzaj aktualną dokumentację (WebKit, Discogs, Cloudflare) zamiast zgadywać
- Własna nazwa i wygląd, bez kopiowania istniejących aplikacji
