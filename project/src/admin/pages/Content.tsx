import { useEffect, useState, useCallback, useRef } from 'react';
import { Plus, Save, Eye, Send, FileText } from 'lucide-react';
import { api } from '@/lib/api';

type Page = {
  id: string; page_key: string; slug: string; title: string; content_html: string;
  draft_title: string | null; draft_content_html: string | null;
  meta_description: string | null; seo_title: string | null;
  status: string; is_system: boolean; published_at: string | null; updated_at: string;
};

const EMPTY = { page_key: '', title: '', slug: '', content_html: '', meta_description: '', seo_title: '' };

function exec(cmd: string, value?: string) {
  document.execCommand(cmd, false, value);
}

function Toolbar({ editorRef }: { editorRef: React.RefObject<HTMLDivElement | null> }) {
  const btn = 'rounded-lg px-2.5 py-1.5 text-xs font-bold text-black/70 transition hover:bg-black hover:text-white';
  const apply = (cmd: string, value?: string) => {
    editorRef.current?.focus();
    exec(cmd, value);
  };
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-black/10 bg-black/[0.02] p-1.5">
      <button type="button" className={btn} onClick={() => apply('bold')} title="Bold">B</button>
      <button type="button" className={`${btn} italic`} onClick={() => apply('italic')} title="Italic">I</button>
      <button type="button" className={`${btn} underline`} onClick={() => apply('underline')} title="Underline">U</button>
      <span className="mx-1 h-4 w-px bg-black/15" />
      <button type="button" className={btn} onClick={() => apply('formatBlock', '<h2>')} title="Heading">H2</button>
      <button type="button" className={btn} onClick={() => apply('formatBlock', '<h3>')} title="Subheading">H3</button>
      <button type="button" className={btn} onClick={() => apply('formatBlock', '<p>')} title="Paragraph">¶</button>
      <span className="mx-1 h-4 w-px bg-black/15" />
      <button type="button" className={btn} onClick={() => apply('insertUnorderedList')} title="Bullet list">• List</button>
      <button type="button" className={btn} onClick={() => apply('insertOrderedList')} title="Numbered list">1. List</button>
      <span className="mx-1 h-4 w-px bg-black/15" />
      <button
        type="button"
        className={btn}
        title="Insert link"
        onClick={() => {
          const url = prompt('Link URL (internal path like /shop or full https:// URL):');
          if (url) apply('createLink', url);
        }}
      >Link</button>
      <button type="button" className={btn} onClick={() => apply('removeFormat')} title="Clear formatting">Clear</button>
    </div>
  );
}

export default function Content() {
  const [pages, setPages] = useState<Page[]>([]);
  const [selected, setSelected] = useState<Page | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [meta, setMeta] = useState('');
  const [preview, setPreview] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newPage, setNewPage] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const editorEl = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const load = useCallback((keepId?: string) => {
    api.admin.get<{ pages: Page[] }>('/pages').then((d) => {
      setPages(d.pages);
      if (keepId) {
        const p = d.pages.find((x) => x.id === keepId);
        if (p) select(p);
      }
    }).catch((e) => setError(e.message));
  }, []);

  function select(p: Page) {
    setSelected(p);
    setDraftTitle(p.draft_title ?? p.title);
    setMeta(p.meta_description ?? '');
    setSaved(false);
    setPreview(false);
    // set editor content after render
    setTimeout(() => {
      if (editorEl.current) editorEl.current.innerHTML = p.draft_content_html ?? p.content_html ?? '';
    }, 0);
  }

  useEffect(() => { load(); }, [load]);

  const saveDraft = async () => {
    if (!selected || !editorEl.current) return;
    setError('');
    try {
      await api.admin.patch(`/pages/${selected.id}`, {
        draft_title: draftTitle,
        draft_content_html: editorEl.current.innerHTML,
        meta_description: meta,
      });
      setSaved(true);
      load(selected.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Save failed'); }
  };

  const publish = async () => {
    if (!selected || !editorEl.current) return;
    if (!confirm('Publish these changes live to the website?')) return;
    setError('');
    try {
      await api.admin.patch(`/pages/${selected.id}`, {
        draft_title: draftTitle,
        draft_content_html: editorEl.current.innerHTML,
        meta_description: meta,
      });
      await api.admin.post(`/pages/${selected.id}/publish`);
      load(selected.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Publish failed'); }
  };

  const createPage = async () => {
    setError('');
    try {
      const res = await api.admin.post<{ page: Page }>('/pages', newPage);
      setCreating(false);
      setNewPage(EMPTY);
      load(res.page.id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Create failed'); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Content Pages</h1>
          <p className="mt-1 text-sm text-black/55">Edit website text yourself. Save drafts, preview, then publish.</p>
        </div>
        <button className="v-btn-primary" onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New page</button>
      </div>

      {error && <p className="rounded-xl border border-black/10 bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}

      {!selected ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {pages.map((p) => (
            <button key={p.id} onClick={() => select(p)} className="v-card text-left transition hover:border-black">
              <div className="flex items-start justify-between">
                <FileText className="h-5 w-5 text-black/40" />
                <span className={`v-badge ${p.status === 'published' ? 'border-emerald-500 text-emerald-600' : 'border-black/25 text-black/50'}`}>{p.status}</span>
              </div>
              <p className="mt-3 font-semibold">{p.title}</p>
              <p className="mt-0.5 font-mono text-xs text-black/45">/{p.page_key}{p.is_system && ' · legal'}</p>
            </button>
          ))}
          {!pages.length && <p className="v-card text-sm text-black/55">No pages yet.</p>}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button className="v-btn-ghost" onClick={() => { setSelected(null); load(); }}>← All pages</button>
            <span className="font-mono text-xs text-black/50">/{selected.page_key}</span>
            <span className={`v-badge ${selected.status === 'published' ? 'border-emerald-500 text-emerald-600' : 'border-black/25 text-black/50'}`}>
              {selected.status}{selected.status === 'published' ? ' (live has published copy)' : ''}
            </span>
            <div className="ml-auto flex gap-2">
              <button className="v-btn-outline text-xs" onClick={() => setPreview(!preview)}><Eye className="h-3.5 w-3.5" /> {preview ? 'Edit' : 'Preview'}</button>
              <button className="v-btn-outline text-xs" onClick={saveDraft}><Save className="h-3.5 w-3.5" /> Save draft</button>
              <button className="v-btn-primary text-xs" onClick={publish}><Send className="h-3.5 w-3.5" /> Publish</button>
            </div>
          </div>
          {saved && <p className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">Draft saved. Publish when ready.</p>}

          {!preview ? (
            <div className="v-card space-y-4">
              <div><label className="v-label">Page title</label><input className="v-input" value={draftTitle} onChange={(e) => setDraftTitle(e.target.value)} /></div>
              <div>
                <label className="v-label">Body</label>
                <Toolbar editorRef={editorRef} />
                <div
                  ref={(el) => { editorEl.current = el; editorRef.current = el; }}
                  contentEditable
                  suppressContentEditableWarning
                  className="prose prose-sm mt-2 min-h-72 max-w-none rounded-xl border border-black/15 p-4 text-sm leading-relaxed outline-none focus:border-black [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:font-semibold [&_p]:my-2 [&_.placeholder]:bg-amber-50 [&_.placeholder]:text-amber-800"
                />
              </div>
              <div><label className="v-label">Meta description (SEO)</label><textarea rows={2} className="v-input" value={meta} onChange={(e) => setMeta(e.target.value)} /></div>
            </div>
          ) : (
            <div className="v-card">
              <h2 className="text-xl font-bold">{draftTitle}</h2>
              <div
                className="prose prose-sm mt-4 max-w-none text-sm leading-relaxed [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mt-3 [&_h3]:font-semibold [&_p]:my-2 [&_a]:underline"
                dangerouslySetInnerHTML={{ __html: editorEl.current?.innerHTML ?? '' }}
              />
            </div>
          )}
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold">New content page</h2>
            <div className="mt-4 space-y-4">
              <div><label className="v-label">Page key (used in the URL, e.g. store-policies)</label><input className="v-input font-mono text-sm" value={newPage.page_key} onChange={(e) => setNewPage({ ...newPage, page_key: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })} /></div>
              <div><label className="v-label">Title</label><input className="v-input" value={newPage.title} onChange={(e) => setNewPage({ ...newPage, title: e.target.value })} /></div>
              <div><label className="v-label">Meta description</label><input className="v-input" value={newPage.meta_description} onChange={(e) => setNewPage({ ...newPage, meta_description: e.target.value })} /></div>
            </div>
            {error && <p className="mt-4 rounded-xl bg-black/[0.03] px-4 py-3 text-sm">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button className="v-btn-outline" onClick={() => setCreating(false)}>Cancel</button>
              <button className="v-btn-primary" disabled={!newPage.page_key.trim() || !newPage.title.trim()} onClick={createPage}>Create page</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
