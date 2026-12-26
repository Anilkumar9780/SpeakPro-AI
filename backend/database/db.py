"""SQLite database configuration and session management."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from backend.core.config import settings


engine = create_engine(
    settings.database_url,
    connect_args={"check_same_thread": False},
    future=True,
)


@event.listens_for(engine, "connect")
def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON;")
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.close()


AccountDirectorySession = sessionmaker(autocommit=False, autoflush=False, bind=engine, future=True)


def SessionLocal() -> Session:
    from backend.database.account_data import account_id, account_session
    user_id = account_id.get()
    return AccountDirectorySession() if user_id is None else account_session(user_id)


class Base(DeclarativeBase):
    pass


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from backend.database import models  # noqa: F401

    Base.metadata.create_all(bind=engine)
    from backend.database.accounts import metadata
    metadata.create_all(bind=engine)
    _run_sqlite_migrations()


def _run_sqlite_migrations() -> None:
    """Apply idempotent column migrations for existing local SQLite databases."""
    if not settings.database_url.startswith("sqlite"):
        return
    with engine.begin() as conn:
        cols = {row[1] for row in conn.exec_driver_sql("PRAGMA table_info(app_settings)").fetchall()}
        if "lan_access_enabled" not in cols:
            conn.exec_driver_sql(
                "ALTER TABLE app_settings ADD COLUMN lan_access_enabled BOOLEAN DEFAULT 0"
            )
        if "active_teacher_persona" not in cols:
            conn.exec_driver_sql(
                "ALTER TABLE app_settings ADD COLUMN active_teacher_persona VARCHAR(64) DEFAULT 'friendly_coach'"
            )
