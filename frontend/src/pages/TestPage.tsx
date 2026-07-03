import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import type { Question } from '../types/question';

type TestSummary = { totalCount: number; correctCount: number; wrongCount: number; score: number; accuracy: number };
type QuestionTrace = { judged: boolean; correct: boolean };
type TestDetail = { question: Question; userAnswer: string[]; correctAnswer: string[]; isCorrect: boolean };

const COUNT_OPTIONS = [20, 50, 100];
const PREVIEW_PAGE_SIZE = 50;

function formatDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${minutes}:${seconds}`;
}

function normalizeQuestion(question: any): Question {
  return {
    ...question,
    options: Array.isArray(question.options) ? question.options : [],
    answer: Array.isArray(question.answer) ? question.answer : [],
  };
}

function sameAnswer(selected: string[], answer: string[]) {
  return JSON.stringify([...selected].sort()) === JSON.stringify([...answer].sort());
}

export default function TestPage() {
  const [count, setCount] = useState(100);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [trace, setTrace] = useState<Record<string, QuestionTrace>>({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [summary, setSummary] = useState<TestSummary | null>(null);
  const [details, setDetails] = useState<TestDetail[]>([]);
  const [error, setError] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [knowledgePoints, setKnowledgePoints] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedKnowledgePoint, setSelectedKnowledgePoint] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [singleRatio, setSingleRatio] = useState(50);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef(new Date().toISOString());

  const multipleRatio = 100 - singleRatio;
  const currentQuestion = questions[currentIndex];
  const currentSelected = currentQuestion ? (answers[currentQuestion.id] ?? []) : [];
  const currentTrace = currentQuestion ? trace[currentQuestion.id] : undefined;
  const totalPreviewPages = Math.max(1, Math.ceil(questions.length / PREVIEW_PAGE_SIZE));
  const previewQuestions = questions.slice((previewPage - 1) * PREVIEW_PAGE_SIZE, previewPage * PREVIEW_PAGE_SIZE);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set('count', String(count));
    params.set('singleRatio', String(singleRatio));
    params.set('multipleRatio', String(multipleRatio));
    if (selectedKnowledgePoint) params.set('knowledgePoint', selectedKnowledgePoint);
    if (selectedCategory) params.set('category', selectedCategory);
    return params.toString();
  }, [count, multipleRatio, selectedCategory, selectedKnowledgePoint, singleRatio]);

  const loadQuestions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/test/random?${query}`);
      setQuestions((res.data.questions ?? []).map(normalizeQuestion));
      setAnswers({});
      setTrace({});
      setCurrentIndex(0);
      setPreviewPage(1);
      setSubmitted(false);
      setSummary(null);
      setDetails([]);
      startedAtRef.current = new Date().toISOString();
      setElapsedMs(0);
    } catch (err) {
      console.error('???????', err);
      setError('??????????????????????');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = window.setInterval(() => setElapsedMs(Date.now() - new Date(startedAtRef.current).getTime()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    api.get('/questions/filters').then((res) => {
      setKnowledgePoints(res.data.knowledgePoints ?? []);
      setCategories(res.data.categories ?? []);
    }).catch(() => {
      setKnowledgePoints([]);
      setCategories([]);
    });
  }, []);

  useEffect(() => {
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const judge = (question: Question, selected: string[]) => {
    const correct = selected.length > 0 && sameAnswer(selected, question.answer);
    setTrace((prev) => ({ ...prev, [question.id]: { judged: true, correct } }));
  };

  const jumpToQuestion = (index: number) => {
    if (index < 0 || index >= questions.length) return;
    if (currentQuestion && currentSelected.length) judge(currentQuestion, currentSelected);
    setCurrentIndex(index);
  };

  const toggleOption = (question: Question, optionId: string) => {
    if (submitted) return;
    setAnswers((prev) => {
      const current = prev[question.id] ?? [];
      const next = question.type === 'single' ? [optionId] : current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId];
      return { ...prev, [question.id]: next };
    });
  };

  const submit = async () => {
    setSubmitting(true);
    if (currentQuestion) judge(currentQuestion, currentSelected);
    try {
      const res = await api.post('/test/submit', {
        startedAt: startedAtRef.current,
        answers: questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? [] })),
      });
      setSubmitted(true);
      setSummary(res.data.summary);
      setDetails((res.data.details ?? []).map((item: any) => ({ ...item, question: normalizeQuestion(item.question) })));
    } catch (err) {
      console.error('??????', err);
      setError('???????????????????');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="grid min-h-[60vh] place-items-center text-slate-300">???????...</div>
      </Layout>
    );
  }

  const wrongDetails = details.filter((item) => !item.isCorrect);

  return (
    <Layout>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-sm text-cyan-300">????</div>
            <h2 className="mt-1 text-3xl font-bold">????</h2>
            <div className="mt-1 text-sm text-slate-400">????{formatDuration(elapsedMs)}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={loadQuestions} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</button>
            <button disabled={!questions.length || submitting || submitted} onClick={submit} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50">
              {submitting ? '???...' : submitted ? '???' : '??'}
            </button>
            <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</Link>
          </div>
        </div>

        <div className="mb-6 grid gap-3 rounded-lg border border-white/10 bg-white/5 p-4 md:grid-cols-5">
          <Select label="??" value={String(count)} onChange={(value) => setCount(Number(value))} options={COUNT_OPTIONS.map((value) => [String(value), `${value} ?`])} />
          <Select label="??" value={selectedCategory} onChange={setSelectedCategory} options={[['', '????'], ...categories.map((item) => [item, item] as [string, string])]} />
          <Select label="???" value={selectedKnowledgePoint} onChange={setSelectedKnowledgePoint} options={[['', '?????'], ...knowledgePoints.map((item) => [item, item] as [string, string])]} />
          <label className="block text-sm text-slate-300 md:col-span-2">
            <span className="mb-1 block text-slate-400">?????{singleRatio}% / ?????{multipleRatio}%</span>
            <input className="w-full accent-cyan-400" type="range" min={0} max={100} value={singleRatio} onChange={(event) => setSingleRatio(Number(event.target.value))} />
          </label>
        </div>

        {error && <div className="mb-6 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
        {summary && (
          <div className="mb-6 grid gap-4 sm:grid-cols-4">
            <Metric label="???" value={summary.totalCount} />
            <Metric label="??" value={summary.correctCount} />
            <Metric label="??" value={summary.wrongCount} />
            <Metric label="??" value={`${summary.score} ?`} accent />
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="rounded-lg border border-white/10 bg-white/5 p-6">
            {currentQuestion && (
              <>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
                  <div>? {currentIndex + 1} / {questions.length} ? ? {currentQuestion.type === 'single' ? '??' : '??'} ? {currentQuestion.knowledgePoint ?? '??????'}</div>
                  {currentTrace?.judged && <div className={currentTrace.correct ? 'text-emerald-300' : 'text-rose-300'}>{currentTrace.correct ? '??' : '??'}</div>}
                </div>
                <div className="mb-5 whitespace-pre-wrap text-lg leading-8">{currentQuestion.stem}</div>
                <div className="grid gap-3">
                  {currentQuestion.options.map((opt) => {
                    const selected = currentSelected.includes(opt.id);
                    const correct = currentQuestion.answer.includes(opt.id);
                    const judged = Boolean(currentTrace?.judged || submitted);
                    const stateClass = judged && correct
                      ? 'border-emerald-400 bg-emerald-500/15'
                      : judged && selected
                        ? 'border-rose-400 bg-rose-500/15'
                        : selected
                          ? 'border-cyan-400 bg-cyan-500/15'
                          : 'border-white/10 bg-slate-950/40 hover:bg-white/5';
                    return (
                      <button key={opt.id} onClick={() => toggleOption(currentQuestion, opt.id)} className={`rounded-lg border px-4 py-3 text-left transition ${stateClass}`}>
                        <span className="mr-2 font-semibold text-cyan-300">{opt.id}</span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
                {(currentTrace?.judged || submitted) && (
                  <div className="mt-4 rounded-lg border border-white/10 bg-slate-950/50 p-4 text-sm text-slate-300">
                    ?????<span className="font-medium text-emerald-300">{currentQuestion.answer.join(', ')}</span>
                    <span className="mx-2 text-slate-500">/</span>
                    ?????<span className="font-medium text-cyan-300">{currentSelected.join(', ') || '???'}</span>
                  </div>
                )}
                <div className="mt-6 flex items-center justify-between gap-3">
                  <button onClick={() => jumpToQuestion(currentIndex - 1)} disabled={currentIndex === 0} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">???</button>
                  <button onClick={() => judge(currentQuestion, currentSelected)} disabled={submitted || currentSelected.length === 0} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">??</button>
                  <button onClick={() => jumpToQuestion(currentIndex + 1)} disabled={currentIndex >= questions.length - 1} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50">???</button>
                </div>
              </>
            )}
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between text-sm text-slate-400"><span>????</span><span>{previewPage} / {totalPreviewPages}</span></div>
            <select value={previewPage} onChange={(event) => setPreviewPage(Number(event.target.value))} className="mb-4 w-full rounded-lg bg-slate-900 px-4 py-2 text-sm outline-none ring-1 ring-white/10">
              {Array.from({ length: totalPreviewPages }, (_, i) => i + 1).map((page) => <option key={page} value={page}>{(page - 1) * PREVIEW_PAGE_SIZE + 1} - {Math.min(page * PREVIEW_PAGE_SIZE, questions.length)}</option>)}
            </select>
            <div className="grid grid-cols-5 gap-2">
              {previewQuestions.map((q, index) => {
                const globalIndex = (previewPage - 1) * PREVIEW_PAGE_SIZE + index;
                const item = trace[q.id];
                const selected = answers[q.id] ?? [];
                const status = globalIndex === currentIndex ? 'current' : item?.judged ? (item.correct ? 'correct' : 'wrong') : selected.length > 0 ? 'selected' : 'unanswered';
                const statusClass = status === 'current' ? 'bg-cyan-500 text-slate-950' : status === 'correct' ? 'bg-emerald-600 text-white' : status === 'wrong' ? 'bg-rose-600 text-white' : status === 'selected' ? 'bg-amber-400 text-slate-950' : 'bg-slate-900 text-slate-400 ring-1 ring-slate-700';
                return <button key={q.id} onClick={() => jumpToQuestion(globalIndex)} className={`rounded-md py-2 text-sm font-semibold ${statusClass}`}>{globalIndex + 1}</button>;
              })}
            </div>
          </div>
        </div>

        {submitted && wrongDetails.length > 0 && (
          <div className="mt-6 rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="mb-4 text-lg font-semibold">????</div>
            <div className="space-y-3">
              {wrongDetails.map((item) => (
                <div key={item.question.id} className="rounded-lg border border-white/10 bg-slate-950/50 p-4">
                  <div className="font-medium">{item.question.id} ? {item.question.stem}</div>
                  <div className="mt-2 text-sm text-slate-300">?????<span className="text-emerald-300">{item.correctAnswer.join(', ')}</span> / ?????<span className="text-cyan-300">{item.userAnswer.join(', ') || '???'}</span></div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </Layout>
  );
}

function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: [string, string][] }) {
  return (
    <label className="block text-sm text-slate-300">
      <span className="mb-1 block text-slate-400">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className="w-full rounded-lg bg-slate-900 px-3 py-2 outline-none ring-1 ring-white/10 focus:ring-cyan-400">
        {options.map(([optionValue, text]) => <option key={`${label}-${optionValue}`} value={optionValue}>{text}</option>)}
      </select>
    </label>
  );
}

function Metric({ label, value, accent = false }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-4">
      <div className="text-sm text-slate-400">{label}</div>
      <div className={`mt-2 text-2xl font-bold ${accent ? 'text-amber-300' : 'text-cyan-300'}`}>{value}</div>
    </div>
  );
}
