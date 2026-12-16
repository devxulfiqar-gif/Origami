import { useEffect, useState } from 'react';
import { attachmentUrl, type AttachmentScope } from '../api';
import type { Attachment } from '../data/projectTasks';

/** Files on the clipboard, if the paste carried any. */
export function filesFromClipboard(e: { clipboardData: DataTransfer | null }): File[] {
  return Array.from(e.clipboardData?.files ?? []);
}

/** Give a pasted image a timestamped name instead of the browser's 'image.png'. */
export function nameClipboardFile(f: File): File {
  return f.name && f.name !== 'image.png' ? f : new File([f], screenshotName(), { type: f.type });
}

function Spinner({ size = 16 }: { size?: number }) {
  return (
    <span
      style={{
        width: size, height: size, borderRadius: 999, flexShrink: 0,
        border: '2px solid rgba(var(--rgb-success), 0.25)', borderTopColor: 'var(--success)',
        display: 'inline-block', animation: 'origami-spin 0.7s linear infinite',
      }}
    />
  );
}

/** Block javascript:/data: URLs on hand-typed links. */
const safeHref = (url?: string) => (url && /^https?:\/\//i.test(url) ? url : undefined);

const isImage = (a: Attachment) => !!a.mimeType?.startsWith('image/');

const prettySize = (bytes?: number) => {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

/** Timestamped name for an image pasted from the clipboard. */
function screenshotName() {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `Screenshot ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}.png`;
}

export interface AttachmentsProps {
  scope: AttachmentScope;
  taskId: string;
  attachments: Attachment[];
  canManage: boolean;
  /** False when no Google account is connected — uploads are unavailable. */
  storageReady: boolean;
  /** `onBytes` (optional) reports how much has gone up, for the progress bar. */
  onUpload: (files: File[], onBytes?: (sent: number) => void) => Promise<void>;
  /** Nov 28 deck: name each file before it goes up (the original name is the default). */
  nameBeforeUpload?: boolean;
  /** Nov 28 deck: rename a file after it is up. */
  onRename?: (att: Attachment, name: string) => Promise<void>;
  onRemove: (att: Attachment) => Promise<void>;
  onAddLink: (name: string, url: string) => Promise<void>;
  /** Take screenshots pasted anywhere on the page (default on). Turn off when several boxes share a page. */
  paste?: boolean;
  /** Heading over the files (default "Attachments"). */
  title?: string;
}

/**
 * The attachments block, shared by the Special Actions Log and the project board.
 *
 * Files are uploaded to the connected Google Drive account and streamed back
 * through the API, so thumbnails render for any signed-in Origami user without
 * needing a Google session of their own.
 */
export function Attachments(props: AttachmentsProps) {
  const { scope, taskId, attachments, canManage, storageReady } = props;
  const [dragging, setDragging] = useState(false);
  const [pending, setPending] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkName, setLinkName] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [preview, setPreview] = useState<Attachment | null>(null);
  const [staged, setStaged] = useState<{ file: File; name: string }[]>([]);
  const [bytes, setBytes] = useState<{ sent: number; total: number } | null>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  const send = async (files: File[]) => {
    if (!files.length || !canManage) return;
    if (!storageReady) {
      setError('Connect a Google account under Settings → Integrations to upload files. You can still attach a link.');
      return;
    }
    setError('');
    setPending(files.map((f) => f.name));
    const total = files.reduce((n, f) => n + f.size, 0);
    setBytes({ sent: 0, total });
    try {
      await props.onUpload(files, (sent) => setBytes({ sent: Math.min(sent, total), total }));
    } catch (e) {
      setError((e as Error).message || 'Upload failed.');
    } finally {
      setPending([]);
      setBytes(null);
    }
  };
  // Nov 28 deck: with naming on, picked files wait in a list where each gets its label first.
  const take = (files: File[]) => {
    if (!files.length || !canManage) return;
    if (props.nameBeforeUpload) setStaged((cur) => [...cur, ...files.map((file) => ({ file, name: file.name.replace(/\.[^.]+$/, '') }))]);
    else void send(files);
  };
  const sendStaged = () => {
    const list = staged.map(({ file, name }) => {
      const ext = /\.[^.]+$/.exec(file.name)?.[0] || '';
      const label = name.trim().replace(/[\\/:*?"<>|]+/g, '-') || file.name.replace(/\.[^.]+$/, '');
      const full = ext && !label.toLowerCase().endsWith(ext.toLowerCase()) ? label + ext : label;
      return full === file.name ? file : new File([file], full, { type: file.type, lastModified: file.lastModified });
    });
    setStaged([]);
    void send(list);
  };
  const saveRename = async () => {
    if (!renaming || !props.onRename) return;
    const att = attachments.find((a) => a.id === renaming.id);
    const name = renaming.name.trim();
    setRenaming(null);
    if (!att || !name || name === att.name) return;
    try { await props.onRename(att, name); } catch (e) { setError((e as Error).message || 'Not renamed.'); }
  };

  // Paste a screenshot straight onto the task — the fastest path there is.
  useEffect(() => {
    if (!canManage || props.paste === false) return;
    const onPaste = (e: ClipboardEvent) => {
      const files = filesFromClipboard(e);
      if (!files.length) return;
      e.preventDefault();
      send(files.map(nameClipboardFile));
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, storageReady, taskId, props.paste]);

  const images = attachments.filter(isImage);

  return (
    <div
      onDragOver={(e) => {
        if (!canManage || !e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        e.stopPropagation();   // don't let a card drag see this
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        if (!canManage || !e.dataTransfer.files?.length) return;
        e.preventDefault();
        e.stopPropagation();
        setDragging(false);
        take(Array.from(e.dataTransfer.files));
      }}
      style={{
        borderRadius: 10,
        border: dragging ? '2px dashed var(--success)' : '2px dashed transparent',
        background: dragging ? 'var(--mist)' : 'transparent',
        padding: dragging ? 8 : 0,
        transition: 'background 0.15s',
        position: 'relative',
      }}
    >
      {pending.length > 0 && (
        <div style={{ position: 'absolute', inset: -4, borderRadius: 'var(--r-12)', background: 'rgba(251,248,242,0.35)', zIndex: 1, pointerEvents: 'none' }} />
      )}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <span style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.09em', color: 'var(--muted)' }}>
          {props.title ?? 'Attachments'} {attachments.length > 0 && <span style={{ color: 'var(--muted)' }}>{attachments.length}</span>}
        </span>
      </div>

      {/* Thumbnails + file chips */}
      {attachments.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(90px, 1fr))', gap: 8, marginBottom: 10 }}>
          {attachments.map((att) => {
            const href = att.kind === 'link' ? safeHref(att.url) : undefined;
            const thumb = att.kind === 'drive' ? attachmentUrl(scope, taskId, att.id, true) : undefined;
            return (
              <div key={att.id} style={{ position: 'relative' }}>
                <div
                  onClick={() => {
                    if (isImage(att)) setPreview(att);
                    else if (att.kind === 'drive') window.open(attachmentUrl(scope, taskId, att.id), '_blank');
                    else if (href) window.open(href, '_blank');
                  }}
                  title={`${att.name}${att.size ? ` · ${prettySize(att.size)}` : ''}`}
                  style={{
                    height: 76, borderRadius: 9, overflow: 'hidden', cursor: 'pointer',
                    border: '1px solid rgba(var(--rgb-shade), 0.1)', background: 'var(--panel)',
                    display: 'grid', placeItems: 'center', padding: isImage(att) ? 0 : 6,
                  }}
                >
                  {isImage(att) && thumb ? (
                    <img
                      src={thumb}
                      alt={att.name}
                      // Drive generates thumbnails a few seconds after upload —
                      // fall back to the full file until it catches up.
                      onError={(e) => { (e.currentTarget as HTMLImageElement).src = attachmentUrl(scope, taskId, att.id); }}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', lineHeight: 1.3 }}>
                      <div style={{ fontSize: 18 }}>{att.kind === 'link' ? '🔗' : '📄'}</div>
                      <div style={{ fontSize: 9.5, color: 'var(--c-5c6b65)', wordBreak: 'break-word', maxHeight: 26, overflow: 'hidden' }}>{att.name}</div>
                    </div>
                  )}
                </div>
                {renaming?.id === att.id ? (
                  <input autoFocus aria-label="File name" value={renaming.name} maxLength={200}
                    onChange={(e) => setRenaming({ id: att.id, name: e.target.value })}
                    onBlur={() => void saveRename()}
                    onKeyDown={(e) => { if (e.key === 'Enter') void saveRename(); if (e.key === 'Escape') { e.stopPropagation(); setRenaming(null); } }}
                    style={{ width: '100%', boxSizing: 'border-box', marginTop: 3, fontSize: 11, padding: '3px 5px', borderRadius: 6, border: '1px solid var(--forest)', fontFamily: 'inherit' }} />
                ) : (
                  <div title={canManage && props.onRename ? 'Click to rename' : att.name}
                    onClick={canManage && props.onRename ? () => setRenaming({ id: att.id, name: att.name }) : undefined}
                    style={{ fontSize: 10, color: 'var(--muted)', marginTop: 3, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: canManage && props.onRename ? 'text' : undefined }}>
                    {att.name}{canManage && props.onRename ? ' ✎' : ''}
                  </div>
                )}
                {canManage && (
                  <div
                    onClick={() => props.onRemove(att)}
                    title="Remove"
                    style={{
                      position: 'absolute', top: -6, right: -6, width: 18, height: 18, borderRadius: 999,
                      background: '#8E2E0A', color: 'white', fontSize: 11, fontWeight: 700,
                      display: 'grid', placeItems: 'center', cursor: 'pointer', border: '2px solid white',
                    }}
                  >
                    ×
                  </div>
                )}
              </div>
            );
          })}
          {pending.map((name) => (
            <div key={name} title={name} style={{ height: 76, borderRadius: 9, border: '1px dashed var(--success)', background: 'var(--mist)', display: 'grid', placeItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, padding: 4 }}>
                <Spinner />
                <div style={{ fontSize: 9.5, color: 'var(--success)', fontWeight: 700 }}>Uploading…</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {bytes && bytes.total > 0 && (
        <div role="progressbar" aria-label="Upload progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((bytes.sent / bytes.total) * 100)} style={{ marginBottom: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--muted)', marginBottom: 4 }}>
            <span>Uploading {pending.length} file{pending.length === 1 ? '' : 's'}</span>
            <span>{prettySize(bytes.sent)} of {prettySize(bytes.total)} · {Math.round((bytes.sent / bytes.total) * 100)}%</span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: 'rgba(var(--rgb-shade), 0.1)', overflow: 'hidden' }}>
            <div style={{ width: `${(bytes.sent / bytes.total) * 100}%`, height: '100%', background: 'var(--forest)', transition: 'width 0.2s' }} />
          </div>
        </div>
      )}

      {staged.length > 0 && (
        <div style={{ marginBottom: 10, padding: 10, borderRadius: 10, background: 'var(--panel)', display: 'grid', gap: 6 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink)' }}>Name {staged.length === 1 ? 'the file' : `the ${staged.length} files`} before uploading</div>
          {staged.map((st, i) => (
            <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input aria-label={`Name for ${st.file.name}`} value={st.name} maxLength={180}
                onChange={(e) => setStaged(staged.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                style={{ flex: 1, minWidth: 0, fontSize: 12.5, padding: '6px 8px', borderRadius: 7, border: '1px solid rgba(var(--rgb-shade), 0.16)', fontFamily: 'inherit', background: 'var(--surface)', color: 'var(--ink)' }} />
              <span style={{ fontSize: 10.5, color: 'var(--muted)', whiteSpace: 'nowrap' }}>{/\.[^.]+$/.exec(st.file.name)?.[0] || ''} · {prettySize(st.file.size)}</span>
              <button type="button" aria-label={`Leave out ${st.file.name}`} onClick={() => setStaged(staged.filter((_, j) => j !== i))} style={{ border: 0, background: 'transparent', color: 'var(--muted)', cursor: 'pointer', fontSize: 15 }}>×</button>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={sendStaged} style={{ padding: '7px 14px', borderRadius: 999, border: 0, background: 'var(--forest)', color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}>Upload {staged.length}</button>
            <button type="button" onClick={() => setStaged([])} style={{ padding: '7px 14px', borderRadius: 999, border: '1px solid rgba(var(--rgb-shade), 0.14)', background: 'transparent', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', color: 'var(--body)' }}>Cancel</button>
          </div>
        </div>
      )}

      {canManage && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <label
            style={{
              padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 700,
              cursor: pending.length ? 'progress' : 'pointer', opacity: pending.length ? 0.75 : 1,
              background: 'var(--mist)', color: 'var(--forest)', display: 'inline-flex', alignItems: 'center', gap: 6,
            }}
          >
            <input
              type="file"
              multiple
              disabled={pending.length > 0}
              style={{ display: 'none' }}
              onChange={(e) => { take(Array.from(e.target.files ?? [])); e.currentTarget.value = ''; }}
            />
            {pending.length ? <Spinner size={11} /> : null}
            {pending.length ? `Uploading ${pending.length}…` : '+ Add file'}
          </label>
          <div
            onClick={() => setLinkOpen((v) => !v)}
            style={{ padding: '7px 13px', borderRadius: 999, fontSize: 12, fontWeight: 600, cursor: 'pointer', border: '1px solid rgba(var(--rgb-shade), 0.12)', color: 'var(--body)' }}
          >
            {linkOpen ? 'Cancel' : 'Add link'}
          </div>
          <span style={{ fontSize: 11, color: 'var(--c-9aa39d)' }}>{props.paste === false ? 'or drop files here' : 'or paste a screenshot / drop files here'}</span>
        </div>
      )}

      {linkOpen && canManage && (
        <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
          <input
            value={linkName}
            onChange={(e) => setLinkName(e.target.value)}
            placeholder="Label"
            style={{ flex: '0 0 130px', padding: '7px 9px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.14)', fontSize: 12, fontFamily: 'inherit', outline: 'none' }}
          />
          <input
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            placeholder="https://…"
            style={{ flex: 1, minWidth: 160, padding: '7px 9px', borderRadius: 8, border: '1px solid rgba(var(--rgb-shade), 0.14)', fontSize: 12, fontFamily: 'inherit', outline: 'none' }}
          />
          <div
            onClick={async () => {
              if (!safeHref(linkUrl)) { setError('Links must start with http:// or https://'); return; }
              await props.onAddLink(linkName || linkUrl, linkUrl);
              setLinkName(''); setLinkUrl(''); setLinkOpen(false); setError('');
            }}
            style={{ padding: '7px 14px', borderRadius: 999, background: 'var(--forest)', color: 'white', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
          >
            Add
          </div>
        </div>
      )}

      {!storageReady && canManage && (
        <div style={{ fontSize: 11, color: 'var(--c-8a6d12)', background: 'var(--amber-light)', borderRadius: 8, padding: '7px 10px', marginTop: 8, lineHeight: 1.5 }}>
          File uploads need a connected Google account — Settings → Integrations → Google Workspace. Links work either way.
        </div>
      )}

      {error && (
        <div style={{ fontSize: 11.5, color: '#8E2E0A', background: '#F7E4DB', borderRadius: 8, padding: '7px 10px', marginTop: 8, lineHeight: 1.5 }}>
          {error}
        </div>
      )}

      {preview && (
        <Lightbox
          items={images}
          current={preview}
          scope={scope}
          taskId={taskId}
          onClose={() => setPreview(null)}
          onNavigate={setPreview}
        />
      )}
    </div>
  );
}

function Lightbox({ items, current, scope, taskId, onClose, onNavigate }: {
  items: Attachment[];
  current: Attachment;
  scope: AttachmentScope;
  taskId: string;
  onClose: () => void;
  onNavigate: (a: Attachment) => void;
}) {
  const index = items.findIndex((a) => a.id === current.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && index < items.length - 1) onNavigate(items[index + 1]);
      if (e.key === 'ArrowLeft' && index > 0) onNavigate(items[index - 1]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items, onClose, onNavigate]);

  return (
    <div
      onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 400, background: 'rgba(var(--rgb-ink), 0.86)', display: 'grid', placeItems: 'center', padding: 32, animation: 'fadeIn 0.15s ease' }}
    >
      <img
        src={attachmentUrl(scope, taskId, current.id)}
        alt={current.name}
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: '100%', maxHeight: '86vh', borderRadius: 10, boxShadow: '0 24px 60px rgba(0,0,0,0.4)' }}
      />
      <div style={{ position: 'fixed', bottom: 24, color: 'rgba(255,255,255,0.85)', fontSize: 12.5, fontWeight: 600 }}>
        {current.name}{items.length > 1 ? ` · ${index + 1} of ${items.length}` : ''}
      </div>
      <div onClick={onClose} style={{ position: 'fixed', top: 20, right: 24, color: 'white', fontSize: 26, cursor: 'pointer', lineHeight: 1 }}>×</div>
    </div>
  );
}
