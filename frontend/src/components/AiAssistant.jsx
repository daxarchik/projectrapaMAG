import { useState, useRef, useEffect } from "react";
import { Send } from "lucide-react";

function DogMascot({ status }) {
  return (
    <svg viewBox="0 0 100 100" className="w-20 h-20 drop-shadow-sm">
      {/* Вуха */}
      <path d="M16 32 Q8 16 26 16 Q32 22 28 36 Z" fill="#3b261c" stroke="#1f130d" strokeWidth="2.5" />
      <path d="M84 32 Q92 16 74 16 Q68 22 72 36 Z" fill="#3b261c" stroke="#1f130d" strokeWidth="2.5" />

      {/* Голова */}
      <ellipse cx="50" cy="50" rx="34" ry="32" fill="#4a3022" stroke="#1f130d" strokeWidth="2.5" />

      {/* Руда морда та щоки */}
      <ellipse cx="50" cy="60" rx="28" ry="20" fill="#d97236" />

      {/* Руді брівки */}
      <ellipse cx="38" cy="31" rx="6" ry="3.5" fill="#d97236" />
      <ellipse cx="62" cy="31" rx="6" ry="3.5" fill="#d97236" />

      {/* Очі */}
      <circle cx="38" cy="40" r="6" fill="#ffffff" stroke="#1f130d" strokeWidth="2" />
      <circle cx="62" cy="40" r="6" fill="#ffffff" stroke="#1f130d" strokeWidth="2" />
      <circle cx="39" cy="40" r="2.8" fill="#1f130d" />
      <circle cx="61" cy="40" r="2.8" fill="#1f130d" />
      <circle cx="40" cy="39" r="1" fill="#ffffff" />
      <circle cx="62" cy="39" r="1" fill="#ffffff" />

      {/* Широка усмішка */}
      <path
        d="M26 58 Q50 82 74 58 Q50 68 26 58 Z"
        fill="#7f1d1d"
        stroke="#1f130d"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />

      {/* Язик */}
      <path
        d="M46 66 Q56 84 65 73 Q67 66 56 64 Z"
        fill="#fb7185"
        stroke="#be123c"
        strokeWidth="2"
        className={status === "speaking" ? "animate-pulse" : ""}
      />

      {/* Великий ніс */}
      <ellipse cx="50" cy="52" rx="11" ry="7.5" fill="#27272a" stroke="#09090b" strokeWidth="2" />
      <ellipse cx="47" cy="50" rx="3" ry="1.8" fill="#52525b" />

      {/* Червоний нашийник із шипами */}
      <path d="M24 77 Q50 87 76 77 L74 84 Q50 93 26 84 Z" fill="#dc2626" stroke="#7f1d1d" strokeWidth="2" />
      <polygon points="34,82 37,89 40,83" fill="#e2e8f0" stroke="#475569" strokeWidth="1" />
      <polygon points="47,85 50,92 53,85" fill="#e2e8f0" stroke="#475569" strokeWidth="1" />
      <polygon points="60,83 63,89 66,82" fill="#e2e8f0" stroke="#475569" strokeWidth="1" />
    </svg>
  );
}

export default function AiAssistant({ apiUrl, tgUser, topic, onActivityComplete }) {
  const [messages, setMessages] = useState([
    {
      role: "ai",
      text: `Hi ${tgUser.first_name}! Let's practice "${topic}". Hold the icon above to speak, or type a message below!`,
    },
  ]);
  const [input, setInput] = useState("");
  const [status, setStatus] = useState("idle"); // "idle" | "recording" | "thinking" | "speaking"

  const mediaRecorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recordStartRef = useRef(0);
  const audioRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, status]);

  const startRecording = async () => {
    if (status === "thinking") return;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const durationMs = Date.now() - recordStartRef.current;

        if (durationMs < 1000) {
          setMessages((prev) => [
            ...prev,
            {
              role: "ai",
              text: "Запис занадто короткий 🎤 Затисни іконку та говори хоча б 1–2 секунди.",
            },
          ]);
          setStatus("idle");
          return;
        }

        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 1000) {
          setMessages((prev) => [
            ...prev,
            {
              role: "ai",
              text: "Запис занадто короткий 🎤 Спробуй сказати речення ще раз.",
            },
          ]);
          setStatus("idle");
          return;
        }
        await sendVoice(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setStatus("recording");
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "ai", text: "Немає доступу до мікрофона. Дозволь мікрофон у браузері або напиши текстом." },
      ]);
      setStatus("idle");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
      mediaRecorderRef.current.stop();
    }
  };

  const sendVoice = async (audioBlob) => {
    setStatus("thinking");
    const formData = new FormData();
    formData.append("audio", audioBlob, "voice.webm");
    formData.append("telegram_id", String(tgUser.id));
    formData.append("first_name", tgUser.first_name);
    formData.append("topic", topic);

    try {
      const res = await fetch(`${apiUrl}/chat/voice`, { method: "POST", body: formData });
      const data = await res.json();
      const ev = data.evaluation;

      setMessages((prev) => {
        const next = [...prev];
        if (ev.transcript) {
          next.push({ role: "user", text: `🎤 ${ev.transcript}` });
        }
        next.push({
          role: "ai",
          text: ev.ai_reply_en,
          feedback_uk: ev.feedback_uk || null,
          mistakes: ev.mistakes || [],
          xp: data.xp_earned || 0,
        });
        return next;
      });

      if (data.xp_earned > 0) {
        onActivityComplete?.();
      }

      if (data.audio_base64) {
        const audio = new Audio(`data:audio/mp3;base64,${data.audio_base64}`);
        audioRef.current = audio;
        setStatus("speaking");
        audio.onended = () => setStatus("idle");
        audio.onerror = () => setStatus("idle");
        await audio.play().catch(() => setStatus("idle"));
      } else {
        setStatus("idle");
      }
    } catch {
      setMessages((prev) => [...prev, { role: "ai", text: "Помилка з'єднання з сервером." }]);
      setStatus("idle");
    }
  };

  const sendText = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || status === "thinking") return;

    setInput("");
    setMessages((prev) => [...prev, { role: "user", text }]);
    setStatus("thinking");

    try {
      const res = await fetch(`${apiUrl}/chat/text`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegram_id: tgUser.id,
          first_name: tgUser.first_name,
          text,
          topic,
        }),
      });
      const data = await res.json();
      const ev = data.evaluation;

      setMessages((prev) => [
        ...prev,
        {
          role: "ai",
          text: ev.ai_reply_en,
          feedback_uk: ev.feedback_uk || null,
          mistakes: ev.mistakes || [],
          xp: data.xp_earned || 0,
        },
      ]);
      onActivityComplete?.();
    } catch {
      setMessages((prev) => [...prev, { role: "ai", text: "Помилка з'єднання з сервером." }]);
    } finally {
      setStatus("idle");
    }
  };

  const bgClass =
    status === "recording"
      ? "bg-rose-500"
      : status === "speaking"
      ? "bg-emerald-500"
      : "bg-lime-400";

  return (
    <div className={`h-full w-full flex flex-col px-4 pt-5 pb-20 transition-colors duration-300 ${bgClass}`}>
      {/* Верхня зона: песик-маскот + хвилі */}
      <div className="flex flex-col items-center justify-center py-3 shrink-0">
        <div className="relative flex items-center justify-center">
          {(status === "recording" || status === "speaking") && (
            <>
              <span className="absolute w-28 h-28 rounded-full border-4 border-white/60 animate-ping" />
              <span className="absolute w-36 h-36 rounded-full border-2 border-white/40 animate-pulse" />
            </>
          )}

          <button
            type="button"
            onPointerDown={startRecording}
            onPointerUp={stopRecording}
            onPointerLeave={stopRecording}
            onContextMenu={(e) => e.preventDefault()}
            className={`relative z-10 w-24 h-24 rounded-full border-4 border-emerald-950 flex items-center justify-center shadow-xl select-none touch-none transition-transform active:scale-95 overflow-hidden ${
              status === "recording"
                ? "bg-rose-600 scale-105"
                : status === "speaking"
                ? "bg-emerald-600 scale-105"
                : "bg-sky-500"
            }`}
          >
            <DogMascot status={status} />
          </button>
        </div>

        <p className="mt-2.5 text-xs font-extrabold text-emerald-950 bg-white/60 backdrop-blur px-3 py-1 rounded-full">
          {status === "recording"
            ? "🔴 Запис... Відпусти, щоб надіслати"
            : status === "speaking"
            ? "🔊 Асистент відповідає..."
            : status === "thinking"
            ? "⏳ Думає..."
            : `Затисни, щоб говорити • Тема: ${topic}`}
        </p>
      </div>

      {/* Вікно чату */}
      <div className="flex-1 bg-white rounded-3xl border-2 border-emerald-950 shadow-inner flex flex-col overflow-hidden min-h-0">
        <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
          {messages.map((m, idx) => (
            <div key={idx} className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}>
              <div
                className={`max-w-[85%] px-3.5 py-2 rounded-2xl text-sm font-medium ${
                  m.role === "user"
                    ? "bg-slate-700 text-white rounded-br-sm"
                    : "bg-slate-200 text-slate-900 rounded-bl-sm"
                }`}
              >
                <p>{m.text}</p>

                {m.feedback_uk && (
                  <p className="mt-2 pt-1.5 border-t border-slate-300 text-xs text-slate-700">
                    💡 {m.feedback_uk}
                  </p>
                )}

                {m.mistakes && m.mistakes.length > 0 && (
                  <div className="mt-2 bg-amber-50 border border-amber-200 rounded-xl p-2 text-xs text-slate-800 space-y-1">
                    <div className="font-bold text-amber-900">✏️ Робота над помилками:</div>
                    {m.mistakes.map((item, mIdx) => (
                      <div key={mIdx}>
                        • <span className="line-through text-rose-600">{item.original}</span> →{" "}
                        <span className="font-bold text-emerald-700">{item.correction}</span>
                        {item.explanation_uk && (
                          <div className="text-slate-600 italic pl-2">{item.explanation_uk}</div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {m.xp > 0 && (
                  <span className="block text-[10px] font-bold text-emerald-700 mt-1">+{m.xp} XP</span>
                )}
              </div>
            </div>
          ))}
          <div ref={chatEndRef} />
        </div>

        {/* Поле вводу тексту */}
        <form onSubmit={sendText} className="p-2 border-t border-slate-200 flex gap-2 bg-slate-50">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Напиши англійською..."
            className="flex-1 bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-600"
          />
          <button
            type="submit"
            disabled={!input.trim() || status === "thinking"}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white px-3.5 rounded-xl flex items-center justify-center transition"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}