# Domowy serwer plików

Prosty, szybki serwer plików do sieci domowej (LAN): uruchamiasz go na jednym
komputerze (Windows/Linux/Raspberry Pi/NAS z Dockerem), a dowolny telefon,
tablet lub laptop w tej samej sieci Wi-Fi może od razu (bez logowania)
przeglądać pliki, pobierać je oraz wysyłać całe foldery ze zdjęciami.

Hasło (`APP_PASSWORD`) chroni wyłącznie **widok Administratora**, który
pozwala usuwać pliki/foldery (pojedynczo i masowo), zmieniać ich nazwy,
zarządzać ustawieniami aplikacji na żywo oraz przeglądać stan dysku i logi.

Backend napisany jest w **Rust** (Axum + Tokio), a interfejs działa w 100%
offline (zero zewnętrznych CDN-ów czy skryptów).

## Szybki start

```bash
# 1. Skopiuj przykładowy plik konfiguracyjny
cp .env.example .env

# 2. Edytuj .env: ustaw APP_PASSWORD (hasło administratora) oraz SHARED_FOLDER

# 3. (Linux/macOS) Utwórz katalogi robocze z prawem zapisu dla kontenera
mkdir -p logs config && chmod 777 logs config

# 4. Zbuduj i uruchom serwer
docker compose up -d --build
```

Po uruchomieniu otwórz w przeglądarce `http://localhost:8080`, kliknij
**Telefon / QR** i zeskanuj kod QR telefonem w tej samej sieci Wi-Fi.

## Najważniejsze funkcje

### Dostęp bez hasła dla zwykłych użytkowników + Panel Administratora na hasło
- **Zwykły dostęp (bez hasła)**: przeglądanie folderów, sortowanie, filtrowanie,
  widok listy oraz siatki z miniaturami zdjęć, podgląd zdjęć i wideo w oknie
  Lightbox (ze wsparciem gestów swipe na telefonie), pobieranie plików i
  folderów (`.zip`), tworzenie folderów oraz przesyłanie plików/folderów.
- **Widok Administratora (na hasło `APP_PASSWORD`)**:
  - usuwanie pojedynczych i wielu zaznaczonych plików/folderów,
  - zmiana nazw plików i folderów,
  - pełny **Panel Administratora** z 3 zakładkami: **Ustawienia**,
    **Stan i Dysk** (wolne miejsce, uptime, aktywne sesje, blokady IP) oraz
    **Logi i Błędy** (filtrowanie, wyszukiwanie, czyszczenie).

### Bezproblemowe wysyłanie folderów ze zdjęciami z telefonu
- **Dwa tryby wysyłania folderów**:
  1. **Zdjęcia do folderu** (zalecane dla iOS i Androida) — podajesz nazwę
     folderu (domyślnie `Zdjecia_RRRR-MM-DD`) i wybierasz dowolną liczbę zdjęć
     i filmów wprost z Galerii telefonu.
  2. **Prześlij folder** — natywny wybór całego folderu wraz z zagnieżdżoną
     strukturą podfolderów (`webkitdirectory`) oraz przeciąganie całych
     folderów (drag & drop) na komputerze.
- **Niezawodność w sieci Wi-Fi**:
  - pełne ścieżki względne przekazywane jawnie w UTF-8 (nie są ucinane ani
    psute przez mobilne przeglądarki w nagłówku `Content-Disposition`),
  - zapis atomowy przez plik tymczasowy (`.homefs-part-*`) — zerwane połączenie
    nigdy nie zostawia uszkodzonych, pół-zapisanych zdjęć,
  - automatyczne ponawianie po chwilowym zaniku Wi-Fi oraz wykrywanie
    zawieszonego transferu (90 s bez postępu),
  - przycisk **Ponów nieudane** po zakończeniu paczki bez ponownego wybierania plików,
  - opcja **Pomiń istniejące** (idealna do wznawiania/dogrywania nowych zdjęć z folderu),
  - automatyczna sanityzacja nazw dla Windows/NTFS (zamiana `: * ? " < > |`)
    oraz pomijanie śmieci systemowych (`.DS_Store`, `Thumbs.db`, `._*`).

### Szczegółowe (verbose) komunikaty błędów
- Każdy błąd zwraca strukturę JSON: `error` (czytelny opis po polsku),
  `code` (np. `DISK_FULL`, `FILE_TOO_LARGE`, `PERMISSION_DENIED`,
  `UPLOAD_STREAM_INTERRUPTED`, `EXTENSION_BLOCKED`), `details` (kod błędu OS,
  HTTP, liczba przesłanych bajtów) oraz `hint` (konkretna wskazówka naprawy).
- Panel wysyłania nigdy nie ukrywa się automatycznie w razie błędów, pokazuje
  listę błędnych plików z dokładnym powodem i pozwala jednym kliknięciem
  skopiować raport błędów lub ponowić nieudane pliki.

### Ustawienia aplikacji (edytowalne na żywo w Panelu Administratora)
Zapisywane w `config/settings.json` (z fallbackiem do `logs/settings.json`):
- nazwa serwera i stały adres LAN do kodu QR,
- domyślny widok (lista / siatka miniatur) i domyślne sortowanie,
- przełącznik szczegółowych komunikatów błędów (verbose),
- maksymalny rozmiar pliku (MB) oraz archiwum ZIP (MB),
- polityka duplikatów (`zmień nazwę` / `pomiń` / `nadpisz`),
- liczba równoległych przesyłań (1–6) i liczba automatycznych ponowień (0–10),
- ignorowanie plików systemowych i sanityzacja nazw pod Windows/NTFS,
- uprawnienia gości: włączanie/wyłączanie przesyłania (tryb tylko do odczytu),
  tworzenia folderów, pobierania ZIP oraz widoczności ukrytych plików,
- lista dozwolonych i zablokowanych rozszerzeń plików,
- czas ważności sesji administratora.

## Zmienne środowiskowe (`.env`)

| Zmienna | Wymagana | Domyślnie | Opis |
|---------|:--------:|-----------|------|
| `APP_PASSWORD` | tak | — | Hasło do widoku Administratora. |
| `SHARED_FOLDER` | tak | — | Udostępniany folder na hoście. |
| `HOST_PORT` | nie | `8080` | Port na hoście. |
| `SERVER_NAME` | nie | `Domowy serwer plików` | Nazwa wyświetlana w nagłówku. |
| `LAN_URL` | nie | *(puste)* | Adres LAN do kodu QR (np. `http://192.168.1.50:8080`). |
| `MAX_UPLOAD_MB` | nie | `20480` | Domyślny limit rozmiaru pliku w MB. |
| `MAX_ZIP_MB` | nie | `4096` | Domyślny limit archiwum ZIP w MB. |
| `SESSION_TTL_HOURS` | nie | `24` | Domyślny czas sesji administratora (h). |
| `CONFIG_DIR` | nie | `/app/config` | Folder na `settings.json`. |
| `LOG_DIR` | nie | `/app/logs` | Folder na `access.log`. |
| `STATIC_DIR` | nie | `/app/static` | Folder plików frontendu. |
