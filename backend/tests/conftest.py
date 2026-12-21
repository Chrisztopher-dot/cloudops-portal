import os

# Use isolated SQLite async DB and mock AWS for fast, deterministic unit tests
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./test_cloudops.db"
os.environ["MOCK_AWS"] = "true"
os.environ["AUTO_SEED"] = "true"

import pytest
from httpx import ASGITransport, AsyncClient

from app.database import AsyncSessionLocal, Base, engine
from app.main import app
from app.seed import seed_database


@pytest.fixture(scope="session", autouse=True)
async def setup_test_db():
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
    async with AsyncSessionLocal() as session:
        await seed_database(session)
    yield
    await engine.dispose()
    if os.path.exists("./test_cloudops.db"):
        os.remove("./test_cloudops.db")


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
