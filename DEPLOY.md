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

## 5. Wdrożenie na Cloudflare — wersja na iPhone'a

Krążek to aplikacja webowa (PWA): na iPhonie instalujesz ją z Safari na ekran początkowy, bez App Store. Żeby działała poza Twoim komputerem, musi stać pod publicznym adresem HTTPS — robi to jedno polecenie.

### 5.1 Przed pierwszym wdrożeniem

- Darmowe konto Cloudflare: <https://dash.cloudflare.com/sign-up> (możesz je założyć w trakcie logowania).
- Token Discogs w `api/.dev.vars` (punkt 3) — bez niego aplikacja nie znajdzie płyt. Skrypt zapyta o token, jeśli go tam nie ma.
- Opcjonalnie `ANTHROPIC_API_KEY` w `api/.dev.vars` — rozpoznawanie okładek.

### 5.2 Wdrożenie

```powershell
npm run deploy
```

Skrypt (`scripts/deploy.mjs`) po kolei:

1. loguje do Cloudflare (otworzy przeglądarkę — kliknij **Allow**); przy kilku kontach zapyta, którego użyć;
2. wdraża backend (Worker `krazek-api`); przy pierwszym wdrożeniu Cloudflare zapyta o nazwę subdomeny `workers.dev` — potwierdź propozycję;
3. zapisuje klucze z `api/.dev.vars` jako sekrety Workera (nie trafiają do aplikacji ani do repozytorium);
4. buduje aplikację z adresem Workera i wdraża ją na Cloudflare Pages (projekt `krazek`);
5. dopisuje adres aplikacji do `ALLOWED_ORIGINS` w `api/wrangler.toml` i ponownie wdraża Workera;
6. sprawdza API, aplikację, manifest i service worker, a na końcu wypisuje adres, np. `https://krazek.pages.dev` (jeśli nazwa jest zajęta, Cloudflare doda końcówkę, np. `krazek-7xk.pages.dev`).

Kolejne wdrożenia (np. po zmianach): znowu `npm run deploy` — każdy krok można bezpiecznie powtórzyć.

### 5.3 Na iPhonie

1. Otwórz w Safari adres wypisany przez skrypt (np. wyślij go sobie mailem lub przez AirDrop).
2. **Udostępnij** (kwadrat ze strzałką) → **Do ekranu początkowego** → **Dodaj**.
3. Uruchom Krążka z ikony — otworzy się na pełnym ekranie, bez pasków Safari.
4. Przy pierwszym skanie zezwól na dostęp do aparatu.
5. Twoja kolekcja: zapisz plik `Collection Export … .csv` w aplikacji Pliki (np. iCloud Drive) → w Krążku: Ustawienia → **Importuj kolekcję z pliku CSV** → **Uzupełnij teraz** (okładki i tracklisty dla 243 wydań pobierają się ok. 4–5 minut). Potem zrób **kopię zapasową (JSON)**.
6. Sprawdź offline: włącz tryb samolotowy → kolekcja nadal się otwiera.

Dane na iPhonie są niezależne od tych z `localhost` na komputerze — stąd ponowny import CSV (albo przywrócenie kopii JSON zrobionej na komputerze).

### 5.4 Ręcznie (gdyby skrypt nie zadziałał)

```bash
npx wrangler login
cd api
npx wrangler deploy                      # zapisz adres https://krazek-api.<subdomena>.workers.dev
npx wrangler secret put DISCOGS_TOKEN
npx wrangler secret put ANTHROPIC_API_KEY   # opcjonalnie
cd ..
npx wrangler pages project create krazek --production-branch main
# PowerShell:
$env:VITE_API_URL="https://krazek-api.<subdomena>.workers.dev"; npm run pages:deploy
```

Potem dopisz `https://krazek.pages.dev,https://*.krazek.pages.dev` (Twój adres Pages) do `ALLOWED_ORIGINS` w `api/wrangler.toml` i w katalogu `api` uruchom `npx wrangler deploy`.

Opcjonalny cache odpowiedzi Discogs na `*.workers.dev`: `npx wrangler kv namespace create CACHE_KV`, wklej zwrócone id do sekcji `kv_namespaces` w `api/wrangler.toml` i wdroż ponownie. Dla jednej osoby nie jest potrzebny.

### 5.5 Weryfikacja w przeglądarce na komputerze

Chrome → otwórz adres aplikacji → DevTools → Application: **Manifest** bez błędów, **Service workers** = activated.

## 5b. GitHub Pages — aplikacja pod https://arturlizakowski.github.io/krazek/

GitHub Pages hostuje tylko pliki statyczne (frontend). Backend z tokenem Discogs nadal działa na Cloudflare Workers (darmowo) — tokenu nie wolno umieszczać w aplikacji, bo każdy mógłby go odczytać.

**Jednorazowo:**

1. GitHub → repozytorium `krazek` → **Settings → Pages** → *Build and deployment* → **Source: GitHub Actions**.
2. Wyślij zmiany (`git push`). Po zielonych testach workflow **CI** sam opublikuje aplikację (zadanie `pages`). Od tej chwili działa pod <https://arturlizakowski.github.io/krazek/> — na razie w trybie demo.
3. Backend: w PowerShellu w folderze `krazek` uruchom `npm run deploy:api` (logowanie do Cloudflare w przeglądarce, Worker, sekrety z `api/.dev.vars`, CORS dla `https://arturlizakowski.github.io`). Na końcu skrypt wypisze adres Workera.
4. GitHub → **Settings → Secrets and variables → Actions → Variables → New repository variable**: nazwa `VITE_API_URL`, wartość = adres Workera (np. `https://krazek-api.<subdomena>.workers.dev`).
5. **Actions** → ostatni przebieg **CI** → **Re-run all jobs** (albo kolejny `git push`). Po kilku minutach aplikacja łączy się z Discogs.
6. iPhone: otwórz <https://arturlizakowski.github.io/krazek/> w Safari → **Udostępnij** → **Do ekranu początkowego** (dalej jak w §5.3).

Szczegóły techniczne: build z `VITE_BASE=/krazek/` (ścieżki, manifest, zakres service workera i routing pod `/krazek/`), `404.html` = kopia `index.html`, bo GitHub Pages nie ma przekierowań dla aplikacji jednostronicowych. Każda zmiana w `main` po zielonych testach publikuje się sama.

Uwaga: dane kolekcji są przypisane do adresu — kolekcja z `krazek.pages.dev` (Cloudflare) i z `arturlizakowski.github.io` to dwie osobne bazy. Przenosisz je kopią JSON albo ponownym importem CSV.

## 5a. GitHub

Repozytorium: <https://github.com/ArturLizakowski/krazek> (publiczne, bez licencji — wszystkie prawa zastrzeżone). Po każdym `git push` GitHub Actions uruchamia te same kontrole co `npm run check`, w tym testy e2e w WebKit (zakładka **Actions**).

Wysyłanie zmian z komputera (PowerShell w folderze `krazek`):

```powershell
git add -A
git commit -m "Opis zmiany"
git push
```

Przy pierwszym commicie Git poprosi o podpis — ustaw go raz:

```powershell
git config --global user.name "Artur Lizakowski"
git config --global user.email "NUMER+ArturLizakowski@users.noreply.github.com"
```

(adres `…@users.noreply.github.com` nie ujawnia Twojego prawdziwego e-maila; skopiuj go z GitHub → Settings → Emails, razem z numerem na początku).

Jeśli PowerShell działa z innego konta niż właściciel folderu (np. konto administracyjne), Git zgłosi „dubious ownership” — wtedy jednorazowo:
`git config --global --add safe.directory "C:/Users/alizakowski/Claude - projects/vinyl/krazek"`.

Nie wrzucaj na GitHuba pliku `api/.dev.vars` ani swojego eksportu kolekcji — `.gitignore` pomija `.dev.vars`, a pliku CSV z kolekcją nie ma w repozytorium.

## 6. Koszty

- Cloudflare Workers i Pages: plan darmowy wystarcza dla jednej osoby (dzienne limity zapytań są wielokrotnie wyższe niż potrzeby).
- Discogs API: bezpłatne (limit 60 zapytań/min).
- Anthropic API: płatne za użycie (tylko rozpoznawanie okładek); przy kilku zdjęciach dziennie koszt jest znikomy — aktualny cennik na stronie Anthropic. Model ustawiasz zmienną `CLAUDE_MODEL`.

## 7. Rozwiązywanie problemów

| Komunikat / objaw | Przyczyna i rozwiązanie |
|---|---|
| „Serwer nie przyjmuje połączeń z tej domeny” | Adres frontendu nie jest w `ALLOWED_ORIGINS` (punkt 5.4). |
| „Serwer nie jest skonfigurowany (brak klucza API)” | Brak sekretu `DISCOGS_TOKEN` lub `ANTHROPIC_API_KEY` (punkt 5.2; lokalnie: `api/.dev.vars`). „Sprawdź połączenie” w Ustawieniach pokazuje, którego brakuje. |
| „Brak połączenia” po wpisaniu adresu Discogs (`https://api.discogs.com/…`) w polu **Adres API** | To pole jest na adres Twojego serwera Krążka (Workera), nie Discogs — zostaw je puste lokalnie z `npm run dev:full`. Token Discogs wklej do `api/.dev.vars`: tylko sam ciąg liter i cyfr z discogs.com/settings/developers („Your token”), bez przykładu `curl` i bez `Authorization:`. |
| `npm run dev:full`: „DISCOGS_TOKEN in api/.dev.vars is not a token” | W pliku jest przykład `curl` albo `YOUR_TOKEN` zamiast tokenu — wklej sam token (jak wyżej). |
| `npm run dev:full`: „Missing api/.dev.vars with DISCOGS_TOKEN” | Utwórz `api/.dev.vars` z tokenem (punkt 3) albo użyj trybu demo: `npm run dev`. |
| `npm run deploy`: „Nie jesteś zalogowany” / błąd logowania | Uruchom ponownie i dokończ logowanie w przeglądarce; w razie problemów `npx wrangler logout`, potem `npm run deploy`. |
| `npm run deploy`: „Could not automatically register … workers.dev subdomain” | Wejdź na dash.cloudflare.com → Workers & Pages, wybierz subdomenę `workers.dev`, potem ponów `npm run deploy`. |
| Port 5173 lub 8787 zajęty | Zamknij poprzednio uruchomiony serwer (`Ctrl+C` w jego oknie) i uruchom ponownie. |
| „Aparat wymaga HTTPS” | Otwórz aplikację przez `https://` (wdrożenie lub tunel z punktu 4). |
| „Brak dostępu do aparatu” na iPhonie | Ustawienia → Aplikacje → Safari → Aparat → Zezwalaj; aplikację z ekranu początkowego zamknij i otwórz ponownie. |
| Nie widać nowej wersji | Pojawi się komunikat „Dostępna jest nowa wersja” → **Odśwież**; ewentualnie zamknij i otwórz aplikację. |
| „Za dużo zapytań” | Limit ochronny (60/min, 6 zdjęć/min na urządzenie); poczekaj minutę. |
