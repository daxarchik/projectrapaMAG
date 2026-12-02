from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession
from app.api.routes import router as api_router
from app.core.database import engine, Base, get_db
from app.models import db_models  # noqa: F401 — реєструє моделі перед створенням таблиць


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Автоматично створює таблиці в Supabase при запуску сервера
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield


app = FastAPI(
    title="English AI Gamified TMA API",
    version="0.1.0",
    lifespan=lifespan,
)

# Дозволяємо запити з майбутнього React Mini App
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router)

@app.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    await db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "connected"}