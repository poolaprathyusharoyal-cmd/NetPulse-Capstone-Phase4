from fastapi.testclient import TestClient

from app.database import get_connection, initialize_database
from app.main import app


def add_devices():
    with get_connection() as connection:
        connection.executemany(
            """
            INSERT INTO devices (name, device_type, ip_address, status)
            VALUES (?, ?, ?, ?)
            """,
            [
                ("Alpha Router", "router", "10.0.0.1", "online"),
                ("Cisco Switch", "switch", "10.0.0.2", "offline"),
                ("Database Server", "server", "10.0.0.3", "online"),
            ],
        )


def test_devices_filters_search_and_pagination(tmp_path, monkeypatch):
    monkeypatch.setenv("NETPULSE_DB_PATH", str(tmp_path / "test.db"))
    initialize_database()
    add_devices()

    with TestClient(app) as client:
        assert [item["name"] for item in client.get("/devices").json()] == [
            "Alpha Router",
            "Cisco Switch",
            "Database Server",
        ]
        assert [item["name"] for item in client.get("/devices?status=offline").json()] == [
            "Cisco Switch"
        ]
        assert [item["name"] for item in client.get("/devices?device_type=router").json()] == [
            "Alpha Router"
        ]
        assert [item["name"] for item in client.get("/devices?search=cisco").json()] == [
            "Cisco Switch"
        ]
        assert [
            item["name"]
            for item in client.get("/devices?status=online&device_type=router").json()
        ] == ["Alpha Router"]
        assert [
            item["name"] for item in client.get("/devices?search=10.0.0.2").json()
        ] == ["Cisco Switch"]
        assert client.get("/devices?search=NoSuchDevice").json() == []
        assert [item["name"] for item in client.get("/devices?limit=1&offset=1").json()] == [
            "Cisco Switch"
        ]
        assert [item["name"] for item in client.get("/devices?offset=1").json()] == [
            "Cisco Switch",
            "Database Server",
        ]
        assert client.get("/devices", headers={"X-Request-ID": "test-request"}).headers[
            "x-request-id"
        ] == "test-request"


def test_invalid_pagination_returns_422(tmp_path, monkeypatch):
    monkeypatch.setenv("NETPULSE_DB_PATH", str(tmp_path / "test.db"))
    initialize_database()

    with TestClient(app) as client:
        for query in ("limit=0", "limit=101", "offset=-1"):
            assert client.get(f"/devices?{query}").status_code == 422


def test_search_and_combined_filters(tmp_path, monkeypatch):
    monkeypatch.setenv("NETPULSE_DB_PATH", str(tmp_path / "test.db"))
    initialize_database()
    with get_connection() as connection:
        connection.executemany(
            """
            INSERT INTO devices (name, device_type, ip_address, status)
            VALUES (?, ?, ?, ?)
            """,
            [
                ("Chennai Router", "router", "192.0.2.1", "online"),
                ("Chennai Switch", "switch", "192.0.2.2", "offline"),
                ("Pune Router", "router", "192.0.2.3", "offline"),
                ("Chennai Server", "server", "192.0.2.4", "online"),
            ],
        )

    with TestClient(app) as client:
        assert [
            item["name"] for item in client.get("/devices?search=Chennai").json()
        ] == ["Chennai Router", "Chennai Switch", "Chennai Server"]
        assert [
            item["name"] for item in client.get("/devices?status=offline").json()
        ] == ["Chennai Switch", "Pune Router"]
        assert [
            item["name"] for item in client.get("/devices?device_type=router").json()
        ] == ["Chennai Router", "Pune Router"]
        assert [
            item["name"] for item in client.get("/devices?device_type=switch").json()
        ] == ["Chennai Switch"]
        assert [
            item["name"] for item in client.get("/devices?device_type=server").json()
        ] == ["Chennai Server"]
        assert [
            item["name"]
            for item in client.get(
                "/devices?search=Chennai&status=online&device_type=router"
            ).json()
        ] == ["Chennai Router"]
        assert [
            item["name"]
            for item in client.get("/devices?status=online&device_type=router").json()
        ] == ["Chennai Router"]
        assert [
            item["name"]
            for item in client.get("/devices?status=offline&limit=1&offset=0").json()
        ] == ["Chennai Switch"]
        assert client.get("/devices?search=NoSuchDevice").json() == []


def test_create_device_generates_id_and_persists(tmp_path, monkeypatch):
    monkeypatch.setenv("NETPULSE_DB_PATH", str(tmp_path / "test.db"))
    initialize_database()
    add_devices()

    with TestClient(app) as client:
        response = client.post(
            "/devices",
            json={
                "name": "Chennai Router",
                "device_type": "router",
                "ip_address": "192.0.2.10",
            },
            headers={"X-Request-ID": "registration-request"},
        )

        assert response.status_code == 201
        assert response.headers["x-request-id"] == "registration-request"
        assert response.json() == {
            "device_id": 4,
            "name": "Chennai Router",
            "device_type": "router",
            "ip_address": "192.0.2.10",
            "status": "online",
        }
        assert client.get("/devices").json()[-1] == response.json()


def test_create_device_rejects_duplicate_name_and_ip(tmp_path, monkeypatch):
    monkeypatch.setenv("NETPULSE_DB_PATH", str(tmp_path / "test.db"))
    initialize_database()
    add_devices()

    with TestClient(app) as client:
        duplicate_name = client.post(
            "/devices",
            json={
                "name": "Alpha Router",
                "device_type": "router",
                "ip_address": "192.0.2.20",
            },
        )
        duplicate_ip = client.post(
            "/devices",
            json={
                "name": "Another Router",
                "device_type": "router",
                "ip_address": "10.0.0.1",
            },
        )

    assert duplicate_name.status_code == 409
    assert duplicate_name.json()["detail"] == "A device with this name already exists."
    assert duplicate_ip.status_code == 409
    assert duplicate_ip.json()["detail"] == "A device with this IP address already exists."


def test_create_device_validates_required_fields_and_ip(tmp_path, monkeypatch):
    monkeypatch.setenv("NETPULSE_DB_PATH", str(tmp_path / "test.db"))
    initialize_database()

    with TestClient(app) as client:
        for payload in (
            {"name": " ", "device_type": "router", "ip_address": "192.0.2.20"},
            {"name": "New Device", "device_type": "modem", "ip_address": "192.0.2.20"},
            {"name": "New Device", "device_type": "router", "ip_address": "999.1.1.1"},
            {"name": "New Device", "device_type": "router"},
            {
                "device_id": 1,
                "name": "New Device",
                "device_type": "router",
                "ip_address": "192.0.2.20",
            },
        ):
            assert client.post("/devices", json=payload).status_code == 422
