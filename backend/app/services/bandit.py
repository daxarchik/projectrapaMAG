import math
from datetime import datetime

# Відображення гейміфікаційних механік на домінантні типи Hexad
MECHANICS = {
    "cefr_boss_challenge": {"label": "Бос-челендж на підвищення CEFR", "hexad": "achiever"},
    "free_ai_roleplay": {"label": "Вільний рольовий діалог із ШІ", "hexad": "free_spirit"},
    "streak_quest": {"label": "Квест на збереження серії + подвійний XP", "hexad": "player"},
    "debate_mode": {"label": "Дебати з ШІ (знайди аргумент)", "hexad": "disruptor"},
    "helper_scenario": {"label": "Сценарій допомоги туристу", "hexad": "philanthropist"},
}


def select_best_mechanic(hexad_profile: dict, bandit_records: list) -> dict:
    """Обирає оптимальну механіку (Contextual Recovering Bandit)."""
    now = datetime.utcnow()
    records_map = {rec.mechanic_key: rec for rec in bandit_records}
    tau_rec = 3.0  # Константа відновлення втоми (3 доби)

    best_key = None
    best_score = -1e9

    for key, meta in MECHANICS.items():
        base_affinity = hexad_profile.get(meta["hexad"], 0.17)
        rec = records_map.get(key)

        if rec and rec.last_shown_at:
            days_since = (now - rec.last_shown_at).total_seconds() / 86400.0
            fatigue_penalty = math.exp(-days_since / tau_rec) * 0.5
            exploration_bonus = 0.2 / math.sqrt(1 + rec.times_shown)
        else:
            fatigue_penalty = 0.0
            exploration_bonus = 0.25  # Заохочення для ще не показаних механік

        ucb_score = base_affinity + exploration_bonus - fatigue_penalty
        if ucb_score > best_score:
            best_score = ucb_score
            best_key = key

    return {
        "mechanic_key": best_key,
        "label": MECHANICS[best_key]["label"],
        "score": round(best_score, 3),
    }