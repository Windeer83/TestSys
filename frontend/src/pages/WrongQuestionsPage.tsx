import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import type { Question } from '../types/question';

type WrongItem = { id: string; wrongCount: number; status: string; question: Question };
type QuestionTrace = { judged: boolean; correct: boolean };

const PREVIEW_PAGE_SIZE = 50;

export default function WrongQuestionsPage() {
  const [items, setItems] = useState<WrongItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [trace, setTrace] = useState<Record<string, QuestionTrace>>({});
  const [submitted, setSubmitted] = useState(false);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [previewPage, setPreviewPage] = useState(1);
  const [wrongHold, setWrongHold] = useState<Record<string, boolean>>({});

  useEffect(() => {
    api.get('/wrong-questions').then((res) => {
      setItems(res.data ?? []);
      setAnswers({});
      setTrace({});
      setCurrentIndex(0);
      setPreviewPage(1);
      setSubmitted(false);
      setWrongHold({});
    }).catch((err) => {
      console.error('错题本加载失败', err);
      setError('错题本加载失败，请检查后端接口和数据库连接');
    }).finally(() => setLoading(false));
  }, []);

  const questions = items.map((item) => item.question);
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
        if (!correct) {
          if (wrongHold[currentQuestion.id]) {
            setWrongHold((prev) => ({ ...prev, [currentQuestion.id]: false }));
            setCurrentIndex(index);
          } else {
            setWrongHold((prev) => ({ ...prev, [currentQuestion.id]: true }));
            return;
          }
          return;
        }
      }
    }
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

  const advance = () => {
    if (!currentQuestion) return;
    const selected = answers[currentQuestion.id] ?? [];
    if (selected.length === 0) {
      if (currentIndex < questions.length - 1) setCurrentIndex((v) => v + 1);
      return;
    }
    const correct = autoJudge(currentQuestion, selected);
    if (!correct) {
      if (wrongHold[currentQuestion.id]) {
        setWrongHold((prev) => ({ ...prev, [currentQuestion.id]: false }));
        if (currentIndex < questions.length - 1) setCurrentIndex((v) => v + 1);
        return;
      }
      setWrongHold((prev) => ({ ...prev, [currentQuestion.id]: true }));
      return;
    }
    if (currentIndex < questions.length - 1) setCurrentIndex((v) => v + 1);
  };

  const prev = () => {
    if (currentIndex <= 0) return;
    jumpToQuestion(currentIndex - 1);
  };

  const submit = async () => {
    if (currentQuestion) autoJudge(currentQuestion, answers[currentQuestion.id] ?? []);
    try {
      const payload = questions.map((q) => ({ questionId: q.id, answer: answers[q.id] ?? [] }));
      await api.post('/practice/submit', { answers: payload });
      setSubmitted(true);
      window.location.reload();
    } catch (err) {
      console.error('错题重做提交失败', err);
      setError('错题重做提交失败，请稍后重试');
    }
  };

  const removeWrongItem = async (id: string) => {
    try {
      await api.delete(`/wrong-questions/${id}`);
      setItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error('删除错题失败', err);
      setError('删除错题失败，请稍后重试');
    }
  };

  const previewStatus = (question: Question, index: number) => {
    if (index === currentIndex) return 'current';
    const item = trace[question.id];
    const selected = answers[question.id] ?? [];
    if (!item?.judged) return selected.length > 0 ? 'selected' : 'unanswered';
    return item.correct ? 'correct' : 'wrong';
  };

  const optionClass = (opt: { id: string }) => {
    const selected = currentSelected.includes(opt.id);
    const correct = currentQuestion?.answer.includes(opt.id) ?? false;
    if (currentTrace?.judged || submitted) {
      if (correct && selected) return 'border-emerald-400 bg-emerald-500/20 text-emerald-100';
      if (correct) return 'border-emerald-400 bg-emerald-500/10 text-emerald-100';
      if (selected) return 'border-rose-400 bg-rose-500/20 text-rose-100';
      return 'border-white/10 bg-slate-950/40 opacity-80';
    }
    return selected ? 'border-indigo-400 bg-indigo-500/20' : 'border-white/10 bg-slate-950/40 hover:bg-white/5';
  };

  if (loading) return <div className="min-h-screen bg-slate-950 text-white grid place-items-center"><div className="rounded-2xl border border-white/10 bg-white/5 px-6 py-4 text-slate-300">加载中...</div></div>;

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div><div className="text-sm text-slate-400">错题本</div><h2 className="text-3xl font-bold">复盘你的薄弱点</h2></div>
          <div className="flex gap-3"><Link to="/practice" className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium hover:bg-indigo-400">去练习</Link><Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link></div>
        </div>
        {error && <div className="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
        {items.length === 0 ? <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-center text-slate-300">你还没有错题记录，去练习几道题吧。</div> : <div className="grid gap-6 lg:grid-cols-[1fr_320px]"><div className="rounded-3xl border border-white/10 bg-white/5 p-6 shadow-xl shadow-black/20">{currentQuestion && <><div className="mb-3 flex items-center justify-between gap-4 text-sm text-slate-400"><div>错题 {currentIndex + 1} / {questions.length} · {currentQuestion.type === 'single' ? '单选' : '多选'}</div><button onClick={() => removeWrongItem(items[currentIndex].id)} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/20">删除</button></div><div className="mb-4 text-lg leading-7">{currentQuestion.stem}</div><div className="grid gap-3">{currentQuestion.options.map((opt) => { const selected = currentSelected.includes(opt.id); const correct = currentQuestion.answer.includes(opt.id); const statusClass = optionClass(opt); return <button key={opt.id} onClick={() => toggleOption(currentQuestion, opt.id)} className={`rounded-2xl border px-4 py-3 text-left transition ${statusClass}`}><span className={`mr-2 font-semibold ${currentTrace?.judged || submitted ? (correct ? 'text-emerald-300' : selected ? 'text-rose-300' : 'text-cyan-300') : 'text-cyan-300'}`}>{opt.id}</span><span>{opt.text}</span>{(currentTrace?.judged || submitted) && <span className="ml-3 text-xs">{correct && selected ? '正确且已选' : correct ? '正确答案' : selected ? '选错了' : '未选'}</span>}</button>;})}</div>{(currentTrace?.judged || submitted) && <div className="mt-4 rounded-2xl border border-white/10 bg-slate-950/50 p-4 text-sm text-slate-300">正确答案：<span className="font-medium text-emerald-300">{currentQuestion.answer.join(', ')}</span> · 你的选择：<span className="font-medium text-cyan-300">{currentSelected.join(', ') || '未选择'}</span></div>}<div className="mt-6 flex items-center justify-between gap-3"><button onClick={prev} disabled={currentIndex === 0} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50">上一题</button><div className="text-sm text-slate-400">{currentAnswered ? '已作答' : '请选择答案后继续'}</div><button onClick={advance} className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium">下一题</button></div><div className="mt-4 flex justify-end"><button onClick={submit} disabled={submitted} className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium disabled:opacity-50">{submitted ? '已提交' : '提交错题重做'}</button></div></>}
          </div>
          <div className="rounded-3xl border border-white/10 bg-white/5 p-4"><div className="mb-3 flex items-center justify-between text-sm text-slate-400"><span>题目预览</span><span>{previewPage} / {totalPreviewPages}</span></div><select value={previewPage} onChange={(e) => setPreviewPage(Number(e.target.value))} className="mb-4 w-full rounded-xl bg-slate-900 px-4 py-2 text-sm outline-none ring-1 ring-white/10">{Array.from({ length: totalPreviewPages }, (_, i) => i + 1).map((p) => <option key={p} value={p}>{(p - 1) * PREVIEW_PAGE_SIZE + 1}题 - {Math.min(p * PREVIEW_PAGE_SIZE, questions.length)}题</option>)}</select><div className="grid grid-cols-5 gap-3">{previewQuestions.map((q, index) => { const globalIndex = (previewPage - 1) * PREVIEW_PAGE_SIZE + index; const status = previewStatus(q, globalIndex); const statusClass = status === 'current' ? 'bg-emerald-500 text-white ring-2 ring-emerald-300' : status === 'correct' ? 'bg-cyan-600 text-white' : status === 'wrong' ? 'bg-rose-600 text-white' : status === 'selected' ? 'bg-amber-500 text-slate-950 ring-1 ring-amber-300' : 'bg-slate-900 text-slate-400 ring-1 ring-slate-600'; return <button key={q.id} onClick={() => jumpToQuestion(globalIndex)} className={`rounded-lg px-0 py-3 text-sm font-semibold shadow transition ${statusClass}`}>{globalIndex + 1}</button>;})}</div></div></div>}
      </div>
    </div>
  );
}
