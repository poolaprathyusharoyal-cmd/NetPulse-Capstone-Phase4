# NetPulse

NetPulse is a FastAPI + SQLite device inventory API with a React and Vite dashboard.

## Backend

From the project root, create and activate a virtual environment, then install dependencies:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Run the API tests, seed the 15 demo devices (safe to repeat), and start FastAPI:

```bash
python -m pytest -q
python scripts/seed_devices.py
python scripts/seed_devices.py
python -m uvicorn app.main:app --reload
```

The API is available at `http://127.0.0.1:8000`; Swagger is at `/docs`.

- `GET /devices` returns a JSON list and accepts optional `status`, `device_type`, `search`, `limit` (1–100), and `offset` (0 or greater) parameters. Search matches device name, type, or IP address without case sensitivity. Combined filters are supported. If only `offset` is provided, the default page size is 20; without either pagination parameter, all matches are returned.
- `POST /devices` accepts `name`, `device_type` (`router`, `switch`, or `server`), and `ip_address` (IPv4 or IPv6). `status` (`online` or `offline`) is optional and defaults to `online`. The database generates `device_id`. A successful registration returns HTTP 201; duplicate names/IP addresses return HTTP 409, and invalid input returns HTTP 422.

Both endpoints include the `X-Request-ID` response header. The dashboard uses the Vite `/devices` proxy to communicate with FastAPI.

The default SQLite file is `netpulse.db` in the project root. Set `NETPULSE_DB_PATH` to use a different database file.

## Frontend

In another terminal:

```bash
cd frontend
npm install
npm run build
npm run dev
```

The Vite development server proxies `/devices` to the FastAPI server. Keep FastAPI running while using the dashboard. The proxy defaults to `http://127.0.0.1:8000`; set `NETPULSE_API_TARGET` when the backend runs at a different address.
