import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import get_connection, initialize_database


DEVICES = [
    ("Cisco-Core-Router-01", "router", "192.168.60.11", "online"),
    ("Branch-Router-02", "router", "192.168.60.12", "offline"),
    ("Office-Router-03", "router", "192.168.60.13", "online"),
    ("Edge-Router-04", "router", "192.168.60.14", "online"),
    ("Lab-Router-05", "router", "192.168.60.15", "offline"),
    ("Cisco-Edge-Switch-01", "switch", "10.20.60.21", "online"),
    ("Floor-Switch-02", "switch", "10.20.60.22", "online"),
    ("Branch-Switch-03", "switch", "10.20.60.23", "offline"),
    ("Lab-Switch-04", "switch", "10.20.60.24", "online"),
    ("Access-Switch-05", "switch", "10.20.60.25", "online"),
    ("App-Server-01", "server", "172.16.60.31", "online"),
    ("Database-Server-02", "server", "172.16.60.32", "online"),
    ("Backup-Server-03", "server", "172.16.60.33", "offline"),
    ("File-Server-04", "server", "172.16.60.34", "online"),
    ("Monitoring-Server-05", "server", "172.16.60.35", "online"),
]


def main() -> None:
    initialize_database()
    inserted = 0
    skipped = 0
    with get_connection() as connection:
        for name, device_type, ip_address, status in DEVICES:
            existing = connection.execute(
                "SELECT 1 FROM devices WHERE name = ? OR ip_address = ?",
                (name, ip_address),
            ).fetchone()
            if existing:
                skipped += 1
                continue
            connection.execute(
                """
                INSERT INTO devices (name, device_type, ip_address, status)
                VALUES (?, ?, ?, ?)
                """,
                (name, device_type, ip_address, status),
            )
            inserted += 1
    print(f"Seed complete: inserted {inserted}, skipped {skipped}.")


if __name__ == "__main__":
    main()
