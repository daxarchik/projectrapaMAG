import math
from datetime import datetime


def logit_to_cefr(theta: float) -> str:
    """Переводить середній логіт компетентності у рівень CEFR (A1–C2)."""
    if theta < -2.0:
        return "A1"
    elif theta < -1.0:
        return "A2"
    elif theta < 0.0:
        return "B1"
    elif theta < 1.0:
        return "B2"
    elif theta < 2.0:
        return "C1"
    return "C2"


def target_difficulty(theta: float, cefr_level: str) -> float:
    """Обчислює цільову складність за правилом 75-85% (Wilson et al.)."""
    # Для A1-A2 ціль 85% (delta = 1.73), для B1-B2 — 80% (1.39), для C1-C2 — 75% (1.10)
    delta_map = {"A1": 1.73, "A2": 1.73, "B1": 1.39, "B2": 1.39, "C1": 1.10, "C2": 1.10}
    delta = delta_map.get(cefr_level, 1.39)
    return round(theta - delta, 2)


def update_elo(
    theta: float,
    difficulty: float,
    score: float,
    n_interactions: int,
    kappa: float = 1.0,
    guess_param: float = 0.0,
) -> float:
    """Онлайн-оновлення рівня компетентності (Освітній Elo з функцією невизначеності)."""
    p_elo = guess_param + (1.0 - guess_param) / (1.0 + math.exp(-(theta - difficulty)))
    uncertainty = 1.0 / (1.0 + 0.05 * n_interactions)
    new_theta = theta + kappa * uncertainty * (score - p_elo)
    return round(max(-3.0, min(3.0, new_theta)), 4)


def update_hlr_half_life(
    current_half_life: float,
    is_correct: bool,
    last_practiced_at: datetime,
) -> float:
    """Оновлює період напіврозпаду пам'яті (у добах) за моделлю HLR."""
    delta_days = max(0.01, (datetime.utcnow() - last_practiced_at).total_seconds() / 86400.0)
    recall_prob = 2.0 ** (-delta_days / max(0.1, current_half_life))

    if is_correct:
        # Успішне пригадування збільшує стабільність пам'яті
        new_h = current_half_life * (1.5 + (1.0 - recall_prob))
    else:
        # Помилка різко зменшує період напіврозпаду
        new_h = max(0.5, current_half_life * 0.5)

    return round(min(180.0, new_h), 2)