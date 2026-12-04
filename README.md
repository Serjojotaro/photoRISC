<div align="center">

[![English](https://img.shields.io/badge/English-selected-b8ff59?style=flat-square&labelColor=111816)](README.md)
[![Deutsch](https://img.shields.io/badge/Deutsch-switch-91a099?style=flat-square&labelColor=111816)](README.de.md)
[![Русский](https://img.shields.io/badge/%D0%A0%D1%83%D1%81%D1%81%D0%BA%D0%B8%D0%B9-switch-91a099?style=flat-square&labelColor=111816)](README.ru.md)

# PhotoRISC

**Local-first glitch lab for reproducible JPEG damage.**

Upload photos, build chains of digital distortions, and export the result at full
resolution. Your originals stay untouched.

[![Version](https://img.shields.io/badge/version-0.4.0-b8ff59?style=for-the-badge&labelColor=111816)](https://github.com/Serjojotaro/photoRISC/tree/v.0.4.0)
[![Python](https://img.shields.io/badge/Python-3.12-b8ff59?style=for-the-badge&labelColor=111816&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.116-b8ff59?style=for-the-badge&labelColor=111816&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-b8ff59?style=for-the-badge&labelColor=111816&logo=react&logoColor=white)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker_Compose-ready-b8ff59?style=for-the-badge&labelColor=111816&logo=docker&logoColor=white)](https://www.docker.com/)
[![Tests](https://img.shields.io/badge/tests-76_%2B_4_passing-b8ff59?style=for-the-badge&labelColor=111816&logo=checkmarx&logoColor=white)](#tests)
[![GitHub stars](https://img.shields.io/github/stars/Serjojotaro/photoRISC?style=for-the-badge&labelColor=111816&color=b8ff59&logo=github&logoColor=white)](https://github.com/Serjojotaro/photoRISC/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/Serjojotaro/photoRISC/v.0.3.0?style=for-the-badge&labelColor=111816&color=b8ff59&logo=github&logoColor=white)](https://github.com/Serjojotaro/photoRISC/commits/v.0.3.0)

<sub>JPEG only · Localhost only · No cloud processing · Non-destructive workflow</sub>

[Features](#features) · [Quick start](#docker-on-linux) · [Development](#local-development) · [Tests](#tests) · [Architecture](#architecture)

</div>

---

> **PhotoRISC** is a local web editor for glitch-based image processing. Your
> files never leave the machine, and every original is stored separately and
> never overwritten.

## Features

<table>
<tr>
<td width="33%" valign="top">
<h3>Real JPEG damage</h3>
Six effects modify the actual JPEG bitstream: DCT coefficients, DQT tables,
Cb/Cr channels, entropy scans, and Huffman/restart markers.
</td>
<td width="33%" valign="top">
<h3>Recipe workflow</h3>
Parameters, seeds, operation order, and enabled state are saved in versioned
recipes with session-level undo/redo.
</td>
<td width="33%" valign="top">
<h3>Full-size export</h3>
Preview renders use a resized copy, while exports preserve the full image
resolution and support JPEG or PNG output.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h3>23 effects</h3>
Color shifts, pixel sorting, displacement, VHS/CRT, interlacing, quantization,
datamosh simulation, and codec damage.
</td>
<td width="33%" valign="top">
<h3>Adaptive editor</h3>
The workspace reflows from three columns to two and then one as the browser
window gets narrower.
</td>
<td width="33%" valign="top">
<h3>Traceable builds</h3>
The app version, five-character Git SHA, and UTC build timestamp are always
visible in the footer.
</td>
</tr>
</table>

### Included

- a JPEG library with immutable originals and thumbnail previews;
- versioned recipes with operation ordering and enable/disable controls;
- 23 effects, including real JPEG DCT/Q-table/entropy damage;
- non-destructive preview and full-resolution export;
- a Russian-language desktop-first interface;
- Docker Compose without Redis, Celery, or external queues;
- a SQLite queue that recovers interrupted jobs.

## Architecture

```mermaid
flowchart LR
    Browser["React UI"] --> Nginx["Nginx"]
    Nginx --> API["FastAPI"]
    API --> DB[("SQLite")]
    API --> Files["Local data/"]
    Worker["Render worker"] --> DB
    Worker --> Files
    Worker --> Codec["JPEG codec pipeline"]
```

The `api`, `worker`, and `web` services run locally through Docker Compose.
Processing, queue state, and stored files remain on the user's machine.

## Requirements

- standard deployment: Docker with Docker Compose;
- local development: Python 3.12+ and Node.js 22+.

## Docker on Linux

This is the recommended setup for a server or virtual machine.

You need Docker Engine and the Docker Compose plugin. For Ubuntu/Debian:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker
docker version
docker compose version
```

On other distributions, install Docker Engine and the Compose plugin through
your package manager, then verify both commands above.

If `apt update` fails with `file:/cdrom ... Release file`, an inactive CD-ROM
source is still configured. Comment out the `file:///cdrom` line in
`/etc/apt/sources.list`:

```bash
sudo sed -i 's|^deb .*file:///cdrom.*$|# CD-ROM repository disabled|' /etc/apt/sources.list
sudo apt update
```

Start PhotoRISC:

```bash
git clone git@github.com:Serjojotaro/photoRISC.git
cd photoRISC
cp .env.example .env
docker compose up -d --build
curl http://127.0.0.1/api/v1/health
```

To update an existing checkout:

```bash
cd photoRISC
git pull
docker compose up -d --build
```

Application data is stored in `data/` and survives container rebuilds and
restarts. Service status and logs:

```bash
docker compose ps
docker compose logs --tail=100 api worker web
```

By default, PhotoRISC listens only on `127.0.0.1` when deployed on Linux. Use
an SSH tunnel for access from another computer:

```bash
ssh -L 8080:127.0.0.1:80 user@linux-host
```

Then open `http://127.0.0.1:8080` on your computer. Publishing the service
directly to the LAN is not recommended because the current version has no
authentication.

If port 80 is already used by Nginx or another service:

```bash
ss -ltnp | grep ':80 '
```

Set a free port in `.env`, for example `PHOTORISC_PORT=8080`, restart Compose,
and point the tunnel at that port:

```bash
docker compose up -d
ssh -L 18080:127.0.0.1:8080 user@linux-host
```

## Docker on Windows

Start Docker Desktop, then run:

```bash
docker compose up -d --build
```

The application is available at `http://127.0.0.1`. Change the port through
`PHOTORISC_PORT` in `.env` if needed. Data is stored in `data/`.

## Local Development

### Linux

Install Python 3.12+, Node.js 22+, npm, and Git, then:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.lock
python scripts/generate_build_info.py
```

Run the backend in a separate terminal:

```bash
cd backend
../.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Run the worker in a second terminal:

```bash
cd backend
../.venv/bin/python -m app.worker
```

Run the frontend in a third terminal:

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

Worker in a separate terminal:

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

Vite serves the UI on `http://127.0.0.1:5173` and proxies `/api` to the backend.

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

The OpenAPI schema is available at `http://127.0.0.1:8000/api/openapi.json`
during local development and at `http://127.0.0.1/api/openapi.json` through
Docker. The API contract is documented in `../docs/API.md`.

## Documentation

Project documentation lives next to the Git repository in `../docs`.

| Document | Contents |
|---|---|
| `../docs/ARCHITECTURE.md` | components, data flow, and service boundaries |
| `../docs/API.md` | `/api/v1` API contract |
| `../docs/JPEG_CODEC_DAMAGE.md` | codec-damage algorithms and limitations |
| `../docs/GLITCH_EFFECTS.md` | effect catalog and parameters |
| `../docs/VERSIONING.md` | SemVer and build metadata format |
| `../docs/DEVELOPMENT_ROADMAP.md` | project roadmap |

## Configuration

| Variable | Default | Purpose |
|---|---:|---|
| `PHOTORISC_PORT` | `80` | local HTTP port |
| `DATA_DIR` | `/app/data` | backend data directory |
| `DATABASE_PATH` | `/app/data/photoRISC.sqlite3` | SQLite database path |
| `MAX_UPLOAD_BYTES` | `52428800` | upload limit, 50 MiB |
| `MAX_IMAGE_PIXELS` | `50000000` | image limit, 50 MP |
| `PREVIEW_MAX_SIZE` | `1200` | preview long edge in pixels |
| `PREVIEW_QUALITY` | `88` | JPEG quality for previews |
| `BUILD_SHA` | build-time | five-character Git SHA |
| `BUILD_TIMESTAMP` | build-time | UTC build timestamp |

## Limitations

- JPEG is the only supported input format;
- uploads are limited to 50 MB and 50 megapixels;
- the service listens on `127.0.0.1` only;
- user data is stored in `data/`;
- authentication and direct LAN access are not included yet;
- preview and full export with codec effects are not required to be
  bit-for-bit identical;
- the app is designed for one local user.

---

<div align="center">

**PhotoRISC 0.4.0**

[![Local first](https://img.shields.io/badge/local--first-no_cloud-b8ff59?style=flat-square&labelColor=111816)](#photorisc)
[![Non destructive](https://img.shields.io/badge/originals-never_modified-b8ff59?style=flat-square&labelColor=111816)](#photorisc)
[![JPEG](https://img.shields.io/badge/input-JPEG-b8ff59?style=flat-square&labelColor=111816)](#photorisc)

<sub>Built for digital-damage experiments without risking the originals.</sub>

</div>
