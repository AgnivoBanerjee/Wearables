"""Points DATABASE_URL at a temp SQLite file before any test imports
adapters.db, so the test suite never touches a developer's real dev.db.
Must run before any test module import — conftest.py is always imported
first within its directory tree, which is what makes this reliable.
"""
import os
import tempfile

_db_file = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
os.environ["DATABASE_URL"] = f"sqlite:///{_db_file.name}"

import pytest


@pytest.fixture(autouse=True, scope="session")
def _init_db():
    from adapters.db import init_db

    init_db()
