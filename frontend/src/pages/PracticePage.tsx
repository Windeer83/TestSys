import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import type { Question } from '../types/question';

type PracticeSummary = { correctCount: number; wrongCount: number; totalCount: number };
type QuestionTrace = { judged: boolean; correct: boolean };
type PracticeMode = 'random' | 'wrong' | 'review';

const COUNT_OPTIONS = [10, 20, 50, 100];
const PREVIEW_PAGE_SIZE = 50;
const DRAFT_KEY = 'practice_draft:v2';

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

export default function PracticePage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [trace, setTrace] = useState<Record<string, QuestionTrace>>({});
  const [loading, setLoading] = useState(true);
  const [submitted, setSubmitted] = useState(false);
  const [result, setResult] = useState<PracticeSummary | null>(null);
  const [error, setError] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [count, setCount] = useState(20);
  const [type, setType] = useState('all');
  const [mode, setMode] = useState<PracticeMode>('random');
  const [knowledgePoints, setKnowledgePoints] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedKnowledgePoint, setSelectedKnowledgePoint] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const startedAtRef = useRef(new Date().toISOString());

  const currentQuestion = questions[currentIndex];
  const currentSelected = currentQuestion ? (answers[currentQuestion.id] ?? []) : [];
  const currentTrace = currentQuestion ? trace[currentQuestion.id] : undefined;
  const totalPreviewPages = Math.max(1, Math.ceil(questions.length / PREVIEW_PAGE_SIZE));
  const previewQuestions = questions.slice((previewPage - 1) * PREVIEW_PAGE_SIZE, previewPage * PREVIEW_PAGE_SIZE);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    params.set('count', String(count));
    params.set('mode', mode);
    if (type !== 'all') params.set('type', type);
    if (selectedKnowledgePoint) params.set('knowledgePoint', selectedKnowledgePoint);
    if (selectedCategory) params.set('category', selectedCategory);
    return params.toString();
  }, [count, mode, selectedKnowledgePoint, selectedCategory, type]);

  const loadQuestions = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get(`/practice/random?${query}`);
      setQuestions((res.data.questions ?? []).map(normalizeQuestion));
      setAnswers({});
      setTrace({});
      setCurrentIndex(0);
      setPreviewPage(1);
      setSubmitted(false);
      setResult(null);
      startedAtRef.current = new Date().toISOString();
      setElapsedMs(0);
      localStorage.removeItem(DRAFT_KEY);
    } catch (err) {
      console.error('题目加载失败', err);
      setError('题目加载失败，请检查后端服务和数据库连接。');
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
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw);
        setQuestions((draft.questions ?? []).map(normalizeQuestion));
        setAnswers(draft.answers ?? {});
        setTrace(draft.trace ?? {});
        setCurrentIndex(draft.currentIndex ?? 0);
        setCount(draft.count ?? 20);
        setType(draft.type ?? 'all');
        setMode(draft.mode ?? 'random');
        setSelectedKnowledgePoint(draft.selectedKnowledgePoint ?? '');
        setSelectedCategory(draft.selectedCategory ?? '');
        startedAtRef.current = draft.startedAt ?? new Date().toISOString();
        setLoading(false);
        return;
      }
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!questions.length || submitted) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({
        questions,
        answers,
        trace,
        currentIndex,
        count,
        type,
        mode,
        selectedKnowledgePoint,
        selectedCategory,
        startedAt: startedAtRef.current,
      }));
    } catch {
      // ignore
    }
  }, [answers, count, currentIndex, mode, questions, selectedCategory, selectedKnowledgePoint, submitted, trace, type]);

  const judge = (question: Question, selected: string[]) => {
    const correct = selected.length > 0 && sameAnswer(selected, question.answer);
    setTrace((prev) => ({ ...prev, [question.id]: { judged: true, correct } }));
    return correct;
  };

  const toggleOption = (question: Question, optionId: string) => {
    if (submitted) return;
    setAnswers((prev) => {
      const current = prev[question.id] ?? [];
      const next = question.type === 'single'
        ? [optionId]
        : current.includes(optionId)
          ? current.filter((id) => id !== optionId)
          : [...current, optionId];
      return { ...prev, [question.id]: next };
    });
  };

  const jumpToQuestion = (index: number) => {
    if (index < 0 || index >= questions.length) return;
    if (currentQuestion && currentSelected.length) judge(currentQuestion, currentSelected);
    setCurrentIndex(index);
  };

  const submit = async () => {
    if (currentQuestion) judge(currentQuestion, currentSelected);
    try {
      const res = await api.post('/practice/submit', {
        mode,
        startedAt: startedAtRef.current,
        answers: questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? [] })),
      });
      setSubmitted(true);
      setResult(res.data.summary);
      localStorage.removeItem(DRAFT_KEY);
    } catch (err) {
      console.error('提交答案失败', err);
      setError('提交失败，请检查后端服务和数据库连接。');
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="grid min-h-[60vh] place-items-center text-slate-300">正在加载题目...</div>
      </Layout>
    );
  }

  return (
    <Layout>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-sm text-cyan-300">练习模式</div>
            <h2 className="mt-1 text-3xl font-bold">开始刷题</h2>
            <div className="mt-1 text-sm text-slate-400">已用时：{formatDuration(elapsedMs)}</div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={loadQuestions} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">重新抽题</button>
            <button disabled={!questions.length || submitted} onClick={submit} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50">
              {submitted ? '已提交' : '提交练习'}
            </button>
            <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link>
          </div>
        </div>

        <div className="mb-6 grid gap-3 rounded-lg border border-white/10 bg-white/5 p-4 md:grid-cols-5">
          <Select label="题量" value={String(count)} onChange={(value) => setCount(Number(value))} options={COUNT_OPTIONS.map((value) => [String(value), `${value} 题`])} />
          <Select label="题型" value={type} onChange={setType} options={[['all', '全部'], ['single', '单选'], ['multiple', '多选']]} />
          <Select label="专项" value={mode} onChange={(value) => setMode(value as PracticeMode)} options={[['random', '随机练习'], ['wrong', '错题专项'], ['review', '待复习']]} />
          <Select label="分类" value={selectedCategory} onChange={setSelectedCategory} options={[['', '全部分类'], ...categories.map((item) => [item, item] as [string, string])]} />
          <Select label="知识点" value={selectedKnowledgePoint} onChange={setSelectedKnowledgePoint} options={[['', '全部知识点'], ...knowledgePoints.map((item) => [item, item] as [string, string])]} />
        </div>

        {error && <div className="mb-6 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
        {result && (
          <div className="mb-6 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-200">
            本次练习：共 {result.totalCount} 题，正确 {result.correctCount} 题，错误 {result.wrongCount} 题。
          </div>
        )}

        {questions.length === 0 ? (
          <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center text-slate-300">当前条件下没有可练习的题目。</div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
            <div className="rounded-lg border border-white/10 bg-white/5 p-6">
              {currentQuestion && (
                <>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
                    <div>
                      第 {currentIndex + 1} / {questions.length} 题 · {currentQuestion.type === 'single' ? '单选' : '多选'} · {currentQuestion.category ?? '未分类'} · {currentQuestion.knowledgePoint ?? '未设置知识点'}
                    </div>
                    {currentTrace?.judged && <div className={currentTrace.correct ? 'text-emerald-300' : 'text-rose-300'}>{currentTrace.correct ? '正确' : '错误'}</div>}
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
                      正确答案：<span className="font-medium text-emerald-300">{currentQuestion.answer.join(', ')}</span>
                      <span className="mx-2 text-slate-500">/</span>
                      你的选择：<span className="font-medium text-cyan-300">{currentSelected.join(', ') || '未选择'}</span>
                    </div>
                  )}
                  <div className="mt-6 flex items-center justify-between gap-3">
                    <button onClick={() => jumpToQuestion(currentIndex - 1)} disabled={currentIndex === 0} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">上一题</button>
                    <button onClick={() => judge(currentQuestion, currentSelected)} disabled={submitted || currentSelected.length === 0} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">判题</button>
                    <button onClick={() => jumpToQuestion(currentIndex + 1)} disabled={currentIndex >= questions.length - 1} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-50">下一题</button>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-white/5 p-4">
              <div className="mb-3 flex items-center justify-between text-sm text-slate-400"><span>题目预览</span><span>{previewPage} / {totalPreviewPages}</span></div>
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
