"""SQLAlchemy implementations of ReadingsRepository and DevicesRepository."""
from __future__ import annotations

from datetime import datetime, timezone

from adapters.db import DeviceRow, ReadingRow, SessionLocal
from domain.models import Device, Reading


def _as_utc(ts: datetime) -> datetime:
    """SQLite (unlike Postgres) doesn't preserve tzinfo through SQLAlchemy's
    DateTime(timezone=True) — round-tripped values come back naive. Domain
    code should never have to know which backend it's running against, so
    the adapter is what re-attaches UTC here."""
    return ts if ts.tzinfo is not None else ts.replace(tzinfo=timezone.utc)


def _to_domain(row: ReadingRow) -> Reading:
    return Reading(
        device_id=row.device_id,
        characteristic=row.characteristic,
        value=row.value,
        ts=_as_utc(row.ts),
    )


class SqlAlchemyReadingsRepository:
    def add(self, reading: Reading) -> None:
        with SessionLocal() as session:
            session.add(
                ReadingRow(
                    device_id=reading.device_id,
                    characteristic=reading.characteristic,
                    value=reading.value,
                    ts=reading.ts,
                )
            )
            session.commit()

    def latest(self, device_id: str, characteristic: str, limit: int = 1) -> list[Reading]:
        with SessionLocal() as session:
            rows = (
                session.query(ReadingRow)
                .filter_by(device_id=device_id, characteristic=characteristic)
                .order_by(ReadingRow.ts.desc())
                .limit(limit)
                .all()
            )
            return [_to_domain(row) for row in rows]

    def window(self, device_id: str, since: datetime, until: datetime) -> list[Reading]:
        with SessionLocal() as session:
            rows = (
                session.query(ReadingRow)
                .filter(
                    ReadingRow.device_id == device_id,
                    ReadingRow.ts >= since,
                    ReadingRow.ts <= until,
                )
                .order_by(ReadingRow.ts.asc())
                .all()
            )
            return [_to_domain(row) for row in rows]


class SqlAlchemyDevicesRepository:
    def touch(self, device_id: str, ts: datetime) -> Device:
        with SessionLocal() as session:
            row = session.get(DeviceRow, device_id)
            if row is None:
                row = DeviceRow(id=device_id, status="online", last_seen=ts)
                session.add(row)
            else:
                row.status = "online"
                row.last_seen = ts
            session.commit()
            return Device(id=row.id, status=row.status, last_seen=_as_utc(row.last_seen))
