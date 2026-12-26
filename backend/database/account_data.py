from contextvars import ContextVar
from threading import Lock

from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session
from backend.core.config import settings
from backend.database.db import Base, _set_sqlite_pragma

account_id = ContextVar("account_id", default=None)
_engines = {}
_lock = Lock()

def account_session(user_id):
    with _lock:
        if user_id not in _engines:
            from backend.services.curriculum_service import seed_initial_data

            directory = settings.data_dir / "accounts"
            directory.mkdir(parents=True, exist_ok=True)
            db_engine = create_engine(f"sqlite:///{(directory / f'{user_id}.db').as_posix()}")
            event.listen(db_engine, "connect", _set_sqlite_pragma)
            Base.metadata.create_all(db_engine)
            with Session(db_engine) as db:
                seed_initial_data(db)
            _engines[user_id] = db_engine
        return Session(_engines[user_id], autoflush=False)
