import { useEffect, useState, type FormEvent } from 'react';

import { api, explain } from '@/lib/api';

import { SellerAvatar } from './seller-avatar';

type SellerStore = { id: number; storeName: string; avatarUrl: string | null };
const ACCEPTED = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 3 * 1024 * 1024;

export function SellerAvatarEditor({ storeId, refreshVersion = 0 }: { storeId: number; refreshVersion?: number }) {
  const [store, setStore] = useState<SellerStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const reload = async () => {
    setLoading(true);
    try {
      const next = await api<SellerStore | null>('/seller/store');
      if (!next || next.id !== storeId) throw new Error('Your store could not be found.');
      setStore(next);
      setError('');
    } catch (e) { setError(explain(e)); }
    finally { setLoading(false); }
  };
  useEffect(() => { void reload(); }, [storeId, refreshVersion]);
  useEffect(() => {
    if (!file) { setPreviewUrl(null); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const select = (chosen: File | null) => {
    setError(''); setNotice('');
    if (!chosen) { setFile(null); return; }
    if (!ACCEPTED.has(chosen.type) || chosen.size === 0 || chosen.size > MAX_BYTES) {
      setError('Choose one JPEG, PNG or WebP photo up to 3 MB.');
      setFile(null); setFileKey(n => n + 1); return;
    }
    setFile(chosen);
  };
  const upload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file || !store || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const form = new FormData(); form.append('image', file);
      const published = await api<{ avatarUrl: string }>('/seller/store/avatar', { form });
      setStore(previous => previous ? { ...previous, avatarUrl: published.avatarUrl } : previous);
      setFile(null); setFileKey(n => n + 1);
      setNotice('Profile picture updated. It is now visible on your public store.');
    } catch (e) { setError(explain(e)); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!store?.avatarUrl || busy || !window.confirm(
      'Remove your public profile picture? Your store will show initials until you upload another photo.',
    )) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api('/seller/store/avatar', { method: 'DELETE' });
      setStore(previous => previous ? { ...previous, avatarUrl: null } : previous);
      setNotice('Profile picture removed. Your store now shows initials.');
    } catch (e) { setError(explain(e)); }
    finally { setBusy(false); }
  };

  return <section className="panel profile-store-card" aria-labelledby="seller-photo-heading">
    <header className="profile-store-card__header">
      <h2 id="seller-photo-heading">Store profile picture</h2>
      <p>Change the photo students see on your store.</p>
    </header>
    {loading && !store && <p role="status">Loading store photo…</p>}
    {store && <form className="profile-store-card__form" onSubmit={upload} aria-busy={busy}>
      <div className="seller-avatar-editor__picker">
        <label className="field">Choose profile picture
          <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp"
            aria-describedby="seller-photo-help" disabled={busy || loading}
            onChange={event => select(event.currentTarget.files?.[0] ?? null)} />
        </label>
        <p id="seller-photo-help">JPEG, PNG or WebP, up to 3 MB. Photos that pass automated screening for explicit content publish immediately. Until then, your current picture stays visible.</p>
      </div>
      <div className="seller-avatar-editor__photos">
        <div>
          <SellerAvatar name={store.storeName} src={store.avatarUrl} size="large" />
          <small>{store.avatarUrl ? 'Current public picture' : 'Current initials'}</small>
        </div>
        {previewUrl && <div>
          <SellerAvatar name={store.storeName} src={previewUrl} size="large" />
          <small>Selected photo preview</small>
        </div>}
      </div>
      {error && <p className="err" role="alert">{error}</p>}
      {notice && <p role="status" className="profile-store-card__notice">{notice}</p>}
      <div className="profile-store-card__actions">
        <button type="submit" className="btn" disabled={!file || busy || loading}>
          {busy ? 'Uploading and checking…' : store.avatarUrl ? 'Replace profile picture' : 'Upload profile picture'}
        </button>
        {store.avatarUrl && <button type="button" className="btn ghost seller-avatar-editor__remove"
          disabled={busy} onClick={() => void remove()}>Remove current picture</button>}
      </div>
    </form>}
    {!store && error && <div className="seller-avatar-editor__feedback">
      <p className="err" role="alert">{error}</p>
      <button type="button" className="btn ghost" disabled={loading} onClick={() => void reload()}>Retry loading store</button>
    </div>}
  </section>;
}
