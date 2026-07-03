import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import type { Question } from '../types/question';

type WrongStatus = 'all' | 'unmastered' | 'reviewing' | 'mastered';
type WrongItem = {
  id: string;
  wrongCount: number;
  reviewCount: number;
  status: Exclude<WrongStatus, 'all'>;
  nextReviewAt?: string | null;
  question: Question;
};
type QuestionTrace = { judged: boolean; correct: boolean };

const PREVIEW_PAGE_SIZE = 50;
const statusLabels: Record<WrongStatus, string> = {
  all: '??',
  unmastered: '???',
  reviewing: '???',
  mastered: '???',
};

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

export default function WrongQuestionsPage() {
  const [items, setItems] = useState<WrongItem[]>([]);
  const [status, setStatus] = useState<WrongStatus>('all');
  const [dueOnly, setDueOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [trace, setTrace] = useState<Record<string, QuestionTrace>>({});
  const [submitted, setSubmitted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);

  const loadItems = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (status !== 'all') params.set('status', status);
      if (dueOnly) params.set('due', 'true');
      const res = await api.get(`/wrong-questions?${params.toString()}`);
      setItems((res.data ?? []).map((item: any) => ({ ...item, question: normalizeQuestion(item.question) })));
      setAnswers({});
      setTrace({});
      setCurrentIndex(0);
      setPreviewPage(1);
      setSubmitted(false);
    } catch (err) {
      console.error('???????', err);
      setError('??????????????????????');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, dueOnly]);

  const questions = items.map((item) => item.question);
  const currentQuestion = questions[currentIndex];
  const currentItem = items[currentIndex];
  const currentSelected = currentQuestion ? (answers[currentQuestion.id] ?? []) : [];
  const currentTrace = currentQuestion ? trace[currentQuestion.id] : undefined;
  const totalPreviewPages = Math.max(1, Math.ceil(questions.length / PREVIEW_PAGE_SIZE));
  const previewQuestions = questions.slice((previewPage - 1) * PREVIEW_PAGE_SIZE, previewPage * PREVIEW_PAGE_SIZE);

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

  const updateStatus = async (id: string, nextStatus: Exclude<WrongStatus, 'all'>) => {
    try {
      await api.patch(`/wrong-questions/${id}/status`, { status: nextStatus });
      await loadItems();
    } catch (err) {
      console.error('????????', err);
      setError('???????????????');
    }
  };

  const removeWrongItem = async (id: string) => {
    try {
      await api.delete(`/wrong-questions/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error('??????', err);
      setError('?????????????');
    }
  };

  const submit = async () => {
    if (currentQuestion) judge(currentQuestion, currentSelected);
    try {
      const payload = questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? [] }));
      await api.post('/practice/submit', { mode: 'wrong', answers: payload });
      setSubmitted(true);
      await loadItems();
    } catch (err) {
      console.error('????????', err);
      setError('???????????????');
    }
  };

  return (
    <Layout>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-sm text-cyan-300">???</div>
            <h2 className="mt-1 text-3xl font-bold">??????</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={submit} disabled={!items.length || submitted} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50">????</button>
            <Link to="/practice" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">???</Link>
            <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</Link>
          </div>
        </div>

        <div className="mb-6 flex flex-wrap items-center gap-2 rounded-lg border border-white/10 bg-white/5 p-4">
          {(['all', 'unmastered', 'reviewing', 'mastered'] as WrongStatus[]).map((item) => (
            <button key={item} onClick={() => setStatus(item)} className={`rounded-lg px-3 py-2 text-sm ${status === item ? 'bg-cyan-500 text-slate-950' : 'bg-slate-900 text-slate-300 hover:bg-white/10'}`}>
              {statusLabels[item]}
            </button>
          ))}
          <label className="ml-auto flex items-center gap-2 text-sm text-slate-300">
            <input type="checkbox" checked={dueOnly} onChange={(event) => setDueOnly(event.target.checked)} />
            ?????
          </label>
        </div>

        {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
        {loading ? (
          <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center text-slate-300">???...</div>
        ) : items.length === 0 ? (
          <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center text-slate-300">????????????</div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="rounded-lg border border-white/10 bg-white/5 p-6">
              {currentQuestion && currentItem && (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
                    <div>?? {currentIndex + 1} / {questions.length} ? {currentQuestion.type === 'single' ? '??' : '??'} ? {statusLabels[currentItem.status]}</div>
                    <div>? {currentItem.wrongCount} ? / ?? {currentItem.reviewCount} ?</div>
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
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <button onClick={() => jumpToQuestion(currentIndex - 1)} disabled={currentIndex === 0} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">???</button>
                    <button onClick={() => judge(currentQuestion, currentSelected)} disabled={submitted || currentSelected.length === 0} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">??</button>
                    <button onClick={() => jumpToQuestion(currentIndex + 1)} disabled={currentIndex >= questions.length - 1} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50">???</button>
                  </div>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => updateStatus(currentItem.id, 'mastered')} className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">?????</button>
                    <button onClick={() => updateStatus(currentItem.id, 'reviewing')} className="rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-2 text-sm text-cyan-200">????</button>
                    <button onClick={() => removeWrongItem(currentItem.id)} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">????</button>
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
                  const previewStatus = globalIndex === currentIndex ? 'current' : item?.judged ? (item.correct ? 'correct' : 'wrong') : selected.length > 0 ? 'selected' : 'unanswered';
                  const statusClass = previewStatus === 'current' ? 'bg-cyan-500 text-slate-950' : previewStatus === 'correct' ? 'bg-emerald-600 text-white' : previewStatus === 'wrong' ? 'bg-rose-600 text-white' : previewStatus === 'selected' ? 'bg-amber-400 text-slate-950' : 'bg-slate-900 text-slate-400 ring-1 ring-slate-700';
                  return <button key={q.id} onClick={() => jumpToQuestion(globalIndex)} className={`rounded-md py-2 text-sm font-semibold ${statusClass}`}>{globalIndex + 1}</button>;
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    </Layout>
  );
}
