import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import type { Question } from '../types/question';

type PracticeSummary = { correctCount: number; wrongCount: number };
type QuestionTrace = { judged: boolean; correct: boolean };

const PREVIEW_PAGE_SIZE = 50;

function formatDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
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
  const [blockedQuestionId, setBlockedQuestionId] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [knowledgePoints, setKnowledgePoints] = useState<string[]>([]);
  const [selectedKnowledgePoints, setSelectedKnowledgePoints] = useState<string[]>([]);
  const startedAtRef = useRef(new Date().toISOString());

  useEffect(() => {
    const timer = window.setInterval(() => setElapsedMs(Date.now() - new Date(startedAtRef.current).getTime()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    api.get('/questions').then((res) => {
      const points: string[] = Array.from(new Set((res.data ?? []).map((q: Question) => String(q.knowledgePoint ?? '').trim()).filter(Boolean)));
      setKnowledgePoints(points);
    }).catch(() => setKnowledgePoints([]));
  }, []);

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedKnowledgePoints.length) params.set('knowledgePoints', selectedKnowledgePoints.join(','));
    return params.toString();
  }, [selectedKnowledgePoints]);

  useEffect(() => {
    setLoading(true);
    setError('');
    api.get(`/practice/random?${query}`)
      .then((res) => {
        setQuestions((res.data.questions ?? []).map((question: any) => ({
          ...question,
          options: Array.isArray(question.options) ? question.options : [],
          answer: Array.isArray(question.answer) ? question.answer : [],
        })));
        setAnswers({});
        setTrace({});
        setCurrentIndex(0);
        setPreviewPage(1);
        setBlockedQuestionId(null);
        setSubmitted(false);
        setResult(null);
        startedAtRef.current = new Date().toISOString();
        setElapsedMs(0);
      })
      .catch((err) => {
        console.error('题目加载失败', err);
        setError('题目加载失败，请检查后端和数据库连接');
      })
      .finally(() => setLoading(false));
  }, [query]);

  const currentQuestion = questions[currentIndex];
  const currentSelected = currentQuestion ? (answers[currentQuestion.id] ?? []) : [];
  const currentTrace = currentQuestion ? trace[currentQuestion.id] : undefined;
  const currentAnswered = currentSelected.length > 0;
  const totalPreviewPages = Math.max(1, Math.ceil(questions.length / PREVIEW_PAGE_SIZE));
  const previewQuestions = questions.slice((previewPage - 1) * PREVIEW_PAGE_SIZE, previewPage * PREVIEW_PAGE_SIZE);

  const autoJudge = (question: Question, selected: string[]) => {
    if (selected.length === 0) return null;
    const correct = JSON.stringify([...selected].sort()) === JSON.stringify([...question.answer].sort());
    setTrace((prev) => ({ ...prev, [question.id]: { judged: true, correct } }));
    return correct;
  };

  const jumpToQuestion = (index: number) => {
    if (index < 0 || index >= questions.length) return;
    if (currentQuestion) {
      const selected = answers[currentQuestion.id] ?? [];
      if (selected.length > 0) {
        const correct = autoJudge(currentQuestion, selected);
        if (!correct && blockedQuestionId !== currentQuestion.id) {
          setBlockedQuestionId(currentQuestion.id);
          return;
        }
        setBlockedQuestionId(null);
      }
    }
    setCurrentIndex(index);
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

  const advance = () => {
    if (!currentQuestion) return;
    const selected = answers[currentQuestion.id] ?? [];
    if (selected.length === 0) {
      setTrace((prev) => ({ ...prev, [currentQuestion.id]: { judged: false, correct: false } }));
      if (currentIndex < questions.length - 1) setCurrentIndex((v) => v + 1);
      return;
    }
    const correct = autoJudge(currentQuestion, selected);
    if (correct === false) {
      if (blockedQuestionId === currentQuestion.id) {
        setBlockedQuestionId(null);
        if (currentIndex < questions.length - 1) setCurrentIndex((v) => v + 1);
        return;
      }
      setBlockedQuestionId(currentQuestion.id);
      return;
    }
    if (currentIndex < questions.length - 1) setCurrentIndex((v) => v + 1);
  };

  const submit = async () => {
    if (currentQuestion) autoJudge(currentQuestion, answers[currentQuestion.id] ?? []);
    try {
      const res = await api.post('/practice/submit', {
        startedAt: startedAtRef.current,
        answers: questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? [] })),
      });
      setSubmitted(true);
      setResult(res.data.summary);
    } catch (err) {
      console.error('提交答案失败', err);
      setError('提交失败，请检查后端服务和数据库连接');
    }
  };

  if (loading) return <div className="min-h-screen bg-slate-950 text-white grid place-items-center"><div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-4 text-slate-300">正在加载题目...</div></div>;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm text-slate-400">练习模式</div>
            <h2 className="text-3xl font-bold">开始刷题</h2>
            <div className="mt-1 text-sm text-slate-400">已用时：{formatDuration(elapsedMs)}</div>
          </div>
          <div className="flex gap-3">
            <Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link>
            <button disabled={!questions.length || submitted} onClick={submit} className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50">{submitted ? '已提交' : '交卷'}</button>
          </div>
        </div>

        <div className="mb-6 rounded-3xl border border-white/10 bg-white/5 p-4">
          <div className="mb-3 text-sm text-slate-400">知识点筛选（可多选）</div>
          <div className="flex flex-wrap gap-2">
            {knowledgePoints.length === 0 ? <div className="text-sm text-slate-500">暂无知识点</div> : knowledgePoints.map((point) => {
              const active = selectedKnowledgePoints.includes(point);
              return <button key={point} onClick={() => setSelectedKnowledgePoints((prev) => active ? prev.filter((v) => v !== point) : [...prev, point])} className={`rounded-full px-3 py-1 text-sm ${active ? 'bg-indigo-500 text-white' : 'bg-slate-900 text-slate-300'}`}>{point}</button>;
            })}
          </div>
        </div>

        {error && <div className="mb-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
        {result && <div className="mb-6 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-emerald-200">本次答题：正确 {result.correctCount} 题，错误 {result.wrongCount} 题</div>}

        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl shadow-black/20">
            {currentQuestion && (
              <>
                <div className="mb-3 flex items-center justify-between gap-4">
                  <div className="text-sm text-slate-400">第 {currentIndex + 1} / {questions.length} 题 · {currentQuestion.type === 'single' ? '单选' : '多选'} · {currentQuestion.knowledgePoint ?? '未设置知识点'}</div>
                  {currentTrace?.judged ? <div className={currentTrace.correct ? 'text-emerald-400' : 'text-rose-400'}>{currentTrace.correct ? '正确' : '错误'}</div> : null}
                </div>
                <div className="mb-4 text-lg leading-7">{currentQuestion.stem}</div>
                <div className="grid gap-3">
                  {currentQuestion.options.map((opt) => {
                    const selected = currentSelected.includes(opt.id);
                    const correct = currentQuestion.answer.includes(opt.id);
                    const judged = Boolean(currentTrace?.judged || submitted);
                    return (
                      <button key={opt.id} onClick={() => toggleOption(currentQuestion, opt.id)} className={`rounded-2xl border px-4 py-3 text-left transition ${selected ? 'border-indigo-400 bg-indigo-500/20' : 'border-white/10 bg-slate-950/40 hover:bg-white/5'}`}>
                        <div className="flex items-center gap-2">
                          <span className={`font-semibold ${judged ? (correct ? 'text-emerald-300' : selected ? 'text-rose-300' : 'text-cyan-300') : 'text-cyan-300'}`}>{opt.id}</span>
                          <span>{opt.text}</span>
                          {judged && <span className="ml-auto text-xs">{correct && selected ? '正确且已选' : correct ? '正确答案' : selected ? '选错了' : '未选'}</span>}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {(currentTrace?.judged || submitted) && <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 p-4 text-sm text-slate-300">正确答案：<span className="font-medium text-emerald-300">{currentQuestion.answer.join(', ')}</span> · 你的选择：<span className="font-medium text-cyan-300">{currentSelected.join(', ') || '未选择'}</span></div>}
                <div className="mt-6 flex items-center justify-between gap-3">
                  <button onClick={() => jumpToQuestion(currentIndex - 1)} disabled={currentIndex === 0} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50">上一题</button>
                  <div className="text-sm text-slate-400">{currentAnswered ? '已作答' : '请选择答案后继续'}</div>
                  <button onClick={advance} disabled={submitted || !currentQuestion} className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50">下一题</button>
                </div>
              </>
            )}
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
            <div className="mb-3 flex items-center justify-between text-sm text-slate-400"><span>题目预览</span><span>{previewPage} / {totalPreviewPages}</span></div>
            <select value={previewPage} onChange={(e) => setPreviewPage(Number(e.target.value))} className="mb-4 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm outline-none ring-1 ring-white/10">
              {Array.from({ length: totalPreviewPages }, (_, i) => i + 1).map((p) => <option key={p} value={p}>{(p - 1) * PREVIEW_PAGE_SIZE + 1}题 - {Math.min(p * PREVIEW_PAGE_SIZE, questions.length)}题</option>)}
            </select>
            <div className="grid grid-cols-5 gap-3">
              {previewQuestions.map((q, index) => {
                const globalIndex = (previewPage - 1) * PREVIEW_PAGE_SIZE + index;
                const item = trace[q.id];
                const selected = answers[q.id] ?? [];
                const status = globalIndex === currentIndex ? 'current' : item?.judged ? (item.correct ? 'correct' : 'wrong') : selected.length > 0 ? 'selected' : 'unanswered';
                const statusClass = status === 'current' ? 'bg-emerald-500 text-white ring-2 ring-emerald-300' : status === 'correct' ? 'bg-cyan-600 text-white' : status === 'wrong' ? 'bg-rose-600 text-white' : status === 'selected' ? 'bg-amber-500 text-slate-950 ring-1 ring-amber-300' : 'bg-slate-900 text-slate-400 ring-1 ring-slate-600';
                return <button key={q.id} onClick={() => jumpToQuestion(globalIndex)} className={`rounded-lg px-0 py-3 text-sm font-semibold shadow transition ${statusClass}`}>{globalIndex + 1}</button>;
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
