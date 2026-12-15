from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.db_models import User, Interaction, BanditState, LevelProgress
from app.services.elo_hlr import logit_to_cefr, update_elo, target_difficulty
from app.services.bandit import select_best_mechanic
from app.services.gemini import (
    evaluate_text_message,
    evaluate_voice_message,
    generate_adaptive_quiz,
)
from app.services.tts import text_to_speech_base64
from app.data.levels import LEVELS, get_level_by_id

router = APIRouter(prefix="/api")


class TextChatRequest(BaseModel):
    telegram_id: int
    first_name: str = "Learner"
    text: str
    topic: str = "Daily life"


class LevelSubmitRequest(BaseModel):
    telegram_id: int
    first_name: str = "Learner"
    level_id: int
    correct_count: int


async def get_or_create_user(db: AsyncSession, telegram_id: int, first_name: str = "Learner") -> User:
    result = await db.execute(select(User).where(User.telegram_id == telegram_id))
    user = result.scalar_one_or_none()
    if not user:
        user = User(telegram_id=telegram_id, first_name=first_name)
        db.add(user)
        await db.commit()
        await db.refresh(user)
    return user


async def build_levels_summary(db: AsyncSession, user_id: int) -> tuple[list[dict], int, str]:
    res = await db.execute(select(LevelProgress).where(LevelProgress.user_id == user_id))
    progress_map = {p.level_id: p for p in res.scalars().all()}

    levels_out = []
    total_leaves = 0
    prev_completed = True
    current_topic = LEVELS[0]["title"]
    topic_found = False

    for lvl in LEVELS:
        p = progress_map.get(lvl["id"])
        best_leaves = p.best_leaves if p else 0
        attempts = p.attempts if p else 0
        total_leaves += best_leaves

        if best_leaves >= 6:
            status = "completed"
        elif prev_completed:
            status = "damaged" if attempts > 0 else "available"
            if not topic_found:
                current_topic = lvl["title"]
                topic_found = True
        else:
            status = "locked"

        levels_out.append(
            {
                "id": lvl["id"],
                "title": lvl["title"],
                "cefr": lvl["cefr"],
                "skill": lvl["skill"],
                "status": status,
                "best_leaves": best_leaves,
                "attempts": attempts,
            }
        )
        prev_completed = best_leaves >= 6

    if not topic_found:
        current_topic = LEVELS[-1]["title"]

    return levels_out, total_leaves, current_topic


@router.get("/profile/{telegram_id}")
async def get_profile(telegram_id: int, db: AsyncSession = Depends(get_db)):
    user = await get_or_create_user(db, telegram_id)
    bandit_res = await db.execute(select(BanditState).where(BanditState.user_id == user.id))
    mechanic = select_best_mechanic(user.hexad_profile, bandit_res.scalars().all())
    _, total_leaves, current_topic = await build_levels_summary(db, user.id)

    return {
        "telegram_id": user.telegram_id,
        "first_name": user.first_name,
        "cefr_level": user.cefr_level,
        "xp": user.xp,
        "streak_days": user.streak_days,
        "total_leaves": total_leaves,
        "current_topic": current_topic,
        "skills": {
            "lex": user.theta_lex,
            "gram": user.theta_gram,
            "write": user.theta_write,
            "speak": user.theta_speak,
        },
        "recommended_mechanic": mechanic,
    }


@router.get("/levels/{telegram_id}")
async def get_levels_map(telegram_id: int, db: AsyncSession = Depends(get_db)):
    user = await get_or_create_user(db, telegram_id)
    levels_out, total_leaves, current_topic = await build_levels_summary(db, user.id)
    return {
        "total_leaves": total_leaves,
        "max_leaves": len(LEVELS) * 10,
        "current_topic": current_topic,
        "levels": levels_out,
    }


@router.get("/level/{level_id}")
async def get_level_questions(level_id: int):
    lvl = get_level_by_id(level_id)
    if not lvl:
        raise HTTPException(status_code=404, detail="Level not found")
    return lvl


@router.post("/levels/submit")
async def submit_level(req: LevelSubmitRequest, db: AsyncSession = Depends(get_db)):
    lvl = get_level_by_id(req.level_id)
    if not lvl:
        raise HTTPException(status_code=404, detail="Level not found")

    leaves = max(0, min(10, req.correct_count))
    user = await get_or_create_user(db, req.telegram_id, req.first_name)

    res = await db.execute(
        select(LevelProgress).where(
            LevelProgress.user_id == user.id,
            LevelProgress.level_id == req.level_id,
        )
    )
    progress = res.scalar_one_or_none()

    if not progress:
        progress = LevelProgress(
            user_id=user.id,
            level_id=req.level_id,
            best_leaves=leaves,
            attempts=1,
        )
        db.add(progress)
    else:
        progress.attempts += 1
        if leaves > progress.best_leaves:
            progress.best_leaves = leaves
        progress.updated_at = datetime.utcnow()

    # Оновлюємо Elo для відповідної навички (lex або gram)
    score = leaves / 10.0
    count_q = await db.execute(select(func.count(Interaction.id)).where(Interaction.user_id == user.id))
    n_inter = count_q.scalar() or 0

    if lvl["skill"] == "lex":
        diff = target_difficulty(user.theta_lex, user.cefr_level)
        user.theta_lex = update_elo(user.theta_lex, diff, score, n_inter)
    else:
        diff = target_difficulty(user.theta_gram, user.cefr_level)
        user.theta_gram = update_elo(user.theta_gram, diff, score, n_inter)

    avg_theta = (user.theta_lex + user.theta_gram + user.theta_write + user.theta_speak) / 4.0
    user.cefr_level = logit_to_cefr(avg_theta)

    xp_earned = leaves * 5
    user.xp += xp_earned
    user.last_activity_at = datetime.utcnow()

    db.add(
        Interaction(
            user_id=user.id,
            mode="level_quiz",
            skill=lvl["skill"],
            user_input=f"Level {lvl['id']}: {lvl['title']}",
            ai_feedback={"leaves": leaves, "passed": leaves >= 6},
            score=score,
            xp_earned=xp_earned,
        )
    )
    await db.commit()

    return {
        "level_id": req.level_id,
        "leaves": leaves,
        "best_leaves": progress.best_leaves,
        "passed": leaves >= 6,
        "xp_earned": xp_earned,
        "new_cefr_level": user.cefr_level,
    }


@router.post("/chat/text")
async def chat_text(req: TextChatRequest, db: AsyncSession = Depends(get_db)):
    user = await get_or_create_user(db, req.telegram_id, req.first_name)
    ai_res = await evaluate_text_message(req.text, user.cefr_level, req.topic)

    count_q = await db.execute(select(func.count(Interaction.id)).where(Interaction.user_id == user.id))
    n_inter = count_q.scalar() or 0

    diff = target_difficulty(user.theta_write, user.cefr_level)
    user.theta_write = update_elo(user.theta_write, diff, ai_res.score, n_inter)
    avg_theta = (user.theta_lex + user.theta_gram + user.theta_write + user.theta_speak) / 4.0
    user.cefr_level = logit_to_cefr(avg_theta)

    xp_earned = max(5, int(ai_res.score * 20))
    user.xp += xp_earned
    user.last_activity_at = datetime.utcnow()

    db.add(
        Interaction(
            user_id=user.id,
            mode="text_chat",
            skill="write",
            user_input=req.text,
            ai_feedback=ai_res.model_dump(),
            score=ai_res.score,
            xp_earned=xp_earned,
        )
    )
    await db.commit()

    return {
        "evaluation": ai_res.model_dump(),
        "xp_earned": xp_earned,
        "total_xp": user.xp,
        "new_cefr_level": user.cefr_level,
    }


@router.post("/chat/voice")
async def chat_voice(
    audio: UploadFile = File(...),
    telegram_id: int = Form(...),
    first_name: str = Form("Learner"),
    topic: str = Form("Daily life"),
    db: AsyncSession = Depends(get_db),
):
    audio_bytes = await audio.read()
    mime_type = audio.content_type or "audio/webm"
    user = await get_or_create_user(db, telegram_id, first_name)

    # 1. Захист від занадто короткого або порожнього аудіофайлу ще до виклику Gemini
    if len(audio_bytes) < 2000:
        return {
            "evaluation": {
                "transcript": "",
                "ai_reply_en": "Запис занадто короткий 🎤 Затисни іконку та говори хоча б 1–2 секунди.",
                "feedback_uk": "",
                "mistakes": [],
            },
            "audio_base64": "",
            "xp_earned": 0,
            "total_xp": user.xp,
            "new_cefr_level": user.cefr_level,
        }

    ai_res = await evaluate_voice_message(audio_bytes, mime_type, user.cefr_level, topic)

    # 2. Якщо Gemini не почув реального мовлення — не нараховуємо XP і не змінюємо Elo
    if not ai_res.transcript or len(ai_res.transcript.strip()) < 2:
        return {
            "evaluation": {
                "transcript": "",
                "ai_reply_en": "Я не почув слів 🎤 Спробуй сказати речення ще раз трохи голосніше.",
                "feedback_uk": "",
                "mistakes": [],
            },
            "audio_base64": "",
            "xp_earned": 0,
            "total_xp": user.xp,
            "new_cefr_level": user.cefr_level,
        }

    count_q = await db.execute(select(func.count(Interaction.id)).where(Interaction.user_id == user.id))
    n_inter = count_q.scalar() or 0

    diff = target_difficulty(user.theta_speak, user.cefr_level)
    user.theta_speak = update_elo(user.theta_speak, diff, ai_res.score, n_inter)
    avg_theta = (user.theta_lex + user.theta_gram + user.theta_write + user.theta_speak) / 4.0
    user.cefr_level = logit_to_cefr(avg_theta)

    xp_earned = max(10, int(ai_res.score * 30))
    user.xp += xp_earned
    user.last_activity_at = datetime.utcnow()

    db.add(
        Interaction(
            user_id=user.id,
            mode="voice_chat",
            skill="speak",
            user_input=ai_res.transcript,
            ai_feedback=ai_res.model_dump(),
            score=ai_res.score,
            xp_earned=xp_earned,
        )
    )
    await db.commit()

    # Генеруємо озвучку відповіді ШІ англійською
    audio_base64 = ""
    try:
        audio_base64 = await text_to_speech_base64(ai_res.ai_reply_en)
    except Exception as e:
        print("TTS error:", e)

    return {
        "evaluation": ai_res.model_dump(),
        "audio_base64": audio_base64,
        "xp_earned": xp_earned,
        "total_xp": user.xp,
        "new_cefr_level": user.cefr_level,
    }


@router.get("/quiz/next/{telegram_id}")
async def get_next_quiz(telegram_id: int, db: AsyncSession = Depends(get_db)):
    user = await get_or_create_user(db, telegram_id)
    quiz = await generate_adaptive_quiz(user.cefr_level, "Everyday English")
    return {"cefr_level": user.cefr_level, "quiz": quiz.model_dump()}