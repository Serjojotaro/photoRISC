<div align="center">

[![English](https://img.shields.io/badge/English-switch-91a099?style=flat-square&labelColor=111816)](README.md)
[![Deutsch](https://img.shields.io/badge/Deutsch-selected-b8ff59?style=flat-square&labelColor=111816)](README.de.md)
[![Русский](https://img.shields.io/badge/%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-switch-91a099?style=flat-square&labelColor=111816)](README.ru.md)

# PhotoRISC

**Lokale Glitch-Werkstatt für reproduzierbare JPEG-Schäden.**

Laden Sie Fotos hoch, erstellen Sie Ketten digitaler Verfremdungen und
exportieren Sie das Ergebnis in voller Auflösung. Ihre Originale bleiben
unverändert.

[![Version](https://img.shields.io/badge/version-0.3.1-b8ff59?style=for-the-badge&labelColor=111816)](https://github.com/Serjojotaro/photoRISC/tree/v.0.3.0)
[![Python](https://img.shields.io/badge/Python-3.12-b8ff59?style=for-the-badge&labelColor=111816&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.116-b8ff59?style=for-the-badge&labelColor=111816&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-b8ff59?style=for-the-badge&labelColor=111816&logo=react&logoColor=white)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker_Compose-ready-b8ff59?style=for-the-badge&labelColor=111816&logo=docker&logoColor=white)](https://www.docker.com/)
[![Tests](https://img.shields.io/badge/tests-76_%2B_4_passing-b8ff59?style=for-the-badge&labelColor=111816&logo=checkmarx&logoColor=white)](#tests)
[![GitHub stars](https://img.shields.io/github/stars/Serjojotaro/photoRISC?style=for-the-badge&labelColor=111816&color=b8ff59&logo=github&logoColor=white)](https://github.com/Serjojotaro/photoRISC/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/Serjojotaro/photoRISC/v.0.3.0?style=for-the-badge&labelColor=111816&color=b8ff59&logo=github&logoColor=white)](https://github.com/Serjojotaro/photoRISC/commits/v.0.3.0)

<sub>Nur JPEG · Nur Localhost · Keine Cloud-Verarbeitung · Zerstörungsfreier Workflow</sub>

[Funktionen](#funktionen) · [Schnellstart](#docker-unter-linux) · [Entwicklung](#lokale-entwicklung) · [Tests](#tests) · [Architektur](#architektur)

</div>

---

> **PhotoRISC** ist ein lokaler Web-Editor für Glitch-Bildbearbeitung. Ihre
> Dateien verlassen den Rechner nicht. Jedes Original wird separat gespeichert
> und niemals überschrieben.

## Funktionen

<table>
<tr>
<td width="33%" valign="top">
<h3>Echte JPEG-Schäden</h3>
Sechs Effekte verändern den tatsächlichen JPEG-Bitstream: DCT-Koeffizienten,
DQT-Tabellen, Cb/Cr-Kanäle, Entropy-Scans sowie Huffman-/Restart-Marker.
</td>
<td width="33%" valign="top">
<h3>Rezept-Workflow</h3>
Parameter, Seeds, Reihenfolge und Aktivierungsstatus werden in versionierten
Rezepten mit Undo/Redo für die aktuelle Sitzung gespeichert.
</td>
<td width="33%" valign="top">
<h3>Export in voller Größe</h3>
Vorschauen verwenden eine verkleinerte Kopie. Exporte behalten die volle
Bildauflösung und unterstützen JPEG oder PNG.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h3>23 Effekte</h3>
Farbverschiebungen, Pixel Sorting, Displacement, VHS/CRT, Interlacing,
Quantisierung, Datamosh-Simulation und Codec-Schäden.
</td>
<td width="33%" valign="top">
<h3>Adaptiver Editor</h3>
Der Arbeitsbereich wechselt bei einem schmaleren Browserfenster von drei
Spalten zu zwei und anschließend zu einer Spalte.
</td>
<td width="33%" valign="top">
<h3>Nachvollziehbare Builds</h3>
App-Version, fünfstelliger Git-SHA und UTC-Build-Zeitpunkt sind immer in der
Fußzeile sichtbar.
</td>
</tr>
</table>

### Enthalten

- JPEG-Bibliothek mit unveränderlichen Originalen und Thumbnail-Vorschauen;
- versionierte Rezepte mit Reihenfolge und Ein-/Aus-Schaltern;
- 23 Effekte, darunter echte JPEG-DCT-/Q-Table-/Entropy-Schäden;
- zerstörungsfreie Vorschau und Export in voller Auflösung;
- russischsprachige, desktop-orientierte Benutzeroberfläche;
- Docker Compose ohne Redis, Celery oder externe Warteschlangen;
- SQLite-Warteschlange mit Wiederaufnahme unterbrochener Aufträge.

## Architektur

```mermaid
flowchart LR
    Browser["React UI"] --> Nginx["Nginx"]
    Nginx --> API["FastAPI"]
    API --> DB[("SQLite")]
    API --> Files["Lokale data/"]
    Worker["Render-Worker"] --> DB
    Worker --> Files
    Worker --> Codec["JPEG-Codec-Pipeline"]
```

Die Dienste `api`, `worker` und `web` laufen lokal über Docker Compose.
Verarbeitung, Warteschlange und Dateispeicherung bleiben auf dem Rechner des
Benutzers.

## Voraussetzungen

- Standard-Deployment: Docker mit Docker Compose;
- lokale Entwicklung: Python 3.12+ und Node.js 22+.

## Docker unter Linux

Dies ist die empfohlene Variante für einen Server oder eine virtuelle Maschine.

Sie benötigen Docker Engine und das Docker-Compose-Plugin. Für Ubuntu/Debian:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker
docker version
docker compose version
```

Installieren Sie Docker Engine und das Compose-Plugin auf anderen
Distributionen über den Paketmanager und prüfen Sie anschließend beide
Kommandos oben.

Wenn `apt update` mit `file:/cdrom ... Release file` fehlschlägt, ist noch eine
inaktive CD-ROM-Quelle konfiguriert. Kommentieren Sie die Zeile
`file:///cdrom` in `/etc/apt/sources.list` aus:

```bash
sudo sed -i 's|^deb .*file:///cdrom.*$|# CD-ROM repository disabled|' /etc/apt/sources.list
sudo apt update
```

PhotoRISC starten:

```bash
git clone git@github.com:Serjojotaro/photoRISC.git
cd photoRISC
cp .env.example .env
docker compose up -d --build
curl http://127.0.0.1/api/v1/health
```

Bestehende Installation aktualisieren:

```bash
cd photoRISC
git pull
docker compose up -d --build
```

Die Anwendungsdaten liegen in `data/` und bleiben bei Container-Neubuilds und
Neustarts erhalten. Dienststatus und Logs:

```bash
docker compose ps
docker compose logs --tail=100 api worker web
```

Standardmäßig lauscht PhotoRISC unter Linux nur auf `127.0.0.1`. Für den
Zugriff von einem anderen Rechner verwenden Sie einen SSH-Tunnel:

```bash
ssh -L 8080:127.0.0.1:80 user@linux-host
```

Öffnen Sie anschließend `http://127.0.0.1:8080` auf Ihrem Rechner. Eine direkte
Veröffentlichung im LAN wird nicht empfohlen, da die aktuelle Version keine
Authentifizierung besitzt.

Wenn Port 80 bereits durch Nginx oder einen anderen Dienst belegt ist:

```bash
ss -ltnp | grep ':80 '
```

Tragen Sie einen freien Port in `.env` ein, zum Beispiel
`PHOTORISC_PORT=8080`, starten Sie Compose neu und verwenden Sie diesen Port im
SSH-Tunnel:

```bash
docker compose up -d
ssh -L 18080:127.0.0.1:8080 user@linux-host
```

## Docker unter Windows

Starten Sie Docker Desktop und führen Sie anschließend aus:

```bash
docker compose up -d --build
```

Die Anwendung ist unter `http://127.0.0.1` erreichbar. Der Port lässt sich über
`PHOTORISC_PORT` in `.env` ändern. Die Daten liegen in `data/`.

## Lokale Entwicklung

### Linux

Installieren Sie Python 3.12+, Node.js 22+, npm und Git:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.lock
python scripts/generate_build_info.py
```

Backend in einem separaten Terminal starten:

```bash
cd backend
../.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Worker in einem zweiten Terminal starten:

```bash
cd backend
../.venv/bin/python -m app.worker
```

Frontend in einem dritten Terminal starten:

```bash
cd frontend
npm ci
npm run dev
```

### Windows

Backend:

```powershell
python -m venv .venv
.\.venv\Scripts\python -m pip install -r backend\requirements.lock
.\.venv\Scripts\python scripts\generate_build_info.py
Set-Location backend
..\.venv\Scripts\python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Worker in einem separaten Terminal:

```powershell
Set-Location backend
..\.venv\Scripts\python -m app.worker
```

Frontend:

```powershell
Set-Location frontend
npm ci
npm run dev
```

Vite stellt die Oberfläche unter `http://127.0.0.1:5173` bereit und leitet
`/api` an das Backend weiter.

## Tests

### Linux

```bash
cd backend
../.venv/bin/python -m pytest

cd ../frontend
npm ci
npm test
npm run build
```

### Windows

```powershell
Set-Location backend
..\.venv\Scripts\python -m pytest

Set-Location ..\frontend
npm test
npm run build
```

Das OpenAPI-Schema ist während der lokalen Entwicklung unter
`http://127.0.0.1:8000/api/openapi.json` und über Docker unter
`http://127.0.0.1/api/openapi.json` verfügbar. Der API-Vertrag ist in
`../docs/API.md` dokumentiert.

## Dokumentation

Die Projektdokumentation liegt neben dem Git-Repository im Verzeichnis
`../docs`.

| Dokument | Inhalt |
|---|---|
| `../docs/ARCHITECTURE.md` | Komponenten, Datenfluss und Dienstgrenzen |
| `../docs/API.md` | API-Vertrag für `/api/v1` |
| `../docs/JPEG_CODEC_DAMAGE.md` | Algorithmen und Grenzen der Codec-Schäden |
| `../docs/GLITCH_EFFECTS.md` | Effektkatalog und Parameter |
| `../docs/VERSIONING.md` | SemVer und Build-Metadaten |
| `../docs/DEVELOPMENT_ROADMAP.md` | Projekt-Roadmap |

## Konfiguration

| Variable | Standardwert | Zweck |
|---|---:|---|
| `PHOTORISC_PORT` | `80` | lokaler HTTP-Port |
| `DATA_DIR` | `/app/data` | Datenverzeichnis des Backends |
| `DATABASE_PATH` | `/app/data/photoRISC.sqlite3` | Pfad zur SQLite-Datenbank |
| `MAX_UPLOAD_BYTES` | `52428800` | Upload-Limit, 50 MiB |
| `MAX_IMAGE_PIXELS` | `50000000` | Bildlimit, 50 MP |
| `PREVIEW_MAX_SIZE` | `1200` | lange Kante der Vorschau in Pixeln |
| `PREVIEW_QUALITY` | `88` | JPEG-Qualität der Vorschau |
| `BUILD_SHA` | Build-Zeitpunkt | fünfstelliger Git-SHA |
| `BUILD_TIMESTAMP` | Build-Zeitpunkt | UTC-Zeitpunkt des Builds |

## Einschränkungen

- JPEG ist das einzige unterstützte Eingabeformat;
- Uploads sind auf 50 MB und 50 Megapixel begrenzt;
- der Dienst lauscht nur auf `127.0.0.1`;
- Benutzerdaten werden in `data/` gespeichert;
- Authentifizierung und direkter LAN-Zugriff sind noch nicht enthalten;
- Vorschau und vollständiger Export mit Codec-Effekten müssen nicht
  bitgenau identisch sein;
- die Anwendung ist für einen lokalen Benutzer ausgelegt.

---

<div align="center">

**PhotoRISC 0.3.1**

[![Lokal](https://img.shields.io/badge/lokal-keine_Cloud-b8ff59?style=flat-square&labelColor=111816)](#photorisc)
[![Originale](https://img.shields.io/badge/originale-unver%C3%A4ndert-b8ff59?style=flat-square&labelColor=111816)](#photorisc)
[![JPEG](https://img.shields.io/badge/input-JPEG-b8ff59?style=flat-square&labelColor=111816)](#photorisc)

<sub>Entwickelt für digitale Schadensexperimente ohne Risiko für die Originale.</sub>

</div>
