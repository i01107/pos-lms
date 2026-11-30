import React, { useEffect, useState } from 'react';
import { BarChart3, ChevronLeft } from 'lucide-react';

// Stage rules: <50 red | 50-75 amber | >75 and <100 lime | 100 emerald
const STAGES = {
  red: {
    label: 'Baru mulai', icon: '🌱', hint: 'Ayo lanjut! Jawab lebih banyak tantangan untuk naik level.',
    stroke: '#ef4444', text: '#b91c1c', bg: '#fef2f2', bar: '#f87171', tab: '#dc2626',
  },
  amber: {
    label: 'Setengah jalan', icon: '🔥', hint: 'Bagus! Kamu sudah melewati separuh tantangan.',
    stroke: '#f59e0b', text: '#b45309', bg: '#fffbeb', bar: '#fbbf24', tab: '#d97706',
  },
  lime: {
    label: 'Hampir selesai', icon: '🚀', hint: 'Sedikit lagi! Tinggal beberapa tantangan.',
    stroke: '#84cc16', text: '#4d7c0f', bg: '#f7fee7', bar: '#a3e635', tab: '#65a30d',
  },
  emerald: {
    label: 'Selesai!', icon: '🏆', hint: 'Luar biasa! Semua tantangan sudah kamu jawab.',
    stroke: '#10b981', text: '#047857', bg: '#ecfdf5', bar: '#10b981', tab: '#059669',
  },
};

const stageOf = (pct) => {
  if (pct >= 100) return 'emerald';
  if (pct > 75) return 'lime';
  if (pct >= 50) return 'amber';
  return 'red';
};

// Counts challenge items: 1 per abcd_challenge, 1 per essay question (answered once its answer is shown).
const getChallengeStats = (lessons) => {
  let total = 0;
  let done = 0;
  lessons.forEach((lesson) => {
    const state = lesson.learnerState ?? {};
    if (lesson.type === 'abcd_challenge') {
      total += 1;
      if (state.quizSubmitted === true) done += 1;
    } else if (lesson.type === 'essay_challenge' && Array.isArray(lesson.questions)) {
      lesson.questions.forEach((_, index) => {
        total += 1;
        if (state.questionResponses?.[index]?.answerShown === true) done += 1;
      });
    }
  });
  return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
};

const Ring = ({ size, radius, strokeWidth, pct, color, track }) => {
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
      <circle cx={center} cy={center} r={radius} fill="none" stroke={track} strokeWidth={strokeWidth} />
      <circle
        cx={center}
        cy={center}
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeDasharray={circumference}
        strokeDashoffset={circumference * (1 - pct / 100)}
        style={{ transition: 'stroke-dashoffset 600ms ease, stroke 400ms ease' }}
      />
    </svg>
  );
};

const StatCard = ({ title, value, sub }) => (
  <div className="rounded-xl border border-slate-200 p-3">
    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
    <p className="text-lg font-black text-slate-900 tabular-nums">{value}</p>
    <p className="text-[10px] text-slate-500">{sub}</p>
  </div>
);

export default function ProgressDrawer({ modules }) {
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isOpen]);

  const lessons = modules.flatMap((module) => module.lessons);
  const overall = getChallengeStats(lessons);
  const stage = STAGES[stageOf(overall.pct)];

  const abcdLessons = lessons.filter((lesson) => lesson.type === 'abcd_challenge');
  const abcdDone = abcdLessons.filter((lesson) => lesson.learnerState?.quizSubmitted === true);
  const abcdCorrect = abcdDone.filter(
    (lesson) => lesson.learnerState?.selectedOption === lesson.quiz?.correctIndex,
  );
  const essayStats = getChallengeStats(lessons.filter((lesson) => lesson.type === 'essay_challenge'));
  const theoryLessons = lessons.filter((lesson) => lesson.type === 'lesson');
  const theoryDone = theoryLessons.filter((lesson) => lesson.completed);

  // Only show stat cards for content types the course actually has.
  const cards = [];
  if (abcdLessons.length) {
    cards.push(<StatCard key="abcd" title="Pilihan Ganda" value={`${abcdDone.length}/${abcdLessons.length}`} sub={`${abcdCorrect.length} benar`} />);
  }
  if (essayStats.total) {
    cards.push(<StatCard key="essay" title="Esai" value={`${essayStats.done}/${essayStats.total}`} sub="soal terjawab" />);
  }
  if (theoryLessons.length) {
    cards.push(<StatCard key="lesson" title="Materi" value={`${theoryDone.length}/${theoryLessons.length}`} sub="selesai dibaca" />);
  }

  return (
    <>
      <div
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-40 bg-slate-950/30 transition-opacity duration-300 ${
          isOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Drawer and tab move together as one unit */}
      <div
        className={`fixed right-0 top-1/2 z-50 w-[min(400px,calc(100vw-56px))] -translate-y-1/2 transition-transform duration-300 ease-out ${
          isOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-expanded={isOpen}
          aria-controls="progress-drawer"
          aria-label={isOpen ? 'Tutup laporan progres' : 'Buka laporan progres'}
          style={{ backgroundColor: stage.tab }}
          className="absolute right-full top-1/2 flex w-11 -translate-y-1/2 flex-col items-center gap-2 rounded-l-xl py-4 text-white shadow-lg transition-colors focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-offset-2"
        >
          <BarChart3 className="h-5 w-5" />
          <ChevronLeft className={`h-4 w-4 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </button>

        <aside
          id="progress-drawer"
          role="dialog"
          aria-labelledby="progress-drawer-title"
          className="max-h-[calc(100vh-6rem)] overflow-y-auto rounded-l-2xl border border-r-0 border-slate-200 bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h2 id="progress-drawer-title" className="text-base font-bold text-slate-900">Laporan Progres</h2>
            <span className="text-[11px] text-slate-400">tantangan terjawab</span>
          </div>

          <div className="space-y-6 px-5 py-5">
            <section className="flex items-center gap-5 rounded-2xl p-5" style={{ backgroundColor: stage.bg }}>
              <div className="relative shrink-0">
                <Ring size={112} radius={48} strokeWidth={10} pct={overall.pct} color={stage.stroke} track="rgba(255,255,255,0.7)" />
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-black tabular-nums" style={{ color: stage.text }}>{overall.pct}%</span>
                  <span className="text-[10px] font-semibold text-slate-500">terjawab</span>
                </div>
              </div>
              <div className="min-w-0">
                <div className="mb-1 flex items-center gap-2">
                  <span className="text-xl">{stage.icon}</span>
                  <span className="text-lg font-bold" style={{ color: stage.text }}>{stage.label}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{stage.hint}</p>
              </div>
            </section>

            <section>
              <div className="flex h-2 overflow-hidden rounded-full">
                <div className="bg-red-400" style={{ width: '50%' }} />
                <div className="bg-amber-400" style={{ width: '25%' }} />
                <div className="bg-lime-400" style={{ width: '24%' }} />
                <div className="bg-emerald-500" style={{ width: '1%' }} />
              </div>
              <div className="relative mt-1 h-4">
                <div
                  className="absolute -top-4 h-4 w-0.5 bg-slate-900 transition-all duration-500"
                  style={{ left: `calc(${overall.pct}% - 1px)` }}
                />
              </div>
              <div className="relative -mt-2 h-3 text-[10px] text-slate-400">
                <span className="absolute left-0">0%</span>
                <span className="absolute left-1/2 -translate-x-1/2">50%</span>
                <span className="absolute left-3/4 -translate-x-1/2">75%</span>
                <span className="absolute right-0">100%</span>
              </div>
            </section>

            {cards.length > 0 && (
              <section className="grid gap-2" style={{ gridTemplateColumns: `repeat(${cards.length}, minmax(0, 1fr))` }}>
                {cards}
              </section>
            )}

            <section>
              <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Per Modul</h3>
              <div className="space-y-3">
                {modules.map((module) => {
                  const stats = getChallengeStats(module.lessons);
                  if (!stats.total) {
                    return (
                      <div key={module.id} className="flex justify-between text-xs">
                        <span className="truncate pr-2 font-semibold text-slate-700">{module.title}</span>
                        <span className="text-slate-400">—</span>
                      </div>
                    );
                  }
                  const moduleStage = STAGES[stageOf(stats.pct)];
                  return (
                    <div key={module.id}>
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="truncate pr-2 font-semibold text-slate-700">{module.title}</span>
                        <span className="font-bold tabular-nums" style={{ color: moduleStage.text }}>{stats.done}/{stats.total}</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${stats.pct}%`, backgroundColor: moduleStage.bar }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </aside>
      </div>
    </>
  );
}
