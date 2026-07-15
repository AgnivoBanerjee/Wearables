"""SQLAlchemy engine/session + ORM table definitions.

The only file that knows about SQLAlchemy at all — repositories translate
between these rows and the plain domain.models classes. Swapping SQLite
for Postgres later (docs/01 §6) is just changing DATABASE_URL; nothing
above this layer changes.
"""
from __future__ import annotations

import os

from dotenv import load_dotenv
from sqlalchemy import Column, DateTime, Float, Integer, String, create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./dev.db")

_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=_connect_args)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

Base = declarative_base()


class ReadingRow(Base):
    __tablename__ = "readings"

    id = Column(Integer, primary_key=True, autoincrement=True)
    device_id = Column(String, nullable=False, index=True)
    characteristic = Column(String, nullable=False)
    value = Column(Float, nullable=False)
    ts = Column(DateTime(timezone=True), nullable=False, index=True)


class DeviceRow(Base):
    __tablename__ = "devices"

    id = Column(String, primary_key=True)
    status = Column(String, nullable=False)
    last_seen = Column(DateTime(timezone=True), nullable=False)


def init_db() -> None:
    Base.metadata.create_all(bind=engine)
