from datetime import datetime
from sqlalchemy import UniqueConstraint, BigInteger, String, Float, Integer, DateTime, ForeignKey, JSON, Text
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    telegram_id: Mapped[int] = mapped_column(BigInteger, unique=True, index=True, nullable=False)
    username: Mapped[str | None] = mapped_column(String(100), nullable=True)
    first_name: Mapped[str | None] = mapped_column(String(100), nullable=True)

    # Вектор компетентності CEFR (логіти: A1 < -2.0 ... C2 >= 2.0)
    theta_lex: Mapped[float] = mapped_column(Float, default=-1.5)
    theta_gram: Mapped[float] = mapped_column(Float, default=-1.5)
    theta_write: Mapped[float] = mapped_column(Float, default=-1.5)
    theta_speak: Mapped[float] = mapped_column(Float, default=-1.5)
    cefr_level: Mapped[str] = mapped_column(String(5), default="A2")

    # Гейміфікація
    xp: Mapped[int] = mapped_column(Integer, default=0)
    streak_days: Mapped[int] = mapped_column(Integer, default=0)
    last_activity_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Профіль мотивації Hexad (6 типів у сумі = 1.0)
    hexad_profile: Mapped[dict] = mapped_column(
        JSON,
        default=lambda: {
            "achiever": 0.17,
            "free_spirit": 0.17,
            "socialiser": 0.17,
            "philanthropist": 0.17,
            "player": 0.16,
            "disruptor": 0.16,
        },
    )
    onboarding_done: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class LexemeHLR(Base):
    """Сліди пам'яті користувача за моделлю Half-Life Regression (HLR)"""
    __tablename__ = "lexemes_hlr"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    word: Mapped[str] = mapped_column(String(120), nullable=False)
    translation: Mapped[str] = mapped_column(String(200), nullable=False)
    cefr_tag: Mapped[str] = mapped_column(String(5), default="A2")
    half_life_days: Mapped[float] = mapped_column(Float, default=1.0)
    correct_count: Mapped[int] = mapped_column(Integer, default=0)
    wrong_count: Mapped[int] = mapped_column(Integer, default=0)
    last_practiced_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class Interaction(Base):
    """Історія вправ та діалогів із ШІ для аналітики й оновлення Elo"""
    __tablename__ = "interactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    mode: Mapped[str] = mapped_column(String(30))  # quiz, text_chat, voice_chat
    skill: Mapped[str] = mapped_column(String(20))  # lex, gram, write, speak
    user_input: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_feedback: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    score: Mapped[float] = mapped_column(Float, default=0.0)  # 0.0 .. 1.0
    xp_earned: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class BanditState(Base):
    """Стан контекстного бандита (Recovering LinUCB) для вибору гейміфікаційних механік"""
    __tablename__ = "bandit_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    mechanic_key: Mapped[str] = mapped_column(String(50), nullable=False)  # streak_quest, boss_challenge, free_topic...
    last_shown_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    times_shown: Mapped[int] = mapped_column(Integer, default=0)
    times_engaged: Mapped[int] = mapped_column(Integer, default=0)


class LevelProgress(Base):
    __tablename__ = "level_progress"
    __table_args__ = (UniqueConstraint("user_id", "level_id", name="uq_user_level"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    level_id: Mapped[int] = mapped_column(Integer, nullable=False)
    best_leaves: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)