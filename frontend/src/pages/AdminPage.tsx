import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import type { Question } from '../types/question';
import { clearAdminToken } from '../utils/adminAuth';

type FormState = {
  id: string;
  stem: string;
  type: 'single' | 'multiple';
  knowledgePoint: string;
  category: string;
  enabled: boolean;
  optionsText: string;
  answerText: string;
};

type ImportPreview = {
  total: number;
  valid: number;
  invalid: number;
  existingIds?: string[];
  errors: { index: number; id: string | null; message: string }[];
};

type ImportStrategy = 'upsert' | 'skip' | 'createOnly';

const emptyForm: FormState = {
  id: '',
  stem: '',
  type: 'single',
  knowledgePoint: '',
  category: '',
  enabled: true,
  optionsText: 'A. ??A\nB. ??B',
  answerText: 'A',
};

function parseOptions(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const match = line.match(/^([A-Z])[\.\?\s]+(.+)$/i);
      if (match) return { id: match[1].toUpperCase(), text: match[2].trim() };
      return { id: String.fromCharCode(65 + index), text: line };
    });
}

function parseAnswer(text: string) {
  return text.split(',').map((item) => item.trim().toUpperCase()).filter(Boolean);
}

function normalizeQuestion(question: any): Question {
  return {
    ...question,
    options: Array.isArray(question.options) ? question.options : [],
    answer: Array.isArray(question.answer) ? question.answer : [],
  };
}

export default function AdminPage() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importStrategy, setImportStrategy] = useState<ImportStrategy>('upsert');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [keyword, setKeyword] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [enabledFilter, setEnabledFilter] = useState('');
  const [knowledgePointFilter, setKnowledgePointFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [knowledgePoints, setKnowledgePoints] = useState<string[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const pageSize = 10;

  const payload = useMemo(() => ({
    id: form.id.trim(),
    stem: form.stem.trim(),
    type: form.type,
    knowledgePoint: form.knowledgePoint.trim() || null,
    category: form.category.trim() || null,
    enabled: form.enabled,
    options: parseOptions(form.optionsText),
    answer: parseAnswer(form.answerText),
  }), [form]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const allSelectedOnPage = questions.length > 0 && questions.every((q) => selectedIds.includes(q.id));

  const reload = async (nextPage = page) => {
    setLoading(true);
    try {
      const res = await api.get('/admin/questions', {
        params: {
          page: nextPage,
          limit: pageSize,
          keyword: keyword || undefined,
          type: typeFilter || undefined,
          enabled: enabledFilter || undefined,
          knowledgePoint: knowledgePointFilter || undefined,
          category: categoryFilter || undefined,
        },
      });
      setQuestions((res.data.questions ?? []).map(normalizeQuestion));
      setTotal(res.data.total ?? 0);
      setPage(res.data.page ?? nextPage);
      setSelectedIds([]);
    } catch (error: any) {
      console.error('??????', error);
      if (error?.response?.status === 401) navigate('/admin-login', { replace: true });
      else setMessage('???????????????');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    reload(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const logout = () => {
    clearAdminToken();
    navigate('/');
  };

  const submit = async () => {
    setMessage('');
    if (!payload.id || !payload.stem) return setMessage('????????');
    if (payload.options.length < 2) return setMessage('???? 2 ???');
    if (payload.answer.length === 0) return setMessage('???????');

    try {
      if (editingId) await api.put(`/admin/questions/${editingId}`, payload);
      else await api.post('/admin/questions', payload);

      setForm(emptyForm);
      setEditingId(null);
      await reload(page);
      setMessage('????');
    } catch (error: any) {
      console.error('??????', error);
      setMessage(error?.response?.data?.errors?.join('?') ?? error?.response?.data?.message ?? '????');
    }
  };

  const edit = (q: Question) => {
    setEditingId(q.id);
    setForm({
      id: q.id,
      stem: q.stem,
      type: q.type,
      knowledgePoint: q.knowledgePoint ?? '',
      category: q.category ?? '',
      enabled: q.enabled ?? true,
      optionsText: q.options.map((option) => `${option.id}. ${option.text}`).join('\n'),
      answerText: q.answer.join(', '),
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (id: string) => {
    if (!window.confirm(`?????? ${id}??????????????????`)) return;
    try {
      await api.delete(`/admin/questions/${id}`);
      await reload(page);
      setMessage('????');
    } catch (error) {
      console.error('??????', error);
      setMessage('?????????????');
    }
  };

  const bulkDelete = async () => {
    if (selectedIds.length === 0) return setMessage('??????????');
    if (!window.confirm(`?????? ${selectedIds.length} ????????????????????`)) return;
    try {
      const res = await api.delete('/admin/questions/bulk', { data: { ids: selectedIds } });
      await reload(page);
      setMessage(`?????????? ${res.data?.deletedCount ?? selectedIds.length} ?`);
    } catch (error) {
      console.error('??????', error);
      setMessage('???????????????');
    }
  };

  const toggle = async (id: string) => {
    try {
      await api.patch(`/admin/questions/${id}/toggle`);
      await reload(page);
    } catch (error) {
      console.error('????????', error);
      setMessage('?????????????');
    }
  };

  const exportData = async () => {
    try {
      const res = await api.get('/admin/questions/export');
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'questions-export.json';
      a.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('??????', error);
      setMessage('?????????????');
    }
  };

  const onImport = async (file: File | null) => {
    if (!file) return;
    setMessage('');
    setImportPreview(null);

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const previewRes = await api.post('/admin/questions/validate-import', data);
      setImportPreview(previewRes.data);

      if ((previewRes.data.errors ?? []).length > 0) {
        setMessage('??????????????????');
        return;
      }

      const body = Array.isArray(data) ? { questions: data, strategy: importStrategy } : { ...data, strategy: importStrategy };
      const res = await api.post('/admin/questions/import', body);
      await reload(page);
      setMessage(res.data.message ?? '????');
    } catch (error: any) {
      console.error('JSON ????', error);
      setMessage(error?.response?.data?.message ?? '???????? JSON ?????');
    }
  };

  return (
    <Layout>
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-sm text-cyan-300">????</div>
            <h2 className="mt-1 text-3xl font-bold">?? CRUD ? ???? ? ???</h2>
          </div>
          <div className="flex gap-2">
            <button onClick={logout} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</button>
            <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-4 rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="text-lg font-semibold">{editingId ? '????' : '????'}</div>
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="?? ID" value={form.id} onChange={(event) => setForm({ ...form, id: event.target.value })} disabled={Boolean(editingId)} />
            <textarea className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="??" rows={4} value={form.stem} onChange={(event) => setForm({ ...form, stem: event.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <select className="rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as 'single' | 'multiple' })}>
                <option value="single">??</option>
                <option value="multiple">??</option>
              </select>
              <input className="rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="??" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
            </div>
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="???" value={form.knowledgePoint} onChange={(event) => setForm({ ...form, knowledgePoint: event.target.value })} />
            <textarea className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="?????????? A. xxx" rows={5} value={form.optionsText} onChange={(event) => setForm({ ...form, optionsText: event.target.value })} />
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="??????????????? A, C" value={form.answerText} onChange={(event) => setForm({ ...form, answerText: event.target.value })} />
            <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} /> ??</label>
            <div className="flex flex-wrap gap-2">
              <button onClick={submit} className="rounded-lg bg-cyan-500 px-4 py-2 font-medium text-slate-950 hover:bg-cyan-400">{editingId ? '????' : '????'}</button>
              <button onClick={() => { setForm(emptyForm); setEditingId(null); setMessage(''); }} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10">??</button>
              <button onClick={exportData} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10">?? JSON</button>
            </div>

            <div className="rounded-lg border border-white/10 bg-slate-950/50 p-4">
              <div className="mb-3 font-medium">?? JSON</div>
              <div className="flex flex-wrap gap-2">
                <select value={importStrategy} onChange={(event) => setImportStrategy(event.target.value as ImportStrategy)} className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10">
                  <option value="upsert">????</option>
                  <option value="skip">????</option>
                  <option value="createOnly">???</option>
                </select>
                <label className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">
                  ???????
                  <input type="file" accept="application/json" className="hidden" onChange={(event) => onImport(event.target.files?.[0] ?? null)} />
                </label>
              </div>
              {importPreview && (
                <div className="mt-3 space-y-1 text-sm text-slate-300">
                  <div>??????{importPreview.total} / ???{importPreview.errors?.length ?? 0} / ????{importPreview.existingIds?.length ?? 0}</div>
                  {(importPreview.errors ?? []).slice(0, 5).map((item) => (
                    <div key={`${item.index}-${item.message}`} className="text-amber-300">? {item.index} ? {item.id ? `(${item.id})` : ''}?{item.message}</div>
                  ))}
                </div>
              )}
            </div>
            {message && <div className="text-sm text-cyan-300">{message}</div>}
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="mb-4 grid gap-3 md:grid-cols-5">
              <input className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 md:col-span-2" placeholder="???????????" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="">????</option>
                <option value="single">??</option>
                <option value="multiple">??</option>
              </select>
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10" value={enabledFilter} onChange={(event) => setEnabledFilter(event.target.value)}>
                <option value="">????</option>
                <option value="true">??</option>
                <option value="false">??</option>
              </select>
              <button onClick={() => reload(1)} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-cyan-400">??</button>
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 md:col-span-2" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="">????</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 md:col-span-2" value={knowledgePointFilter} onChange={(event) => setKnowledgePointFilter(event.target.value)}>
                <option value="">?????</option>
                {knowledgePoints.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <button onClick={() => { setKeyword(''); setTypeFilter(''); setEnabledFilter(''); setKnowledgePointFilter(''); setCategoryFilter(''); setTimeout(() => reload(1), 0); }} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">??</button>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
              <span>? {page} / {totalPages} ??? {total} ?</span>
              <div className="flex flex-wrap gap-2">
                <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-slate-300">
                  <input type="checkbox" checked={allSelectedOnPage} onChange={(event) => setSelectedIds(event.target.checked ? questions.map((q) => q.id) : [])} />
                  ????
                </label>
                <button onClick={bulkDelete} disabled={selectedIds.length === 0} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-rose-200 disabled:opacity-50">
                  ???? {selectedIds.length ? `(${selectedIds.length})` : ''}
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-slate-400">???...</div>
            ) : questions.length === 0 ? (
              <div className="py-12 text-center text-slate-400">????????</div>
            ) : (
              <div className="space-y-3">
                {questions.map((q) => (
                  <div key={q.id} className="rounded-lg border border-white/10 bg-slate-950/60 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <input type="checkbox" checked={selectedIds.includes(q.id)} onChange={(event) => setSelectedIds((prev) => event.target.checked ? [...new Set([...prev, q.id])] : prev.filter((id) => id !== q.id))} className="mt-1" />
                        <div className="min-w-0">
                          <div className="break-words font-semibold">{q.id} ? {q.stem}</div>
                          <div className="mt-1 text-xs text-slate-400">{q.type === 'single' ? '??' : '??'} ? {q.enabled ? '??' : '??'} ? {q.category ?? '???'} ? {q.knowledgePoint ?? '??????'}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        <button onClick={() => edit(q)} className="rounded-lg bg-cyan-500 px-3 py-1.5 text-slate-950 hover:bg-cyan-400">??</button>
                        <button onClick={() => toggle(q.id)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 hover:bg-white/10">{q.enabled ? '??' : '??'}</button>
                        <button onClick={() => remove(q.id)} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/20">??</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-3">
              <button disabled={page <= 1} onClick={() => reload(page - 1)} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">???</button>
              <button disabled={page >= totalPages} onClick={() => reload(page + 1)} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">???</button>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
}
