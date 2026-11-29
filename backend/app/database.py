"""SQLAlchemy 2 engine + session management."""
from __future__ import annotations

from collections.abc import Iterator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from .config import get_settings

settings = get_settings()

_connect_args = {"check_same_thread": False} if settings.is_sqlite else {}
engine = create_engine(settings.database_url, connect_args=_connect_args, pool_pre_ping=True, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False, class_=Session)


class Base(DeclarativeBase):
    pass


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Create tables (dev convenience). Production uses Alembic migrations."""
    from . import models  # noqa: F401

    if settings.is_sqlite:
        # ensure sqlite file directory exists
        import os

        path = settings.database_url.replace("sqlite:///", "")
        d = os.path.dirname(path)
        if d:
            os.makedirs(d, exist_ok=True)
    Base.metadata.create_all(bind=engine)
