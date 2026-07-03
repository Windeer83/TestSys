import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import type { Question } from '../types/question';
import { clearAdminToken } from '../utils/adminAuth';

type FormState = {
  id: string;
  stem: string;
  type: 'single' | 'multiple';
  knowledgePoint: string;
  enabled: boolean;
  optionsText: string;
  answerText: string;
};

type ImportPreview = {
  total: number;
  valid: number;
  invalid: number;
  duplicateIds: number;
  sampleErrors: string[];
};

type ImportResult = {
  imported: number;
  insertedCount?: number;
  overwrittenCount?: number;
  inserted?: string[];
  overwritten?: string[];
  total?: number;
  message?: string;
};

const emptyForm: FormState = {
  id: '',
  stem: '',
  type: 'single',
  knowledgePoint: '',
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
      const [label, ...rest] = line.split('.');
      const id = label?.trim() || String.fromCharCode(65 + index);
      const value = rest.join('.').trim() || line;
      return { id, text: value };
    });
}

function parseAnswer(text: string) {
  return text.split(',').map((item) => item.trim()).filter(Boolean);
}

function validateImportData(raw: unknown): ImportPreview {
  const items = Array.isArray(raw) ? raw : Array.isArray((raw as any)?.questions) ? (raw as any).questions : [];
  const sampleErrors: string[] = [];
  const seenIds = new Set<string>();
  let valid = 0;
  let duplicateIds = 0;

  items.forEach((item: any, index: number) => {
    const normalized = {
      id: String(item?.id ?? '').trim(),
      stem: String(item?.stem ?? '').trim(),
      options: Array.isArray(item?.options)
        ? item.options.filter((option: any) => String(option?.id ?? '').trim() && String(option?.text ?? '').trim())
        : [],
      answer: Array.isArray(item?.answer) ? item.answer.filter((ans: any) => String(ans ?? '').trim()) : [],
    };

    const isValid = normalized.id && normalized.stem && normalized.options.length >= 2 && normalized.answer.length > 0;
    if (!isValid) {
      if (sampleErrors.length < 5) sampleErrors.push(`第 ${index + 1} 题格式不完整`);
      return;
    }

    if (seenIds.has(normalized.id)) {
      duplicateIds += 1;
      if (sampleErrors.length < 5) sampleErrors.push(`第 ${index + 1} 题 id 重复：${normalized.id}`);
      return;
    }

    seenIds.add(normalized.id);
    valid += 1;
  });

  return { total: items.length, valid, invalid: items.length - valid - duplicateIds, duplicateIds, sampleErrors };
}

export default function AdminPage() {
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [page, setPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [total, setTotal] = useState(0);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectAll, setSelectAll] = useState(false);
  const pageSize = 10;

  const reload = async (nextPage = page) => {
    setLoading(true);
    try {
      const res = await api.get('/admin/questions', { params: { page: nextPage, limit: pageSize } });
      const list = res.data.questions ?? [];
      setQuestions(list);
      setTotal(res.data.total ?? 0);
      const currentPage = res.data.page ?? nextPage;
      setPage(currentPage);
      setPageInput(String(currentPage));
      setSelectedIds([]);
      setSelectAll(false);
    } catch (error) {
      console.error('题库加载失败', error);
      setMessage('题库加载失败：请检查后端服务地址是否正确');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { reload(1); }, []);

  const logout = () => {
    clearAdminToken();
    navigate('/');
  };

  useEffect(() => {
    if (!questions.length && !loading) {
      // no-op
    }
  }, [questions.length, loading]);

  const payload = useMemo(() => ({
    id: form.id.trim(),
    stem: form.stem.trim(),
    type: form.type,
    knowledgePoint: form.knowledgePoint.trim() || null,
    enabled: form.enabled,
    options: parseOptions(form.optionsText),
    answer: parseAnswer(form.answerText),
  }), [form]);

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
    } catch (error) {
      console.error('题目保存失败', error);
      setMessage('保存失败：请检查后端服务地址是否正确');
    }
  };

  const bulkDelete = async () => {
    if (selectedIds.length === 0) {
      setMessage('请先选择要删除的题目');
      return;
    }
    try {
      const res = await api.delete('/admin/questions/bulk', { data: { ids: selectedIds } });
      await reload(page);
      setMessage(`批量删除成功，已删除 ${res.data?.deletedCount ?? selectedIds.length} 题`);
    } catch (error) {
      console.error('批量删除失败', error);
      setMessage('批量删除失败：请检查后端服务地址是否正确');
    }
  };

  const edit = (q: Question) => {
    setEditingId(q.id);
    setForm({
      id: q.id,
      stem: q.stem,
      type: q.type,
      knowledgePoint: q.knowledgePoint ?? '',
      enabled: q.enabled ?? true,
      optionsText: q.options.map((o) => `${o.id}. ${o.text}`).join('\n'),
      answerText: q.answer.join(', '),
    });
  };

  const remove = async (id: string) => {
    try {
      await api.delete(`/admin/questions/${id}`);
      await reload(page);
    } catch (error) {
      console.error('删除题目失败', error);
      setMessage('删除失败：请检查后端服务地址是否正确');
    }
  };

  const toggle = async (id: string) => {
    try {
      await api.patch(`/admin/questions/${id}/toggle`);
      await reload(page);
    } catch (error) {
      console.error('切换题目状态失败', error);
      setMessage('操作失败：请检查后端服务地址是否正确');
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
      setMessage('导出失败：请检查后端服务地址是否正确');
    }
  };

  const onImport = async (file: File | null) => {
    if (!file) return;
    setMessage('');

    try {
      const text = await file.text();
      const data = JSON.parse(text);
      const preview = validateImportData(data);
      setImportPreview(preview);
      const res = await api.post('/admin/questions/import', data);
      await reload(page);
      const result = res.data as ImportResult;
      const insertedCount = result.insertedCount ?? 0;
      const overwrittenCount = result.overwrittenCount ?? 0;
      const total = result.total ?? insertedCount + overwrittenCount;
      const overwrittenText = overwrittenCount > 0 ? `覆盖 ${overwrittenCount} 条` : '无覆盖';
      const insertedText = insertedCount > 0 ? `新增 ${insertedCount} 条` : '无新增';
      setMessage(result.message ?? `导入完成，共 ${total} 条，${insertedText}，${overwrittenText}`);
    } catch (error) {
      console.error('JSON 导入失败', error);
      setMessage('导入失败：请确认 JSON 格式正确，且每题包含 id、stem、type、options、answer');
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const allSelectedOnPage = questions.length > 0 && questions.every((q) => selectedIds.includes(q.id));

  useEffect(() => {
    setSelectAll(allSelectedOnPage);
  }, [allSelectedOnPage]);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm text-slate-400">题库管理</div>
            <h2 className="text-3xl font-bold">题库 CRUD · 导入导出 · 启停用</h2>
          </div>
          <div className="flex gap-2">
            <button onClick={logout} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">退出登录</button>
            <Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="rounded-3xl border border-white/10 bg-white/5 p-6 space-y-4">
            <div className="text-lg font-semibold">新增 / 编辑题目</div>
            <input className="w-full rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="题号 ID" value={form.id} onChange={(e) => setForm({ ...form, id: e.target.value })} disabled={Boolean(editingId)} />
            <textarea className="w-full rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="题干" rows={4} value={form.stem} onChange={(e) => setForm({ ...form, stem: e.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <select className="rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as 'single' | 'multiple' })}>
                <option value="single">单选</option>
                <option value="multiple">多选</option>
              </select>
              <input className="rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="知识点" value={form.knowledgePoint} onChange={(e) => setForm({ ...form, knowledgePoint: e.target.value })} />
            </div>
            <textarea className="w-full rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="选项，每行一个，如 A. xxx" rows={5} value={form.optionsText} onChange={(e) => setForm({ ...form, optionsText: e.target.value })} />
            <input className="w-full rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" placeholder="答案，多个用英文逗号分隔" value={form.answerText} onChange={(e) => setForm({ ...form, answerText: e.target.value })} />
            <label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> 启用</label>
            <div className="flex flex-wrap gap-3">
              <button onClick={submit} className="rounded-xl bg-indigo-500 px-4 py-2 font-medium hover:bg-indigo-400">{editingId ? '保存修改' : '创建题目'}</button>
              <button onClick={() => { setForm(emptyForm); setEditingId(null); setMessage(''); }} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10">清空</button>
              <button onClick={exportData} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10">导出 JSON</button>
              <label className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 hover:bg-white/10 cursor-pointer">
                导入 JSON
                <input type="file" accept="application/json" className="hidden" onChange={(e) => onImport(e.target.files?.[0] ?? null)} />
              </label>
            </div>
            {importPreview && (
              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-sm text-slate-300 space-y-1">
                <div>文件题目数：{importPreview.total}</div>
                <div>可导入：{importPreview.valid}</div>
                <div>重复 ID：{importPreview.duplicateIds}</div>
                <div>无效：{importPreview.invalid}</div>
                {importPreview.sampleErrors.length > 0 && (
                  <div className="text-amber-300">示例问题：{importPreview.sampleErrors.join('，')}</div>
                )}
              </div>
            )}
            {message && <div className="text-sm text-cyan-300">{message}</div>}
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <div className="mb-4 flex items-center justify-between gap-3 text-sm text-slate-400">
              <span>已连接后端接口 `GET/POST/PUT/DELETE/PATCH /api/admin/questions`。</span>
              <span>第 {page} / {totalPages} 页，共 {total} 题</span>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2 text-sm text-slate-300">
                <input
                  type="checkbox"
                  checked={allSelectedOnPage}
                  onChange={(e) => {
                    setSelectedIds(e.target.checked ? questions.map((q) => q.id) : []);
                    setSelectAll(e.target.checked);
                  }}
                />
                全选当前页
              </label>
              <button onClick={bulkDelete} disabled={selectedIds.length === 0} className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-4 py-2 text-sm text-rose-200 hover:bg-rose-500/20 disabled:opacity-50">
                批量删除 {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
              </button>
            </div>
            {loading ? <div className="py-12 text-center text-slate-400">加载中...</div> : questions.length === 0 ? (
              <div className="py-12 text-center text-slate-400">当前没有题目数据</div>
            ) : (
              <div className="space-y-4">
                {questions.map((q) => (
                  <div key={q.id} className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <input type="checkbox" checked={selectedIds.includes(q.id)} onChange={(e) => setSelectedIds((prev) => e.target.checked ? [...new Set([...prev, q.id])] : prev.filter((id) => id !== q.id))} className="mt-1" />
                        <div>
                          <div className="font-semibold">{q.id} · {q.stem}</div>
                          <div className="mt-1 text-xs text-slate-400">{q.type} · {q.enabled ? '启用' : '停用'} · {q.knowledgePoint ?? '未设置'}</div>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        <button onClick={() => edit(q)} className="rounded-lg bg-indigo-500 px-3 py-1.5 hover:bg-indigo-400">编辑</button>
                        <button onClick={() => toggle(q.id)} className="rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 hover:bg-white/10">{q.enabled ? '停用' : '启用'}</button>
                        <button onClick={() => remove(q.id)} className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-rose-200 hover:bg-rose-500/20">删除</button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <button disabled={page <= 1} onClick={() => reload(page - 1)} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50">上一页</button>
              <div className="flex items-center gap-2">
                <span className="text-sm text-slate-400">跳转到</span>
                <input
                  type="number"
                  min={1}
                  max={totalPages}
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value)}
                  className="w-24 rounded-xl bg-slate-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10"
                />
                <span className="text-sm text-slate-400">页</span>
                <button
                  onClick={() => {
                    const target = Math.min(totalPages, Math.max(1, Number(pageInput) || 1));
                    reload(target);
                  }}
                  className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10"
                >
                  跳转
                </button>
              </div>
              <button disabled={page >= totalPages} onClick={() => reload(page + 1)} className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10 disabled:opacity-50">下一页</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
