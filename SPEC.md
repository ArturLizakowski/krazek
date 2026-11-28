# SPEC.md — Krążek: skaner i katalog płyt (PWA)

> Wersja 1.0 · 2026-11-28 · Źródło prawdy dla zakresu. Zastępuje wcześniejszą specyfikację aplikacji natywnej (Swift), bo instrukcje projektu zmieniły stos na PWA.
> Wartości w przykładach JSON są poglądowe.

## 1. Cel i założenia

- PWA dla iPhone'a (Safari, aplikacja na ekranie początkowym), działa też na Androidzie i komputerze.
- Kolekcja przechowywana lokalnie (IndexedDB przez Dexie), dostępna offline. Bez kont użytkowników.
- Wyszukiwanie wydań przez własny backend (Cloudflare Worker) → Discogs; rozpoznawanie okładek → Claude (vision).
- Bez skonfigurowanego adresu API aplikacja działa w **trybie demo** na realistycznych danych przykładowych.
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
| `/settings` | Ustawienia | język, motyw, waluty, kopia JSON (eksport/przywracanie), eksport CSV, import CSV, uzupełnianie danych z Discogs, trwałe przechowywanie, adres API + test, instalacja, prywatność, atrybucja Discogs, wersja | błędy importu, test połączenia |
| `/settings/privacy` | Polityka prywatności | treść PL/EN | — |
| `/install` | Dodaj do ekranu początkowego | instrukcja dla iOS (Udostępnij → Do ekranu początkowego), przycisk instalacji na Androidzie/Chrome, info gdy zainstalowana | — |

Baner „Zainstaluj na ekranie początkowym" pojawia się w Safari na iOS, gdy aplikacja nie jest zainstalowana (można ukryć).

## 3. Przepływy

### 3.1 Skan kodu kreskowego
1. Zakładka Skanuj → „Włącz aparat" (później startuje sama, jeśli zgoda była udzielona).
2. `getUserMedia({ video: { facingMode: 'environment' } })` → klatki co ~150 ms do detektora: natywny `BarcodeDetector`, jeśli obsługuje EAN/UPC, inaczej `barcode-detector` (zxing-wasm, plik WASM serwowany lokalnie i w cache service workera).
3. Akceptujemy kod z poprawną sumą kontrolną odczytany 2 razy z rzędu → aparat stop, wibracja (gdzie jest).
4. `/scan/results?barcode=…`: najpierw dopasowanie lokalne (indeks `barcodes`), potem `GET /search?barcode=…`.
5. 1 wynik → szczegóły wydania; wiele → lista; 0 → zdjęcie okładki lub ręczne wyszukiwanie.
6. Brak zgody / brak aparatu / brak HTTPS → komunikat + ręczne wpisanie kodu (walidacja EAN-13/UPC-A/EAN-8).

### 3.2 Zdjęcie okładki
1. `/scan/cover` → wybór formatu (LP domyślnie).
2. `<input type="file" accept="image/*" capture="environment">` lub galeria.
3. Kompresja w przeglądarce: dłuższy bok ≤ 1024 px, JPEG ~0,8 (canvas), z zachowaniem orientacji.
4. `POST /identify` (multipart: `image`, `format`) → Claude zwraca `{artist, title, confidence, visibleText}` → backend dopasowuje w Discogs → do 5 kandydatów.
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
Konto przez link e-mail, Stripe Checkout + webhook, N darmowych skanów liczonych w backendzie, potem ekran płatności. Nierealizowane, dopóki nie padnie prośba.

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
`language`, `theme`, `marketCurrency` (waluty Discogs), `purchaseCurrency`, `apiUrl`, `onboardingDone`, `installHintDismissed`, `deviceId` (UUID do limitów zapytań), `collectionView`, `cameraGranted`.

### 4.5 Mapowanie importu „Collection Export"
`Artist`→artist, `ArtistSort`→artistCredit, `AlbumTitle`→title, `Country`, `Released`→year, `CatNo` (`none`→brak), `Format` (`Vinyl 12"`→vinyl + szczegóły), `Currency`+`Price`→purchasePrice, `Shelf`, `PositionInShelf`, `Notes`, `DiscogsReleaseId`, `Genres` (z listą gatunków Discogs, bo `Folk, World, & Country` zawiera przecinki), `Identifiers` (linie `Barcode:`)→barcodes, `AddedAt`, `UniqueId`→importId, `Tags`→pomijane, `Label`, `Color`; `Tracklist` → tracklista, jeśli Discogs jeszcze nie uzupełnił.

## 5. Backend (Cloudflare Worker, `/api`)

- Ścieżki działają z prefiksem `/api` lub bez (np. `/api/search` = `/search`).
- Nagłówki od klienta: `X-Device-Id: <uuid>` (limit zapytań na urządzenie; bez niego — na adres IP).
- CORS: tylko originy z `ALLOWED_ORIGINS`; żądania z innym `Origin` → 403.
- Limity (binding Rate Limiting): ogólny 60/min/urządzenie, `/identify` 6/min/urządzenie → 429 + `Retry-After`.
- Do Discogs: `Authorization: Discogs token=…`, wymagany `User-Agent`, timeout 10 s; cache: wyszukiwanie 6 h, wydanie 6 h (KV, jeśli podpięte; inaczej Cache API + pamięć izolatu).
- Sekrety: `DISCOGS_TOKEN`, `ANTHROPIC_API_KEY`. Zmienne: `ALLOWED_ORIGINS`, `CLAUDE_MODEL`, `DISCOGS_USER_AGENT`.
- Błędy: `{ "error": { "code": "rate_limited", "message": "…", "retryAfter": 60 } }`; kody: `bad_request` 400, `forbidden` 403, `not_found` 404, `payload_too_large` 413, `unsupported_media_type` 415, `not_recognized` 422, `rate_limited` 429, `not_configured` 503, `upstream_error` 502, `upstream_timeout` 504, `internal` 500.

### `GET /health`
`{ "status": "ok", "version": "0.1.0", "services": { "discogs": true, "vision": false } }` — `services` mówi tylko, czy klucz `DISCOGS_TOKEN` / `ANTHROPIC_API_KEY` jest ustawiony (nigdy jego wartość); Ustawienia → „Sprawdź połączenie” ostrzega o brakującym kluczu.

### `GET /search`
Parametry: `q`, `artist`, `title`, `catno`, `barcode`, `format` (`vinyl|cd|cassette`), `page` (≥1). Wymagany co najmniej jeden z: q, artist, title, catno, barcode. Dla `barcode` backend próbuje też wariantu z/bez wiodącego zera.
```json
{
  "results": [
    { "discogsId": 24909491, "artist": "Kali", "title": "V8T", "year": 2022, "country": "Poland",
      "label": "Ganja Mafia Label", "catalogNumber": "GML014LP", "format": "vinyl",
      "formatDetails": "Vinyl, LP, Album", "thumbUrl": "https://i.discogs.com/…", "coverUrl": "https://i.discogs.com/…",
      "barcodes": ["5902898173314"] }
  ],
  "page": 1, "pages": 1, "total": 1
}
```

### `GET /release/:id?currency=EUR`
`currency` — jedna z walut Discogs (`EUR`, `USD`, `GBP`, …).
```json
{
  "discogsId": 24909491, "artist": "Kali", "artistCredit": "Kali (15)", "title": "V8T",
  "year": 2022, "released": "2022-05-13", "country": "Poland",
  "labels": [{ "name": "Ganja Mafia Label", "catalogNumber": "GML014LP" }],
  "format": "vinyl", "formatDetails": "2×Vinyl, LP, Album",
  "genres": ["Hip Hop"], "styles": [],
  "tracklist": [{ "position": "A1", "title": "…", "duration": "3:12", "type": "track" }],
  "barcodes": ["5902898173314"],
  "coverUrl": "https://i.discogs.com/…", "thumbUrl": "https://i.discogs.com/…",
  "discogsUrl": "https://www.discogs.com/release/24909491",
  "market": { "lowestPrice": { "amount": 31.5, "currency": "EUR" }, "numForSale": 7, "currency": "EUR" },
  "fetchedAt": "2026-11-28T20:00:00.000Z"
}
```

### `POST /identify`
`multipart/form-data`: `image` (JPEG/PNG/WebP, ≤ 4 MB), `format` (`vinyl|cd|cassette`).
```json
{
  "identification": { "artist": "Kali", "title": "V8T", "confidence": 0.86, "visibleText": "KALI | V8T" },
  "candidates": [ { "discogsId": 24909491, "artist": "Kali", "title": "V8T", "...": "jak w /search" } ]
}
```
Dopasowanie: (1) `artist` + `release_title` + format, (2) fraza `artist title`, (3) fraza z `visibleText`; maks. 5 kandydatów, bez duplikatów.

## 6. MVP i wersja 2

**MVP (etapy 1–9):** wszystko z §2–§5: skan kodu, zdjęcie okładki, ręczne wyszukiwanie, szczegóły z cenami, kolekcja z filtrami i wartością, lista życzeń, kopia JSON, eksport/import CSV, onboarding, PL/EN, tryb ciemny, dostępność, offline, wdrożenie na Cloudflare.

**Wersja 2:**
1. Płatności (etap 10): konto e-mail, Stripe, limit darmowych skanów w backendzie.
2. Synchronizacja z kontem Discogs (kolekcja / wantlista) przez OAuth.
3. Synchronizacja między urządzeniami (konto + backend z bazą).
4. Historia cen i powiadomienia o ofertach z listy życzeń.
5. Statystyki kolekcji (wartość wg gatunku/półki, przyrost w czasie).
6. Wsadowe skanowanie (kilka kodów pod rząd bez wychodzenia ze skanera).
