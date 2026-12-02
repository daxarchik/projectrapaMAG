import { useState, useMemo } from "react";
import { X, Leaf, CheckCircle2, XCircle, RotateCcw } from "lucide-react";
import { playCorrect, playWrong, playVictory } from "../utils/sfx";

export default function LevelPlayer({ level, onClose, onComplete }) {
  const [index, setIndex] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [checked, setChecked] = useState(null);
  const [finished, setFinished] = useState(false);

  const [selectedChoice, setSelectedChoice] = useState(null);
  const [fillInput, setFillInput] = useState("");
  const [orderPicked, setOrderPicked] = useState([]);

  const q = level.questions[index];

  const shuffledWords = useMemo(() => {
    if (q?.type !== "order") return [];
    return [...q.words]
      .map((w, i) => ({ word: w, id: `${index}-${i}` }))
      .sort((a, b) => a.word.localeCompare(b.word));
  }, [index, q]);

  const checkAnswer = () => {
    if (checked) return;
    let isCorrect = false;

    if (q.type === "choice") {
      if (selectedChoice === null) return;
      isCorrect = selectedChoice === q.correct_index;
    } else if (q.type === "fill") {
      if (!fillInput.trim()) return;
      isCorrect = fillInput.trim().toLowerCase() === q.answer.trim().toLowerCase();
    } else if (q.type === "order") {
      if (orderPicked.length === 0) return;
      const userSentence = orderPicked.map((item) => item.word).join(" ");
      isCorrect = userSentence.trim().toLowerCase() === q.answer.trim().toLowerCase();
    }

    if (isCorrect) {
      playCorrect();
      setCorrectCount((c) => c + 1);
    } else {
      playWrong();
    }
    setChecked({ isCorrect, explanation: q.explanation_uk });
  };

  const handleNext = async () => {
    const isLast = index + 1 >= level.questions.length;
    if (isLast) {
      setFinished(true);
      if (correctCount >= 6) playVictory();
      await onComplete(level.id, correctCount);
      return;
    }
    setIndex((i) => i + 1);
    setChecked(null);
    setSelectedChoice(null);
    setFillInput("");
    setOrderPicked([]);
  };

  if (finished) {
    const passed = correctCount >= 6;
    return (
      <div className="min-h-screen max-w-md mx-auto bg-lime-400 flex flex-col items-center justify-center p-6 text-center shadow-2xl">
        <div className="bg-white rounded-3xl p-6 shadow-xl border-2 border-emerald-950/20 w-full max-w-sm space-y-4">
          <div className="text-5xl">{passed ? "🪵✨" : "🌳⚡"}</div>
          <h2 className="text-2xl font-extrabold text-emerald-950">
            {passed ? "Дерево зрубано!" : "Дерево надломлено"}
          </h2>
          <p className="text-sm text-slate-600">
            {passed
              ? "Чудова робота! Наступний рівень на галявині відкрито."
              : "Потрібно мінімум 6 правильних відповідей, щоб пройти рівень."}
          </p>
          <div className="inline-flex items-center gap-2 bg-emerald-100 text-emerald-800 font-extrabold text-lg px-4 py-2 rounded-2xl">
            <Leaf className="w-5 h-5 fill-emerald-600 text-emerald-600" />
            +{correctCount} / 10 листочків
          </div>
          <button
            onClick={onClose}
            className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3 rounded-2xl shadow active:scale-95 transition"
          >
            Повернутися на галявину
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-lime-400 text-slate-900 flex flex-col p-4 max-w-md mx-auto shadow-2xl">
      {/* Верхній прогрес-бар */}
      <div className="flex items-center gap-3 mb-6">
        <button onClick={onClose} className="p-2 rounded-xl bg-white shadow-sm text-slate-700">
          <X className="w-5 h-5" />
        </button>
        <div className="flex-1 h-3 bg-white/60 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-700 transition-all duration-300"
            style={{ width: `${((index + 1) / level.questions.length) * 100}%` }}
          />
        </div>
        <span className="text-xs font-extrabold text-emerald-950">
          {index + 1}/{level.questions.length}
        </span>
      </div>

      {/* Картка питання */}
      <div className="bg-white rounded-3xl p-5 shadow-md border-2 border-emerald-950/15 flex-1 flex flex-col">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 mb-2">
          Рівень {level.id}: {level.title}
        </span>
        <h3 className="text-lg font-bold text-slate-900 mb-5">{q.prompt}</h3>

        {q.type === "choice" && (
          <div className="space-y-2.5">
            {q.options.map((opt, idx) => {
              let style = "bg-slate-50 border-slate-200 text-slate-800";
              if (!checked && selectedChoice === idx) style = "bg-emerald-50 border-emerald-500 text-emerald-900";
              if (checked) {
                if (idx === q.correct_index) style = "bg-emerald-100 border-emerald-500 text-emerald-900";
                else if (selectedChoice === idx) style = "bg-rose-100 border-rose-500 text-rose-900";
              }
              return (
                <button
                  key={idx}
                  disabled={!!checked}
                  onClick={() => setSelectedChoice(idx)}
                  className={`w-full text-left p-3.5 rounded-2xl border-2 font-semibold transition flex justify-between items-center ${style}`}
                >
                  <span>{opt}</span>
                  {checked && idx === q.correct_index && <CheckCircle2 className="w-5 h-5 text-emerald-600" />}
                  {checked && selectedChoice === idx && idx !== q.correct_index && <XCircle className="w-5 h-5 text-rose-600" />}
                </button>
              );
            })}
          </div>
        )}

        {q.type === "fill" && (
          <div className="space-y-3">
            <input
              type="text"
              disabled={!!checked}
              value={fillInput}
              onChange={(e) => setFillInput(e.target.value)}
              placeholder="Введи відповідь англійською..."
              className="w-full p-3.5 rounded-2xl border-2 border-emerald-200 focus:border-emerald-500 focus:outline-none font-semibold text-base"
            />
            {checked && !checked.isCorrect && (
              <p className="text-sm font-semibold text-emerald-700">
                Правильна відповідь: <span className="underline">{q.answer}</span>
              </p>
            )}
          </div>
        )}

        {q.type === "order" && (
          <div className="space-y-4">
            <div className="min-h-[64px] p-3 rounded-2xl bg-emerald-50/70 border-2 border-dashed border-emerald-300 flex flex-wrap gap-2 items-center">
              {orderPicked.length === 0 && (
                <span className="text-xs text-slate-400">Натискай на слова нижче...</span>
              )}
              {orderPicked.map((item) => (
                <button
                  key={item.id}
                  disabled={!!checked}
                  onClick={() => setOrderPicked((prev) => prev.filter((x) => x.id !== item.id))}
                  className="bg-emerald-600 text-white px-3 py-1.5 rounded-xl text-sm font-bold shadow-sm"
                >
                  {item.word}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              {shuffledWords.map((item) => {
                const used = orderPicked.some((x) => x.id === item.id);
                return (
                  <button
                    key={item.id}
                    disabled={used || !!checked}
                    onClick={() => setOrderPicked((prev) => [...prev, item])}
                    className={`px-3 py-1.5 rounded-xl text-sm font-bold border-2 transition ${
                      used
                        ? "bg-slate-100 border-slate-200 text-slate-300"
                        : "bg-white border-emerald-300 text-emerald-900 active:scale-95"
                    }`}
                  >
                    {item.word}
                  </button>
                );
              })}
              {orderPicked.length > 0 && !checked && (
                <button
                  onClick={() => setOrderPicked([])}
                  className="px-2.5 py-1.5 rounded-xl text-xs font-semibold text-slate-500 flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Скинути
                </button>
              )}
            </div>

            {checked && !checked.isCorrect && (
              <p className="text-sm font-semibold text-emerald-700">
                Правильно: <span className="underline">{q.answer}</span>
              </p>
            )}
          </div>
        )}

        {checked && (
          <div
            className={`mt-5 p-3.5 rounded-2xl text-sm font-medium ${
              checked.isCorrect ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"
            }`}
          >
            <p className="font-bold mb-1">{checked.isCorrect ? "✅ Правильно!" : "❌ Не зовсім так"}</p>
            <p>{checked.explanation}</p>
          </div>
        )}

        <div className="mt-auto pt-6">
          {!checked ? (
            <button
              onClick={checkAnswer}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-3.5 rounded-2xl shadow-md active:scale-95 transition"
            >
              Перевірити
            </button>
          ) : (
            <button
              onClick={handleNext}
              className="w-full bg-amber-400 hover:bg-amber-300 text-amber-950 font-extrabold py-3.5 rounded-2xl shadow-md active:scale-95 transition"
            >
              {index + 1 >= level.questions.length ? "Завершити рівень" : "Далі →"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}