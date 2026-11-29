# SPEC.md — Krążek: skaner i katalog płyt (PWA)

> Wersja 1.1 · 2026-11-29 · Źródło prawdy dla zakresu. Od 1.1 aplikacja jest wyłącznie frontendem (bez własnego serwera) — decyzja w DECISIONS.md.
> Wartości w przykładach JSON są poglądowe.

## 1. Cel i założenia

- PWA dla iPhone'a (Safari, aplikacja na ekranie początkowym), działa też na Androidzie i komputerze.
- Kolekcja przechowywana lokalnie (IndexedDB przez Dexie), dostępna offline. Bez kont użytkowników.
- **Bez własnego serwera.** Przeglądarka łączy się bezpośrednio z Discogs tokenem użytkownika (zapisanym w IndexedDB), a rozpoznawanie okładek — bezpośrednio z Claude API kluczem użytkownika (opcjonalnie).
- Bez tokenu Discogs aplikacja działa w **trybie demo** na realistycznych danych przykładowych.
- Hosting: GitHub Pages (`https://arturlizakowski.github.io/krazek/`), publikacja po zielonym CI.
- Języki: polski i angielski. Motyw jasny i ciemny.

## 2. Ekrany

Dolny pasek zakładek: **Skanuj**, **Kolekcja**, **Lista życzeń**, **Ustawienia**. Każdy ekran obsługuje stany: ładowanie, pusto, błąd, brak sieci.

| Ścieżka | Ekran | Zawartość | Stany |
|---|---|---|---|
| `/` | — | przekierowanie: `/welcome` przy pierwszym uruchomieniu, potem `/collection` | — |
| `/welcome` | Wprowadzenie | 3 kroki (kod, okładka, kolekcja), „Zaczynamy", import CSV, link do instrukcji instalacji | — |
| `/scan` | Skanuj (kod) | przełącznik Kod / Okładka / Szukaj; podgląd z aparatu z ramką, latarka (gdzie dostępna), ręczne wpisanie kodu | aparat: uruchamianie, brak zgody, brak aparatu, brak HTTPS, błąd czytnika |
| `/scan/results?barcode=` | Wyniki dla kodu | lokalne dopasowania („Masz już w kolekcji"), kandydaci z Discogs; 1 wynik → od razu szczegóły | ładowanie, pusto (→ zdjęcie okładki / szukaj ręcznie), błąd, offline (tylko dopasowania lokalne) |
| `/scan/cover` | Zdjęcie okładki | wybór formatu LP/CD/kaseta, „Zrób zdjęcie" / „Wybierz z galerii", podgląd, wynik rozpoznania (wykonawca, tytuł, pewność, odczytany tekst), do 5 kandydatów, „Szukaj ręcznie" | przygotowanie zdjęcia, rozpoznawanie, brak dopasowań, błąd, offline |
| `/search` | Szukaj wydania | pola: wykonawca, tytuł, nr katalogowy, dowolna fraza, format; wyniki ze stronicowaniem | podpowiedź (puste pola), ładowanie, brak wyników, błąd, offline |
| `/release/:id` | Szczegóły wydania | okładka, wykonawca, tytuł, wytwórnia, nr kat., rok, kraj, format, gatunki, kody, tracklista, ceny (najniższa oferta, liczba ofert), link do Discogs; „Dodaj do kolekcji", „Lista życzeń", posiadane egzemplarze | ładowanie, dane zapisane lokalnie + odświeżanie, błąd, offline |
| (arkusz) | Dodaj / edytuj egzemplarz | stan płyty i okładki (Goldmine), cena zakupu + waluta, notatka; rozwijane: półka, pozycja, kolor, data zakupu | walidacja pól |
| `/collection` | Kolekcja | podsumowanie (liczba, wydano, szac. wartość rynkowa), wyszukiwarka, filtry (format, stan, gatunek, półka), sortowanie, siatka/lista | ładowanie, pusto (→ skanuj / importuj), brak wyników po filtrach, błąd bazy |
| `/collection/:itemId` | Egzemplarz | dane wydania (skrót), formularz edycji, usuwanie z potwierdzeniem | ładowanie, nie znaleziono |
| `/wishlist` | Lista życzeń | wydania z najniższą ceną, „Kupione → do kolekcji", „Usuń" | ładowanie, pusto (→ szukaj) |
| `/settings` | Ustawienia | język, motyw, waluty, kopia JSON (eksport/przywracanie), eksport CSV, import CSV, uzupełnianie danych z Discogs, trwałe przechowywanie, **połączenie z Discogs** (token, opcjonalny klucz Anthropic, test połączenia), instalacja, prywatność, atrybucja Discogs, wersja | błędy importu, nieprawidłowy token, test połączenia |
| `/settings/privacy` | Polityka prywatności | treść PL/EN | — |
| `/install` | Dodaj do ekranu początkowego | instrukcja dla iOS (Udostępnij → Do ekranu początkowego), przycisk instalacji na Androidzie/Chrome, info gdy zainstalowana | — |

Baner „Zainstaluj na ekranie początkowym" pojawia się w Safari na iOS, gdy aplikacja nie jest zainstalowana (można ukryć).

## 3. Przepływy

### 3.1 Skan kodu kreskowego
1. Zakładka Skanuj → „Włącz aparat" (później startuje sama, jeśli zgoda była udzielona).
2. `getUserMedia({ video: { facingMode: 'environment' } })` → klatki co ~150 ms do detektora: natywny `BarcodeDetector`, jeśli obsługuje EAN/UPC, inaczej `barcode-detector` (zxing-wasm, plik WASM serwowany lokalnie i w cache service workera).
3. Akceptujemy kod z poprawną sumą kontrolną odczytany 2 razy z rzędu → aparat stop, wibracja (gdzie jest).
4. `/scan/results?barcode=…`: najpierw dopasowanie lokalne (indeks `barcodes`), potem wyszukiwanie w Discogs (warianty kodu, §5).
5. 1 wynik → szczegóły wydania; wiele → lista; 0 → zdjęcie okładki lub ręczne wyszukiwanie.
6. Brak zgody / brak aparatu / brak HTTPS → komunikat + ręczne wpisanie kodu (walidacja EAN-13/UPC-A/EAN-8).

### 3.2 Zdjęcie okładki
1. `/scan/cover` → wybór formatu (LP domyślnie).
2. `<input type="file" accept="image/*" capture="environment">` lub galeria.
3. Kompresja w przeglądarce: dłuższy bok ≤ 1024 px, JPEG ~0,8 (canvas), z zachowaniem orientacji.
4. Zdjęcie (base64) → Claude API z kluczem użytkownika → `{artist, title, confidence, visibleText}` → dopasowanie w Discogs → do 5 kandydatów. Bez klucza Anthropic ekran wyjaśnia, że trzeba go dodać, i proponuje skaner lub wyszukiwanie.
5. Wybór kandydata → szczegóły wydania. Brak dopasowań lub zła propozycja → „Szukaj ręcznie" z wypełnionymi polami.

### 3.3 Dodanie do kolekcji
1. Szczegóły wydania → „Dodaj do kolekcji" → arkusz.
2. Pola: stan płyty, stan okładki (Goldmine: M, NM, VG+, VG, G+, G, F, P; okładka także „generic", „brak"), cena zakupu (waluta domyślna z ustawień), notatka; opcjonalnie półka, pozycja, kolor, data.
3. Zapis: `releases` (upsert pełnych danych) + nowy rekord w `collection` → toast „Dodano" z linkiem.
4. Z listy życzeń („Kupione") → po zapisie wpis znika z listy życzeń.
5. Kolejny egzemplarz tego samego wydania = osobny rekord.

### 3.4 Kopia zapasowa i import
- Eksport JSON: wszystkie tabele + wybrane ustawienia, `schemaVersion: 1`. Przywracanie: scal lub zastąp.
- Eksport CSV: jedna linia na egzemplarz (UTF-8 z BOM).
- Import CSV: format eksportu Krążka oraz plik „Collection Export" z innej aplikacji (kolumny `DiscogsReleaseId`, `AlbumTitle`, `Shelf`… — mapowanie w §4.4). Ponowny import nie dubluje pozycji. Po imporcie: „Uzupełnij dane z Discogs" (okładki, tracklisty, ceny; ≤ 1 zapytanie/s).

### 3.5 Paywall (etap 10 — opcjonalny, poza obecnym zakresem)
Nieaktualne przy aplikacji bez serwera (płatności i limity wymagałyby backendu). Nierealizowane.

## 4. Model danych (Dexie / IndexedDB, baza `krazek`, wersja 1)

### 4.1 `releases` — klucz `discogsId`; indeksy: `artist`, `title`, `year`, `format`, `*barcodes`
| Pole | Typ | Opis |
|---|---|---|
| discogsId | number | ID wydania Discogs |
| artist / artistCredit | string | wykonawca do wyświetlania / pełny zapis z Discogs |
| title | string | tytuł |
| year?, country? | number, string | |
| labels | {name, catalogNumber?}[] | wytwórnie i numery katalogowe |
| format | 'vinyl' \| 'cd' \| 'cassette' \| 'other' | |
| formatDetails? | string | np. `Vinyl 12", LP, Album` |
| genres, styles | string[] | |
| barcodes | string[] | same cyfry (indeks multiEntry) |
| tracklist | {position, title, duration?, type}[] | |
| coverUrl?, thumbUrl? | string | obrazy Discogs (cache service workera) |
| discogsUrl | string | |
| market? | {lowestPrice?: Money, numForSale?, currency, fetchedAt} | dane rynkowe |
| fetchedAt? | ISO string | brak = rekord częściowy (wynik wyszukiwania / import) |

### 4.2 `collection` — klucz `id` (UUID); indeksy: `discogsId`, `addedAt`, `importId`
| Pole | Typ | Opis |
|---|---|---|
| id | string | |
| discogsId | number | → `releases` |
| mediaCondition?, sleeveCondition? | Grade / SleeveGrade | Goldmine |
| purchasePrice? | Money {amount, currency} | |
| purchaseDate? | `yyyy-mm-dd` | |
| notes | string | |
| shelf?, shelfPosition?, color? | string, number, string | |
| source | 'barcode' \| 'cover' \| 'search' \| 'import' \| 'wishlist' | |
| importId? | string | ID wiersza z importu CSV |
| addedAt, updatedAt | ISO string | |

### 4.3 `wishlist` — klucz `id`; indeksy: `&discogsId` (unikalny), `addedAt`
`{ id, discogsId, notes, maxPrice?, addedAt }`

### 4.4 `settings` — klucz `key`
`language`, `theme`, `marketCurrency` (waluty Discogs), `purchaseCurrency`, `discogsToken`, `anthropicKey` (oba tylko w tej przeglądarce, **nigdy w kopii zapasowej**), `onboardingDone`, `installHintDismissed`, `collectionView`, `cameraGranted`.

### 4.5 Mapowanie importu „Collection Export"
`Artist`→artist, `ArtistSort`→artistCredit, `AlbumTitle`→title, `Country`, `Released`→year, `CatNo` (`none`→brak), `Format` (`Vinyl 12"`→vinyl + szczegóły), `Currency`+`Price`→purchasePrice, `Shelf`, `PositionInShelf`, `Notes`, `DiscogsReleaseId`, `Genres` (z listą gatunków Discogs, bo `Folk, World, & Country` zawiera przecinki), `Identifiers` (linie `Barcode:`)→barcodes, `AddedAt`, `UniqueId`→importId, `Tags`→pomijane, `Label`, `Color`; `Tracklist` → tracklista, jeśli Discogs jeszcze nie uzupełnił.

## 5. Dostęp do Discogs i Claude z przeglądarki (`src/discogs/`)

- **Discogs**: `GET https://api.discogs.com/...` z tokenem w parametrze `token` (bez nagłówka `Authorization` i bez własnych nagłówków — zapytanie CORS „proste”, bez preflightu). Przeglądarka wysyła własny User-Agent.
  - wyszukiwanie: `/database/search?type=release&q|artist|release_title|catno|barcode|format&page&per_page=20`; dla kodu kolejno: cyfry → wariant UPC/EAN z/bez zera → zapis ze spacjami → `q=<cyfry>` z filtrem dokładnego dopasowania kodu;
  - szczegóły: `/releases/{id}?curr_abbr=EUR|USD|…` (najniższa oferta i liczba ofert);
  - test połączenia: `/oauth/identity` → nazwa konta.
- **Claude** (opcjonalnie): `POST https://api.anthropic.com/v1/messages` z kluczem użytkownika i nagłówkiem `anthropic-dangerous-direct-browser-access: true`; wymuszone narzędzie `report_release` → `{artist, title, confidence, visibleText}`; dopasowanie: (1) `artist` + `title` + format, (2) fraza, (3) odczytany tekst; maks. 5 kandydatów.
- **Token**: pole w Ustawieniach przyjmuje sam token, `Discogs token=…` albo cały przykład `curl` ze strony Discogs (`shared/discogsToken.ts`); `YOUR_TOKEN` = brak tokenu.
- **Błędy** → `ApiError`: 401 `unauthorized` (zły token/klucz), 403 `forbidden`, 404 `not_found`, 429 `rate_limited` (`Retry-After`, domyślnie 60 s), inne `upstream_error`; brak sieci `offline`/`network`, przekroczony czas `timeout`.
- **Pamięć podręczna**: wyniki wyszukiwania i szczegóły wydań w pamięci strony (6 h); dane posiadanych wydań w IndexedDB (działają offline).
- **Limit Discogs** 60 zapytań/min na token: uzupełnianie danych po imporcie ≤ 1 zapytanie/s, po 429 czeka i wznawia.

## 6. MVP i wersja 2

**MVP (etapy 1–9):** wszystko z §2–§5: skan kodu, zdjęcie okładki, ręczne wyszukiwanie, szczegóły z cenami, kolekcja z filtrami i wartością, lista życzeń, kopia JSON, eksport/import CSV, onboarding, PL/EN, tryb ciemny, dostępność, offline, publikacja na GitHub Pages.

**Wersja 2:**
1. Płatności (etap 10): konto e-mail, Stripe, limit darmowych skanów w backendzie.
2. Synchronizacja z kontem Discogs (kolekcja / wantlista) przez OAuth.
3. Synchronizacja między urządzeniami (konto + backend z bazą).
4. Historia cen i powiadomienia o ofertach z listy życzeń.
5. Statystyki kolekcji (wartość wg gatunku/półki, przyrost w czasie).
6. Wsadowe skanowanie (kilka kodów pod rząd bez wychodzenia ze skanera).
