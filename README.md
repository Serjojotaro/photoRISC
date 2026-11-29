<div align="center">

# PhotoRISC

**Local-first glitch lab for reproducible JPEG damage.**

Загружайте фотографии, собирайте цепочки цифровых искажений и получайте
результат полного размера. Оригиналы остаются неизменными.

[![Version](https://img.shields.io/badge/version-0.3.1-b8ff59?style=for-the-badge&labelColor=111816)](https://github.com/Serjojotaro/photoRISC/tree/v.0.3.0)
[![Python](https://img.shields.io/badge/Python-3.12-b8ff59?style=for-the-badge&labelColor=111816&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.116-b8ff59?style=for-the-badge&labelColor=111816&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/React-19-b8ff59?style=for-the-badge&labelColor=111816&logo=react&logoColor=white)](https://react.dev/)
[![Docker](https://img.shields.io/badge/Docker_Compose-ready-b8ff59?style=for-the-badge&labelColor=111816&logo=docker&logoColor=white)](https://www.docker.com/)
[![Tests](https://img.shields.io/badge/tests-76_%2B_4_passing-b8ff59?style=for-the-badge&labelColor=111816&logo=checkmarx&logoColor=white)](#проверки)
[![GitHub stars](https://img.shields.io/github/stars/Serjojotaro/photoRISC?style=for-the-badge&labelColor=111816&color=b8ff59&logo=github&logoColor=white)](https://github.com/Serjojotaro/photoRISC/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/Serjojotaro/photoRISC/v.0.3.0?style=for-the-badge&labelColor=111816&color=b8ff59&logo=github&logoColor=white)](https://github.com/Serjojotaro/photoRISC/commits/v.0.3.0)

<sub>JPEG only · Localhost only · No cloud processing · Non-destructive workflow</sub>

[Возможности](#возможности) · [Быстрый старт](#docker-на-linux) · [Разработка](#локальная-разработка) · [Проверки](#проверки) · [Архитектура](#архитектура)

</div>

---

> **PhotoRISC** — локальный веб-редактор для glitch-обработки изображений.
> Пользовательские файлы не отправляются во внешние сервисы, а каждый оригинал
> хранится отдельно и никогда не перезаписывается.

## Возможности

<table>
<tr>
<td width="33%" valign="top">
<h3>Real JPEG damage</h3>
Шесть эффектов изменяют реальный JPEG bitstream: DCT, DQT, Cb/Cr,
entropy scan и Huffman/restart-маркеры.
</td>
<td width="33%" valign="top">
<h3>Recipe workflow</h3>
Параметры, seed, порядок и включение операций сохраняются в версионируемых
рецептах с undo/redo в текущей сессии.
</td>
<td width="33%" valign="top">
<h3>Full-size export</h3>
Быстрый preview строится на уменьшенной копии, а экспорт выполняется
в полном разрешении в JPEG или PNG.
</td>
</tr>
<tr>
<td width="33%" valign="top">
<h3>23 effects</h3>
Цветовые сдвиги, pixel sorting, displacement, VHS/CRT, interlacing,
quantization, datamosh-имитация и codec-damage.
</td>
<td width="33%" valign="top">
<h3>Adaptive editor</h3>
Рабочая область перестраивается из трёх колонок в две и одну
при изменении размера окна браузера.
</td>
<td width="33%" valign="top">
<h3>Traceable builds</h3>
Версия, пять символов Git-хэша и UTC timestamp всегда видны
в нижней части интерфейса.
</td>
</tr>
</table>

### Что уже работает

- библиотека JPEG с неизменяемыми оригиналами и thumbnail preview;
- рецепты с версиями, включением и порядком операций;
- 23 эффекта, включая реальные JPEG DCT/Q-table/entropy-повреждения;
- неразрушающий preview и экспорт полного размера;
- русскоязычный desktop-first интерфейс;
- Docker Compose без Redis, Celery и внешних очередей;
- SQLite-очередь с восстановлением прерванных задач.

## Архитектура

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

Сервисы `api`, `worker` и `web` запускаются локально через Docker Compose.
Обработка, очередь и хранение остаются на машине пользователя.

## Требования

- для обычного запуска: Docker с Docker Compose;
- для локальной разработки: Python 3.12+ и Node.js 22+.

## Docker на Linux

Рекомендуемый вариант для сервера или виртуальной машины.

Нужны Docker Engine и плагин Docker Compose. Для Ubuntu/Debian пример установки:

```bash
sudo apt update
sudo apt install -y docker.io docker-compose-v2
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker
docker version
docker compose version
```

Для других дистрибутивов установите Docker Engine и Compose plugin штатным пакетным менеджером и проверьте обе команды выше.

Если `apt update` завершается ошибкой `file:/cdrom ... Release file`, на сервере остался неактивный CD-ROM source. В `/etc/apt/sources.list` закомментируйте строку `file:///cdrom`:

```bash
sudo sed -i 's|^deb .*file:///cdrom.*$|# CD-ROM repository disabled|' /etc/apt/sources.list
sudo apt update
```

Запуск PhotoRISC:

```bash
git clone git@github.com:Serjojotaro/photoRISC.git
cd photoRISC
cp .env.example .env
docker compose up -d --build
curl http://127.0.0.1/api/v1/health
```

Если репозиторий уже склонирован, обновление выполняется так:

```bash
cd photoRISC
git pull
docker compose up -d --build
```

Данные находятся в `data/` и сохраняются при пересборке и перезапуске контейнеров. Состояние сервисов и логи:

```bash
docker compose ps
docker compose logs --tail=100 api worker web
```

По умолчанию PhotoRISC слушает только `127.0.0.1` на Linux-хосте. Для безопасного доступа с другого компьютера используйте SSH-туннель:

```bash
ssh -L 8080:127.0.0.1:80 пользователь@linux-host
```

После подключения откройте `http://127.0.0.1:8080` на своём компьютере. Прямая публикация сервиса в LAN не рекомендуется: в текущей версии нет аутентификации.

Если порт 80 уже занят системным Nginx или другим сервисом:

```bash
ss -ltnp | grep ':80 '
```

Укажите свободный порт в `.env`, например `PHOTORISC_PORT=8080`, перезапустите Compose и используйте соответствующий SSH-туннель:

```bash
docker compose up -d
ssh -L 18080:127.0.0.1:8080 пользователь@linux-host
```

## Docker на Windows

После запуска Docker Desktop:

```bash
docker compose up -d --build
```

Приложение будет доступно по адресу `http://127.0.0.1`. Порт можно изменить через `PHOTORISC_PORT` в `.env`; данные сохраняются в `data/`.

## Локальная разработка

### Linux

Установите Python 3.12+, Node.js 22+, npm и Git. Затем:

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -r backend/requirements.lock
python scripts/generate_build_info.py
```

Backend запускается в отдельном терминале:

```bash
cd backend
../.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

Worker — во втором терминале:

```bash
cd backend
../.venv/bin/python -m app.worker
```

Frontend — в третьем:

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

В отдельном терминале:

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

Vite откроет интерфейс на `http://127.0.0.1:5173` и проксирует `/api` на backend.

## Проверки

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

OpenAPI-схема доступна по адресу `http://127.0.0.1:8000/api/openapi.json` при локальном запуске и `http://127.0.0.1/api/openapi.json` через Docker. Пользовательский контракт описан в `../docs/API.md`.

## Документация

Проектная документация хранится рядом с Git-репозиторием, в каталоге `../docs`.

| Документ | Содержание |
|---|---|
| `../docs/ARCHITECTURE.md` | компоненты, потоки данных и границы сервисов |
| `../docs/API.md` | пользовательский контракт `/api/v1` |
| `../docs/JPEG_CODEC_DAMAGE.md` | алгоритмы и ограничения codec-damage |
| `../docs/GLITCH_EFFECTS.md` | каталог эффектов и параметров |
| `../docs/VERSIONING.md` | SemVer и формат build metadata |
| `../docs/DEVELOPMENT_ROADMAP.md` | этапы развития проекта |

## Конфигурация

| Переменная | Значение по умолчанию | Назначение |
|---|---:|---|
| `PHOTORISC_PORT` | `80` | локальный HTTP-порт |
| `DATA_DIR` | `/app/data` | каталог данных backend |
| `DATABASE_PATH` | `/app/data/photoRISC.sqlite3` | путь к SQLite |
| `MAX_UPLOAD_BYTES` | `52428800` | лимит входного файла, 50 МиБ |
| `MAX_IMAGE_PIXELS` | `50000000` | лимит изображения, 50 Мп |
| `PREVIEW_MAX_SIZE` | `1200` | длинная сторона preview, px |
| `PREVIEW_QUALITY` | `88` | качество JPEG для preview |
| `BUILD_SHA` | build-time | пять символов Git-хэша |
| `BUILD_TIMESTAMP` | build-time | UTC timestamp сборки |

## Ограничения

- только JPEG на входе;
- до 50 МБ и 50 мегапикселей;
- сервис доступен только на `127.0.0.1`;
- пользовательские данные хранятся в `data/`;
- аутентификация и доступ из LAN не входят в текущую версию;
- preview и полный экспорт с codec-эффектами не обязаны быть побитово идентичными;
- проект рассчитан на одного локального пользователя.

---

<div align="center">

**PhotoRISC 0.3.1**

[![Local first](https://img.shields.io/badge/local--first-no_cloud-b8ff59?style=flat-square&labelColor=111816)](#photorisc)
[![Non destructive](https://img.shields.io/badge/originals-never_modified-b8ff59?style=flat-square&labelColor=111816)](#photorisc)
[![JPEG](https://img.shields.io/badge/input-JPEG-b8ff59?style=flat-square&labelColor=111816)](#photorisc)

<sub>Сделано для экспериментов с цифровыми повреждениями без риска для оригиналов.</sub>

</div>
