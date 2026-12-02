import ipaddress
import logging
import sqlite3
from contextlib import asynccontextmanager
from typing import Literal
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, field_validator

from app.database import get_connection, initialize_database


logger = logging.getLogger("netpulse")
DEFAULT_PAGE_SIZE = 20


class DeviceCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    device_type: Literal["router", "switch", "server"]
    ip_address: str
    status: Literal["online", "offline"] = "online"

    @field_validator("name")
    @classmethod
    def validate_name(cls, value: str) -> str:
        name = value.strip()
        if not name:
            raise ValueError("Device name is required.")
        return name

    @field_validator("ip_address")
    @classmethod
    def validate_ip_address(cls, value: str) -> str:
        address = value.strip()
        try:
            ipaddress.ip_address(address)
        except ValueError as exc:
            raise ValueError("Enter a valid IPv4 or IPv6 address.") from exc
        if "%" in address:
            raise ValueError("IP addresses must not include a zone identifier.")
        return address


class DeviceResponse(BaseModel):
    device_id: int
    name: str
    device_type: str
    ip_address: str
    status: str


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield


app = FastAPI(title="NetPulse API", lifespan=lifespan)


@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID") or str(uuid4())
    try:
        response = await call_next(request)
    except Exception:
        logger.exception("Request failed", extra={"request_id": request_id})
        response = JSONResponse(status_code=500, content={"detail": "Internal server error"})
    response.headers["X-Request-ID"] = request_id
    return response


@app.post("/devices", status_code=201, response_model=DeviceResponse)
def create_device(device: DeviceCreate):
    try:
        with get_connection() as connection:
            cursor = connection.execute(
                """
                INSERT INTO devices (name, device_type, ip_address, status)
                VALUES (?, ?, ?, ?)
                """,
                (device.name, device.device_type, device.ip_address, device.status),
            )
    except sqlite3.IntegrityError as exc:
        error = str(exc)
        if "devices.name" in error:
            detail = "A device with this name already exists."
        elif "devices.ip_address" in error:
            detail = "A device with this IP address already exists."
        else:
            detail = "A device with these details already exists."
        raise HTTPException(status_code=409, detail=detail) from exc

    logger.info(
        "Device registered",
        extra={"device_id": cursor.lastrowid, "device_name": device.name},
    )
    return {
        "device_id": cursor.lastrowid,
        "name": device.name,
        "device_type": device.device_type,
        "ip_address": device.ip_address,
        "status": device.status,
    }


@app.get("/devices")
def list_devices(
    status: str | None = None,
    device_type: str | None = None,
    search: str | None = None,
    limit: int | None = Query(default=None, ge=1, le=100),
    offset: int | None = Query(default=None, ge=0),
):
    clauses: list[str] = []
    parameters: list[str | int] = []

    if status:
        clauses.append("LOWER(status) = LOWER(?)")
        parameters.append(status.strip())
    if device_type:
        clauses.append("LOWER(device_type) = LOWER(?)")
        parameters.append(device_type.strip())
    if search:
        clauses.append(
            "(name LIKE ? COLLATE NOCASE OR device_type LIKE ? COLLATE NOCASE "
            "OR ip_address LIKE ? COLLATE NOCASE)"
        )
        wildcard = f"%{search.strip()}%"
        parameters.extend((wildcard, wildcard, wildcard))

    query = "SELECT device_id, name, device_type, ip_address, status FROM devices"
    if clauses:
        query += " WHERE " + " AND ".join(clauses)
    query += " ORDER BY device_id"

    if limit is not None or offset is not None:
        page_size = limit if limit is not None else DEFAULT_PAGE_SIZE
        query += " LIMIT ? OFFSET ?"
        parameters.extend((page_size, offset or 0))

    with get_connection() as connection:
        rows = connection.execute(query, parameters).fetchall()
    return [dict(row) for row in rows]
