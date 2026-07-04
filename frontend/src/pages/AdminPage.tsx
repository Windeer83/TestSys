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
  optionsText: 'A. 选项A\nB. 选项B',
  answerText: 'A',
};

function parseOptions(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const match = line.match(/^([A-Z])[\.\、\s]+(.+)$/i);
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

function parseImportQuestions(data: unknown) {
  if (Array.isArray(data)) return data;
  if (data && typeof data === 'object' && Array.isArray((data as any).questions)) return (data as any).questions;
  return [];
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
      console.error('题库加载失败', error);
      if (error?.response?.status === 401) navigate('/admin-login', { replace: true });
      else setMessage('题库加载失败，请检查后端服务。');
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
    if (!payload.id || !payload.stem) return setMessage('请填写题号和题干');
    if (payload.options.length < 2) return setMessage('至少需要 2 个选项');
    if (payload.answer.length === 0) return setMessage('请填写正确答案');

    try {
      if (editingId) await api.put(`/admin/questions/${editingId}`, payload);
      else await api.post('/admin/questions', payload);

      setForm(emptyForm);
      setEditingId(null);
      await reload(page);
      setMessage('保存成功');
    } catch (error: any) {
      console.error('题目保存失败', error);
      setMessage(error?.response?.data?.errors?.join('；') ?? error?.response?.data?.message ?? '保存失败');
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
    if (!window.confirm(`确认删除题目 ${id}？相关答题记录和错题记录也会被删除。`)) return;
    try {
      await api.delete(`/admin/questions/${id}`);
      await reload(page);
      setMessage('删除成功');
    } catch (error) {
      console.error('删除题目失败', error);
      setMessage('删除失败，请检查后端服务。');
    }
  };

  const bulkDelete = async () => {
    if (selectedIds.length === 0) return setMessage('请先选择要删除的题目');
    if (!window.confirm(`确认批量删除 ${selectedIds.length} 道题？相关答题记录和错题记录也会被删除。`)) return;
    try {
      const res = await api.delete('/admin/questions/bulk', { data: { ids: selectedIds } });
      await reload(page);
      setMessage(`批量删除成功，已删除 ${res.data?.deletedCount ?? selectedIds.length} 题`);
    } catch (error) {
      console.error('批量删除失败', error);
      setMessage('批量删除失败，请检查后端服务。');
    }
  };

  const toggle = async (id: string) => {
    try {
      await api.patch(`/admin/questions/${id}/toggle`);
      await reload(page);
    } catch (error) {
      console.error('切换题目状态失败', error);
      setMessage('操作失败，请检查后端服务。');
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
      console.error('导出题库失败', error);
      setMessage('导出失败，请检查后端服务。');
    }
  };

  const onImportFiles = async (fileList: FileList | null) => {
    const files = Array.from(fileList ?? []);
    if (files.length === 0) return;
    setMessage('');
    setImportPreview(null);

    try {
      const questionsToImport: any[] = [];

      for (const file of files) {
        const text = await file.text();
        const data = JSON.parse(text);
        const items = parseImportQuestions(data);
        if (items.length === 0) {
          throw new Error(`${file.name} 没有找到可导入的题目数组`);
        }
        questionsToImport.push(...items);
      }

      const importBody = { questions: questionsToImport, strategy: importStrategy };
      const previewRes = await api.post('/admin/questions/validate-import', importBody);
      setImportPreview(previewRes.data);

      if ((previewRes.data.errors ?? []).length > 0) {
        setMessage(`已读取 ${files.length} 个文件，但存在格式问题，请先处理错误。`);
        return;
      }

      const res = await api.post('/admin/questions/import', importBody);
      await reload(page);
      setMessage(`${res.data.message ?? '导入完成'}，来源文件 ${files.length} 个。`);
    } catch (error: any) {
      console.error('JSON 导入失败', error);
      setMessage(error?.response?.data?.message ?? error?.message ?? '导入失败，请确认 JSON 格式正确。');
    }
  };

  return (
    <Layout>
      <section className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="text-sm text-cyan-300">题库管理</div>
            <h2 className="mt-1 text-3xl font-bold">题库 CRUD · 导入导出 · 启停用</h2>
          </div>
          <div className="flex gap-2">
            <button onClick={logout} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">退出管理</button>
            <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="space-y-4 rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="text-lg font-semibold">{editingId ? '编辑题目' : '新增题目'}</div>
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="题号 ID" value={form.id} onChange={(event) => setForm({ ...form, id: event.target.value })} disabled={Boolean(editingId)} />
            <textarea className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="题干" rows={4} value={form.stem} onChange={(event) => setForm({ ...form, stem: event.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <select className="rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as 'single' | 'multiple' })}>
                <option value="single">单选</option>
                <option value="multiple">多选</option>
              </select>
              <input className="rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="分类" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} />
            </div>
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="知识点" value={form.knowledgePoint} onChange={(event) => setForm({ ...form, knowledgePoint: event.target.value })} />
            <textarea className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="选项，每行一个，例如 A. xxx" rows={5} value={form.optionsText} onChange={(event) => setForm({ ...form, optionsText: event.target.value })} />
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="答案，多个用英文逗号分隔，例如 A, C" value={form.answerText} onChange={(event) => setForm({ ...form, answerText: event.target.value })} />
            <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={form.enabled} onChange={(event) => setForm({ ...form, enabled: event.target.checked })} /> 启用</label>
            <div className="flex flex-wrap gap-2">
              <button onClick={submit} className="rounded-lg bg-cyan-500 px-4 py-2 font-medium text-slate-950 hover:bg-cyan-400">{editingId ? '保存修改' : '创建题目'}</button>
              <button onClick={() => { setForm(emptyForm); setEditingId(null); setMessage(''); }} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10">清空</button>
              <button onClick={exportData} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10">导出 JSON</button>
            </div>

            <div className="rounded-lg border border-white/10 bg-slate-950/50 p-4">
              <div className="mb-3 font-medium">导入 JSON</div>
              <div className="flex flex-wrap gap-2">
                <select value={importStrategy} onChange={(event) => setImportStrategy(event.target.value as ImportStrategy)} className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10">
                  <option value="upsert">有则覆盖</option>
                  <option value="skip">已有跳过</option>
                  <option value="createOnly">只新增</option>
                </select>
                <label className="cursor-pointer rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">
                  选择一个或多个文件并导入
                  <input
                    type="file"
                    accept="application/json,.json"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      onImportFiles(event.target.files);
                      event.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
              {importPreview && (
                <div className="mt-3 space-y-1 text-sm text-slate-300">
                  <div>文件题目数：{importPreview.total} / 错误：{importPreview.errors?.length ?? 0} / 已存在：{importPreview.existingIds?.length ?? 0}</div>
                  {(importPreview.errors ?? []).slice(0, 5).map((item) => (
                    <div key={`${item.index}-${item.message}`} className="text-amber-300">第 {item.index} 题 {item.id ? `(${item.id})` : ''}：{item.message}</div>
                  ))}
                </div>
              )}
            </div>
            {message && <div className="text-sm text-cyan-300">{message}</div>}
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="mb-4 grid gap-3 md:grid-cols-5">
              <input className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 md:col-span-2" placeholder="搜索题号、题干、知识点" value={keyword} onChange={(event) => setKeyword(event.target.value)} />
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                <option value="">全部题型</option>
                <option value="single">单选</option>
                <option value="multiple">多选</option>
              </select>
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10" value={enabledFilter} onChange={(event) => setEnabledFilter(event.target.value)}>
                <option value="">全部状态</option>
                <option value="true">启用</option>
                <option value="false">停用</option>
              </select>
              <button onClick={() => reload(1)} className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-cyan-400">筛选</button>
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 md:col-span-2" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}>
                <option value="">全部分类</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <select className="rounded-lg bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 md:col-span-2" value={knowledgePointFilter} onChange={(event) => setKnowledgePointFilter(event.target.value)}>
                <option value="">全部知识点</option>
                {knowledgePoints.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
              <button onClick={() => { setKeyword(''); setTypeFilter(''); setEnabledFilter(''); setKnowledgePointFilter(''); setCategoryFilter(''); setTimeout(() => reload(1), 0); }} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">重置</button>
            </div>

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
              <span>第 {page} / {totalPages} 页，共 {total} 题</span>
              <div className="flex flex-wrap gap-2">
                <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2 text-slate-300">
                  <input type="checkbox" checked={allSelectedOnPage} onChange={(event) => setSelectedIds(event.target.checked ? questions.map((q) => q.id) : [])} />
                  全选本页
                </label>
                <button onClick={bulkDelete} disabled={selectedIds.length === 0} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-rose-200 disabled:opacity-50">
                  批量删除 {selectedIds.length ? `(${selectedIds.length})` : ''}
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-12 text-center text-slate-400">加载中...</div>
            ) : questions.length === 0 ? (
              <div className="py-12 text-center text-slate-400">当前没有题目数据</div>
            ) : (
              <div className="space-y-3">
                {questions.map((q) => (
                  <div key={q.id} className="rounded-lg border border-white/10 bg-slate-950/60 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <input type="checkbox" checked={selectedIds.includes(q.id)} onChange={(event) => setSelectedIds((prev) => event.target.checked ? [...new Set([...prev, q.id])] : prev.filter((id) => id !== q.id))} className="mt-1" />
                        <div className="min-w-0">
                          <div className="break-words font-semibold">{q.id} · {q.stem}</div>
                          <div className="mt-1 text-xs text-slate-400">{q.type === 'single' ? '单选' : '多选'} · {q.enabled ? '启用' : '停用'} · {q.category ?? '未分类'} · {q.knowledgePoint ?? '未设置知识点'}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        <button onClick={() => edit(q)} className="rounded-lg bg-cyan-500 px-3 py-1.5 text-slate-950 hover:bg-cyan-400">编辑</button>
                        <button onClick={() => toggle(q.id)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 hover:bg-white/10">{q.enabled ? '停用' : '启用'}</button>
                        <button onClick={() => remove(q.id)} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/20">删除</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-3">
              <button disabled={page <= 1} onClick={() => reload(page - 1)} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">上一页</button>
              <button disabled={page >= totalPages} onClick={() => reload(page + 1)} className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm disabled:opacity-50">下一页</button>
            </div>
          </div>
        </div>
      </section>
    </Layout>
  );
}
