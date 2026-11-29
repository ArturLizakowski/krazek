# DEPLOY.md — uruchomienie, publikacja i iPhone

Krążek to sama aplikacja w przeglądarce (PWA) — **bez własnego serwera**. Kolekcja, ustawienia i Twój token Discogs są zapisane w przeglądarce (IndexedDB), a aplikacja łączy się z Discogs bezpośrednio.

## 1. Wymagania

- Node.js 22 LTS (lub 20.19+) z npm, Git.
- Konto Discogs i token: <https://www.discogs.com/settings/developers> → **Generate new token**.
- Opcjonalnie klucz Anthropic (rozpoznawanie okładek): <https://console.anthropic.com/> → API Keys.

## 2. Uruchomienie lokalne

```powershell
npm install
npm run dev          # http://localhost:5173
```

1. Otwórz <http://localhost:5173> → **Ustawienia → Połączenie z Discogs**.
2. W polu **Token Discogs** wklej token (sam ciąg liter i cyfr z „Your token”; jeśli wkleisz cały przykład `curl`, aplikacja wyciągnie z niego token) → **Zapisz**.
3. **Sprawdź połączenie** → „Połączono z Discogs jako …”.
4. Twoja kolekcja: **Ustawienia → Importuj kolekcję z pliku CSV** → plik `Collection Export … .csv` (272 egzemplarze) → **Uzupełnij teraz** (okładki i tracklisty dla 243 wydań, ok. 4–5 minut).

Bez tokenu aplikacja działa w **trybie demo** (kilkanaście przykładowych płyt).

Wersja produkcyjna z service workerem (offline, instalacja): `npm run build`, potem `npm run preview` (<http://localhost:4173>).

### Windows krok po kroku

1. Zainstaluj Node.js 22 LTS z <https://nodejs.org> i Git z <https://git-scm.com/download/win>.
2. W Eksploratorze otwórz folder `krazek` → pasek adresu → wpisz `powershell` → Enter.
3. `npm install`, potem `npm run dev`.

Jeśli Git zgłosi „dubious ownership” (PowerShell działa z innego konta niż właściciel folderu, np. administracyjnego), jednorazowo:
`git config --global --add safe.directory "C:/Users/alizakowski/Claude - projects/vinyl/krazek"`.

## 3. GitHub Pages — <https://arturlizakowski.github.io/krazek/>

Jednorazowo: GitHub → repozytorium `krazek` → **Settings → Pages** → *Build and deployment* → **Source: GitHub Actions**.

Potem każdy `git push` do `main`: workflow **CI** sprawdza typy, lint, testy jednostkowe i build, a po zielonym wyniku zadanie `pages` publikuje aplikację (build z `VITE_BASE=/krazek/`, `404.html` dla bezpośrednich linków).

Wysyłanie zmian (PowerShell w folderze `krazek`):

```powershell
git add -A
git commit -m "Opis zmiany"
git push
```

Przy pierwszym commicie ustaw podpis (adres `…@users.noreply.github.com` skopiuj z GitHub → Settings → Emails — nie ujawnia prawdziwego e-maila):

```powershell
git config --global user.name "Artur Lizakowski"
git config --global user.email "NUMER+ArturLizakowski@users.noreply.github.com"
```

## 4. Na iPhonie

1. Otwórz <https://arturlizakowski.github.io/krazek/> w Safari.
2. **Udostępnij** (kwadrat ze strzałką) → **Do ekranu początkowego** → **Dodaj**. Uruchom Krążka z ikony (pełny ekran, bez pasków Safari).
3. **Ustawienia → Połączenie z Discogs** → wklej token → **Zapisz** → **Sprawdź połączenie**.
4. Kolekcja: zapisz plik CSV w aplikacji Pliki (np. iCloud Drive) → **Ustawienia → Importuj kolekcję z pliku CSV** → **Uzupełnij teraz**. Potem zrób **kopię zapasową (JSON)**.
5. Przy pierwszym skanie zezwól na dostęp do aparatu.
6. Sprawdź offline: tryb samolotowy → kolekcja nadal się otwiera.

Dane są przypisane do przeglądarki i adresu: kolekcja z `localhost` na komputerze i z iPhone'a to osobne bazy — przenosisz je kopią JSON albo importem CSV. Token wpisujesz na każdym urządzeniu osobno (nie ma go w kopii zapasowej).

## 5. Bezpieczeństwo tokenu

- Token i klucz Anthropic są zapisane tylko w tej przeglądarce (IndexedDB), nie trafiają do repozytorium ani do kopii zapasowej JSON.
- Każdy, kto ma dostęp do tej przeglądarki (albo skrypt uruchomiony na tej samej stronie), może je odczytać. Na wspólnym urządzeniu usuń je w Ustawieniach.
- Strony GitHub Pages wszystkich Twoich repozytoriów mają wspólny adres `arturlizakowski.github.io` i wspólną pamięć przeglądarki — nie publikuj tam cudzego kodu.
- Gdy token wycieknie (np. na zrzucie ekranu), na discogs.com kliknij **Generate new token** — stary przestaje działać od razu.

## 6. Koszty

- GitHub Pages i Discogs API: bezpłatne (limit Discogs: 60 zapytań/min na token).
- Anthropic API: płatne za użycie (tylko rozpoznawanie okładek); przy kilku zdjęciach dziennie koszt jest znikomy — aktualny cennik na stronie Anthropic.

## 7. Rozwiązywanie problemów

| Komunikat / objaw | Przyczyna i rozwiązanie |
|---|---|
| „To nie wygląda na token” | Wklej sam ciąg liter i cyfr z „Your token” (albo cały przykład `curl` z prawdziwym tokenem, nie `YOUR_TOKEN`). |
| „Klucz został odrzucony – sprawdź token Discogs…” | Token jest nieaktualny (np. wygenerowałeś nowy) — wklej aktualny w Ustawieniach. |
| „Nie udało się połączyć z Discogs” | Brak internetu albo Discogs nie odpowiada; spróbuj ponownie za chwilę. |
| „Za dużo zapytań” | Limit Discogs (60/min) — np. w trakcie uzupełniania danych po imporcie; aplikacja odczeka i wznowi. |
| Rozpoznawanie okładek niedostępne | Dodaj klucz Anthropic w Ustawieniach (opcjonalny). |
| „Aparat wymaga HTTPS” | Otwórz aplikację przez `https://` (GitHub Pages) albo `http://localhost`. |
| „Brak dostępu do aparatu” na iPhonie | Ustawienia → Aplikacje → Safari → Aparat → Zezwalaj; aplikację z ekranu początkowego zamknij i otwórz ponownie. |
| Nie widać nowej wersji | Pojawi się komunikat „Dostępna jest nowa wersja” → **Odśwież**; ewentualnie zamknij i otwórz aplikację. |
| Strona GitHub Pages nie działa po `git push` | Sprawdź zakładkę **Actions** (czerwony przebieg = błąd testów lub buildu) i czy w **Settings → Pages** wybrano **GitHub Actions**. |
