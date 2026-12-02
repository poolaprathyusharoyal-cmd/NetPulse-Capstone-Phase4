import os
import sqlite3
from pathlib import Path


PROJECT_ROOT = Path(__file__).resolve().parent.parent


def database_path() -> Path:
    return Path(os.environ.get("NETPULSE_DB_PATH", PROJECT_ROOT / "netpulse.db"))


def get_connection() -> sqlite3.Connection:
    path = database_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(path)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database() -> None:
    with get_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS devices (
                device_id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL UNIQUE,
                device_type TEXT NOT NULL,
                ip_address TEXT NOT NULL UNIQUE,
                status TEXT NOT NULL CHECK (status IN ('online', 'offline'))
            )
            """
        )
