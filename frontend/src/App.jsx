import { useState, useEffect } from "react";
import { Flame, Leaf, Home, User, Bot } from "lucide-react";
import ForestMap from "./components/ForestMap";
import LevelPlayer from "./components/LevelPlayer";
import AiAssistant from "./components/AiAssistant";

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8001/api";

const logitToPercent = (val) => Math.max(5, Math.min(100, Math.round(((val + 3) / 6) * 100)));

export default function App() {
  const [activeTab, setActiveTab] = useState("map");
  const [tgUser, setTgUser] = useState({ id: 12345, first_name: "Alex" });

  const [profile, setProfile] = useState(null);
  const [levelsData, setLevelsData] = useState(null);
  const [activeLevel, setActiveLevel] = useState(null);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      if (tg.initDataUnsafe?.user) {
        setTgUser({
          id: tg.initDataUnsafe.user.id,
          first_name: tg.initDataUnsafe.user.username || tg.initDataUnsafe.user.first_name || "Learner",
        });
      }
    }
  }, []);

  const loadAllData = async (userId = tgUser.id) => {
    try {
      const [profRes, lvlRes] = await Promise.all([
        fetch(`${API_URL}/profile/${userId}`),
        fetch(`${API_URL}/levels/${userId}`),
      ]);
      setProfile(await profRes.json());
      setLevelsData(await lvlRes.json());
    } catch (err) {
      console.error("Помилка завантаження даних:", err);
    }
  };

  useEffect(() => {
    loadAllData(tgUser.id);
  }, [tgUser.id]);

  const openLevel = async (levelId) => {
    try {
      const res = await fetch(`${API_URL}/level/${levelId}`);
      const data = await res.json();
      setActiveLevel(data);
    } catch (err) {
      console.error("Помилка відкриття рівня:", err);
    }
  };

  const handleLevelComplete = async (levelId, correctCount) => {
    try {
      await fetch(`${API_URL}/levels/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          telegram_id: tgUser.id,
          first_name: tgUser.first_name,
          level_id: levelId,
          correct_count: correctCount,
        }),
      });
      await loadAllData(tgUser.id);
    } catch (err) {
      console.error("Помилка збереження рівня:", err);
    }
  };

  if (activeLevel) {
    return (
      <LevelPlayer
        level={activeLevel}
        onClose={() => setActiveLevel(null)}
        onComplete={handleLevelComplete}
      />
    );
  }

  return (
    <div className="h-[100dvh] w-full max-w-md mx-auto bg-lime-400 text-slate-900 flex flex-col font-sans relative overflow-hidden shadow-2xl">
      <main className="flex-1 h-full overflow-y-auto relative">
        {activeTab === "map" && (
          <ForestMap levelsData={levelsData} onSelectLevel={openLevel} />
        )}

        {activeTab === "ai" && (
          <AiAssistant
            apiUrl={API_URL}
            tgUser={tgUser}
            topic={profile?.current_topic || "Present Simple"}
            onActivityComplete={() => loadAllData(tgUser.id)}
          />
        )}

        {activeTab === "profile" && (
          <div className="p-5 pb-24 space-y-4">
            <div className="bg-white rounded-3xl p-5 shadow-sm border-2 border-emerald-950/15 space-y-3">
              <div className="border-b border-emerald-100 pb-3">
                <p className="text-xs font-semibold text-emerald-600 uppercase">Гравець</p>
                <h2 className="text-2xl font-extrabold text-slate-900">
                  {profile?.first_name || tgUser.first_name}
                </h2>
              </div>

              <div className="border-b border-emerald-100 pb-3 flex justify-between items-center">
                <span className="text-sm font-semibold text-slate-600">Рівень англійської</span>
                <span className="bg-emerald-600 text-white font-extrabold px-3 py-1 rounded-xl text-sm">
                  {profile?.cefr_level || "A1"}
                </span>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500">Поточна тема на мапі</p>
                <p className="text-base font-bold text-emerald-900">
                  {profile?.current_topic || "Present Simple"}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="bg-white rounded-2xl p-4 shadow-sm border-2 border-emerald-950/15 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
                  <Leaf className="w-6 h-6 text-emerald-600 fill-emerald-500" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 font-semibold">Листочки</p>
                  <p className="text-xl font-extrabold text-emerald-950">{profile?.total_leaves ?? 0}</p>
                </div>
              </div>

              <div className="bg-white rounded-2xl p-4 shadow-sm border-2 border-emerald-950/15 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center">
                  <Flame className="w-6 h-6 text-orange-500 fill-orange-400" />
                </div>
                <div>
                  <p className="text-xs text-slate-500 font-semibold">Серія днів</p>
                  <p className="text-xl font-extrabold text-orange-950">{profile?.streak_days ?? 0}</p>
                </div>
              </div>
            </div>

            <div className="bg-white rounded-3xl p-5 shadow-sm border-2 border-emerald-950/15 space-y-3.5">
              <h3 className="font-extrabold text-slate-800 text-sm">Навички (Elo)</h3>
              {[
                { key: "lex", label: "Лексика", color: "bg-sky-500" },
                { key: "gram", label: "Граматика", color: "bg-violet-500" },
                { key: "write", label: "Письмо", color: "bg-emerald-500" },
                { key: "speak", label: "Говоріння", color: "bg-amber-500" },
              ].map((skill) => {
                const pct = logitToPercent(profile?.skills?.[skill.key] ?? -1.5);
                return (
                  <div key={skill.key}>
                    <div className="flex justify-between text-xs font-bold mb-1">
                      <span className="text-slate-700">{skill.label}</span>
                      <span className="text-slate-500">{pct}%</span>
                    </div>
                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                      <div className={`h-full ${skill.color} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </main>

      <nav className="absolute bottom-0 left-0 right-0 flex items-end z-30 pointer-events-none">
        {[
          { id: "ai", label: "AI", icon: Bot },
          { id: "map", label: "Мапа", icon: Home },
          { id: "profile", label: "Профіль", icon: User },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`pointer-events-auto flex-1 flex flex-col items-center justify-center rounded-t-2xl border-t-2 border-x font-extrabold transition-all duration-200 ${
                isActive
                  ? "h-16 bg-amber-400 border-amber-700 text-amber-950 shadow-inner z-10"
                  : "h-13 bg-amber-100 border-amber-400 text-amber-900/75 hover:bg-amber-200"
              }`}
            >
              <Icon className={isActive ? "w-6 h-6" : "w-5 h-5"} />
              <span className="text-[11px] mt-0.5">{tab.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}