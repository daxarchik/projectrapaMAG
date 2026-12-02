import html
from datetime import datetime
from aiogram import Router, F, Bot
from aiogram.filters import CommandStart, Command
from aiogram.types import Message, InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo
from sqlalchemy import select, func

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.models.db_models import User, Interaction, BanditState
from app.services.elo_hlr import logit_to_cefr, update_elo, target_difficulty
from app.services.bandit import select_best_mechanic
from app.services.gemini import evaluate_text_message, evaluate_voice_message

router = Router()


async def get_or_create_tg_user(db, tg_user) -> User:
    result = await db.execute(select(User).where(User.telegram_id == tg_user.id))
    user = result.scalar_one_or_none()
    if not user:
        user = User(
            telegram_id=tg_user.id,
            username=tg_user.username,
            first_name=tg_user.first_name or "Learner",
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    return user


def format_ai_reply(ai_res, xp_earned: int, total_xp: int, cefr_level: str, is_voice: bool = False) -> str:
    lines = []
    if is_voice:
        lines.append(f"🎙 <b>Ти сказав:</b> <i>{html.escape(ai_res.transcript)}</i>\n")

    lines.append(f"🤖 <b>Tutor:</b> {html.escape(ai_res.ai_reply_en)}\n")
    lines.append(f"💡 <b>Фідбек:</b> {html.escape(ai_res.feedback_uk)}")

    if ai_res.mistakes:
        lines.append("\n✏️ <b>Робота над помилками:</b>")
        for m in ai_res.mistakes:
            lines.append(
                f"• <s>{html.escape(m.original)}</s> → <b>{html.escape(m.correction)}</b>\n"
                f"  <i>{html.escape(m.explanation_uk)}</i>"
            )

    lines.append(f"\n⭐️ <b>+{xp_earned} XP</b> (Всього: {total_xp} XP) | 📊 Рівень: <b>{cefr_level}</b>")
    return "\n".join(lines)


@router.message(CommandStart())
async def cmd_start(message: Message):
    async with AsyncSessionLocal() as db:
        user = await get_or_create_tg_user(db, message.from_user)

    keyboard = InlineKeyboardMarkup(
        inline_keyboard=[
            [
                InlineKeyboardButton(
                    text="🚀 Відкрити інтерактивний Mini App",
                    web_app=WebAppInfo(url=settings.WEBAPP_URL),
                )
            ]
        ]
    )

    await message.answer(
        f"Привіт, <b>{html.escape(user.first_name)}</b>! 👋\n\n"
        f"Я твій адаптивний ШІ-викладач англійської.\n"
        f"Твій поточний рівень: <b>{user.cefr_level}</b> | Досвід: <b>{user.xp} XP</b>\n\n"
        f"💬 Просто напиши мені щось англійською або надішли 🎙 <b>голосове повідомлення</b> — "
        f"я підтримаю діалог, виправлю помилки й нарахую XP!\n"
        f"📊 Перевірити статистику: /profile",
        reply_markup=keyboard,
    )


@router.message(Command("profile"))
async def cmd_profile(message: Message):
    async with AsyncSessionLocal() as db:
        user = await get_or_create_tg_user(db, message.from_user)
        bandit_res = await db.execute(select(BanditState).where(BanditState.user_id == user.id))
        mechanic = select_best_mechanic(user.hexad_profile, bandit_res.scalars().all())

    await message.answer(
        f"👤 <b>Профіль: {html.escape(user.first_name)}</b>\n"
        f"📊 Рівень CEFR: <b>{user.cefr_level}</b>\n"
        f"⭐️ Загальний досвід: <b>{user.xp} XP</b>\n"
        f"🔥 Серія (Streak): <b>{user.streak_days} дн.</b>\n\n"
        f"🎯 <b>Рекомендована активність (Bandit):</b>\n"
        f"<i>{html.escape(mechanic['label'])}</i>"
    )


@router.message(F.text & ~F.text.startswith("/"))
async def handle_text(message: Message):
    wait_msg = await message.answer("⏳ <i>Аналізую повідомлення...</i>")

    async with AsyncSessionLocal() as db:
        user = await get_or_create_tg_user(db, message.from_user)
        ai_res = await evaluate_text_message(message.text, user.cefr_level, "Daily life")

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
                user_input=message.text,
                ai_feedback=ai_res.model_dump(),
                score=ai_res.score,
                xp_earned=xp_earned,
            )
        )
        await db.commit()

        reply_text = format_ai_reply(ai_res, xp_earned, user.xp, user.cefr_level, is_voice=False)

    await wait_msg.edit_text(reply_text)


@router.message(F.voice)
async def handle_voice(message: Message, bot: Bot):
    wait_msg = await message.answer("🎙 <i>Слухаю та аналізую твою вимову...</i>")

    # Завантажуємо голосове повідомлення (.ogg) прямо в пам'ять
    file_info = await bot.get_file(message.voice.file_id)
    file_io = await bot.download_file(file_info.file_path)
    audio_bytes = file_io.read()

    async with AsyncSessionLocal() as db:
        user = await get_or_create_tg_user(db, message.from_user)
        ai_res = await evaluate_voice_message(audio_bytes, "audio/ogg", user.cefr_level, "Daily life")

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

        reply_text = format_ai_reply(ai_res, xp_earned, user.xp, user.cefr_level, is_voice=True)

    await wait_msg.edit_text(reply_text)