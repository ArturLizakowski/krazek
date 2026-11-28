# DEPLOY.md — uruchomienie lokalne i wdrożenie

## 1. Wymagania

- Node.js 22 LTS (lub 20.19+) z npm, Git.
- Do wdrożenia: darmowe konto Cloudflare.
- Do prawdziwych danych: token Discogs i klucz Anthropic API (bez nich działa tryb demo).

## 2. Uruchomienie lokalne (tryb demo)

```bash
npm install
npm run dev
```

Otwórz <http://localhost:5173>. Bez backendu aplikacja używa danych przykładowych (15 prawdziwych wydań z Discogs, wygenerowane okładki, przykładowe ceny). Do sprawdzenia skanera wpisz ręcznie kod `5902898173314` (Kali – V8T) albo pokaż go kamerze laptopa.

Wersja produkcyjna z service workerem (offline, instalacja):

```bash
npm run build
npm run preview      # http://localhost:4173
```

## 3. Lokalnie z prawdziwym backendem

1. Skopiuj `api/.dev.vars.example` do `api/.dev.vars` i wpisz:
   - `DISCOGS_TOKEN` — Discogs → Settings → Developers → **Generate new token** (wymagany),
   - `ANTHROPIC_API_KEY` — <https://console.anthropic.com/> → API Keys (opcjonalny; bez niego nie działa tylko rozpoznawanie okładek).
2. Uruchom wszystko jednym poleceniem:

   ```bash
   npm run dev:full
   ```

   Startuje Worker na <http://localhost:8787> i aplikację na <http://localhost:5173> (już skierowaną na ten Worker). `Ctrl+C` zatrzymuje oba.
3. W aplikacji: Ustawienia → Połączenie z serwerem → **Sprawdź połączenie**. Powinno być „Serwer działa”, bez ostrzeżeń o brakujących kluczach.

Ręcznie, w dwóch terminalach: `npm run api:dev` oraz `npm run dev` z `VITE_API_URL=http://localhost:8787` w pliku `.env.local` (szablon: `.env.example`).

`ALLOWED_ORIGINS` w `api/wrangler.toml` już zawiera `http://localhost:5173` i `http://localhost:4173`.

### 3a. Windows krok po kroku

1. Zainstaluj Node.js 22 LTS z <https://nodejs.org> (z domyślnymi opcjami).
2. Rozpakuj `krazek.zip` (np. do `C:\Users\<Ty>\Claude - projects\vinyl\krazek`).
3. W Eksploratorze otwórz ten folder → pasek adresu → wpisz `powershell` → Enter.
4. W PowerShellu:

   ```powershell
   npm install
   npm run dev                       # tryb demo: http://localhost:5173
   ```

5. Z prawdziwymi danymi:

   ```powershell
   Copy-Item api\.dev.vars.example api\.dev.vars
   notepad api\.dev.vars            # wklej DISCOGS_TOKEN (i ANTHROPIC_API_KEY), zapisz
   npm run dev:full
   ```

6. Testy (opcjonalnie): `npx playwright install chromium webkit`, potem `npm run check`. Na Windows zadziała też projekt `webkit` (silnik Safari), którego nie dało się uruchomić w środowisku budowania.

Jeśli `npm install` zgłosi brak pliku binarnego dla Windows (np. `rolldown`, `oxlint`, `lightningcss`), usuń `node_modules` i `package-lock.json`, a potem ponów `npm install`.

### 3b. Twoja kolekcja lokalnie

Ustawienia → **Importuj kolekcję z pliku CSV** → wybierz `Collection Export Mon Sep 07 2026.csv`. Wczyta się 272 egzemplarze (243 wydania). Z działającym `npm run dev:full` aplikacja pobierze potem okładki i tracklisty z Discogs (ok. 4–5 minut). W trybie demo import też działa, ale dane uzupełnią się tylko dla 15 wydań przykładowych.

Dane z `localhost` są zapisane w tej przeglądarce na tym komputerze — po wdrożeniu zaimportujesz plik ponownie na iPhonie (albo przeniesiesz kopię zapasową JSON).

## 4. Test na iPhonie przed wdrożeniem

Safari udostępnia aparat tylko stronom HTTPS, więc adres `http://192.168.…` z sieci domowej nie wystarczy. Najprościej użyć tymczasowego tunelu Cloudflare (bez konta):

```bash
npm run build
npm run preview
# w drugim terminalu:
npx cloudflared tunnel --url http://localhost:4173
```

Otwórz w Safari na iPhonie wyświetlony adres `https://….trycloudflare.com`. Tryb demo działa od razu. Prawdziwy backend najwygodniej sprawdzić już po wdrożeniu (punkt 5).

## 5. Wdrożenie na Cloudflare (etap 9 — po Twojej decyzji)

1. Zaloguj się: `npx wrangler login` (otworzy przeglądarkę).
2. Backend (Worker):

   ```bash
   cd api
   npx wrangler secret put DISCOGS_TOKEN
   npx wrangler secret put ANTHROPIC_API_KEY
   # opcjonalnie — cache odpowiedzi także na *.workers.dev:
   npx wrangler kv namespace create CACHE_KV   # wklej zwrócone id do wrangler.toml (sekcja kv_namespaces)
   npx wrangler deploy
   ```

   Zapisz adres, np. `https://krazek-api.<twoja-subdomena>.workers.dev`, i sprawdź `/health`.
3. Frontend (Pages):

   ```bash
   cd ..
   npx wrangler pages project create krazek --production-branch main
   # macOS / Linux:
   VITE_API_URL=https://krazek-api.<twoja-subdomena>.workers.dev npm run pages:deploy
   # Windows PowerShell:
   $env:VITE_API_URL="https://krazek-api.<twoja-subdomena>.workers.dev"; npm run pages:deploy
   ```

   Aplikacja będzie pod `https://krazek.pages.dev` (lub podobnym adresem, jeśli nazwa jest zajęta).
4. CORS: w `api/wrangler.toml` dopisz do `ALLOWED_ORIGINS` adres Pages i wzorzec podglądów, np.
   `https://krazek.pages.dev,https://*.krazek.pages.dev`, potem `npx wrangler deploy` w katalogu `api`.
5. Weryfikacja:
   - komputer, Chrome → DevTools → Application: **Manifest** bez błędów, **Service workers** = activated;
   - iPhone, Safari: otwórz adres → Udostępnij → **Do ekranu początkowego** → otwórz z ikony (bez pasków Safari);
   - zeskanuj płytę, zrób zdjęcie okładki, dodaj do kolekcji;
   - włącz tryb samolotowy → kolekcja nadal się otwiera.
6. Twoja kolekcja: zapisz plik `Collection Export … .csv` w aplikacji Pliki (np. iCloud Drive) → w Krążku: Ustawienia → **Importuj kolekcję z pliku CSV** → **Uzupełnij teraz** (okładki i tracklisty dla 243 wydań pobierają się ok. 4–5 minut). Potem zrób **kopię zapasową (JSON)**.

## 6. Koszty

- Cloudflare Workers i Pages: plan darmowy wystarcza dla jednej osoby (dzienne limity zapytań są wielokrotnie wyższe niż potrzeby).
- Discogs API: bezpłatne (limit 60 zapytań/min).
- Anthropic API: płatne za użycie (tylko rozpoznawanie okładek); przy kilku zdjęciach dziennie koszt jest znikomy — aktualny cennik na stronie Anthropic. Model ustawiasz zmienną `CLAUDE_MODEL`.

## 7. Rozwiązywanie problemów

| Komunikat / objaw | Przyczyna i rozwiązanie |
|---|---|
| „Serwer nie przyjmuje połączeń z tej domeny” | Adres frontendu nie jest w `ALLOWED_ORIGINS` (punkt 5.4). |
| „Serwer nie jest skonfigurowany (brak klucza API)” | Brak sekretu `DISCOGS_TOKEN` lub `ANTHROPIC_API_KEY` (punkt 5.2; lokalnie: `api/.dev.vars`). „Sprawdź połączenie” w Ustawieniach pokazuje, którego brakuje. |
| `npm run dev:full`: „Missing api/.dev.vars with DISCOGS_TOKEN” | Utwórz `api/.dev.vars` z tokenem (punkt 3) albo użyj trybu demo: `npm run dev`. |
| Port 5173 lub 8787 zajęty | Zamknij poprzednio uruchomiony serwer (`Ctrl+C` w jego oknie) i uruchom ponownie. |
| „Aparat wymaga HTTPS” | Otwórz aplikację przez `https://` (wdrożenie lub tunel z punktu 4). |
| „Brak dostępu do aparatu” na iPhonie | Ustawienia → Aplikacje → Safari → Aparat → Zezwalaj; aplikację z ekranu początkowego zamknij i otwórz ponownie. |
| Nie widać nowej wersji | Pojawi się komunikat „Dostępna jest nowa wersja” → **Odśwież**; ewentualnie zamknij i otwórz aplikację. |
| „Za dużo zapytań” | Limit ochronny (60/min, 6 zdjęć/min na urządzenie); poczekaj minutę. |
