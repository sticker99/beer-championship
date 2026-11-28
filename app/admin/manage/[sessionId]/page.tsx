'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type SetStateAction } from 'react';
import BeerLineupEditor, { type BeerInput } from '@/components/BeerLineupEditor';
import { activeBeers, type Beer, type SessionData } from '@/lib/beers';
import { hostLink, loadHostKey, saveHostKey } from '@/lib/hostKey';
import { uploadPendingPhotos } from '@/lib/uploadPhotos';

type Status = 'loading' | 'ready' | 'no-access' | 'not-found' | 'error';

export default function ManageBeersPage() {
  const sessionId = String(useParams().sessionId).toUpperCase();
  const [status, setStatus] = useState<Status>('loading');
  const [hostKey, setHostKey] = useState('');
  const [sessionName, setSessionName] = useState('');
  const [version, setVersion] = useState(0);
  const [lineup, setLineup] = useState<BeerInput[]>([]);
  const [removed, setRemoved] = useState<Beer[]>([]);
  // Beers that already exist on the server, which may have scores.
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; isError: boolean; canReload?: boolean } | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);

  const applySession = (session: SessionData) => {
    setSessionName(session.name);
    setVersion(session.version ?? 0);
    setLineup(activeBeers(session.beers));
    setRemoved(session.beers.filter(beer => beer.removed));
    setSavedIds(session.beers.map(beer => beer.id));
    setIsDirty(false);
  };

  const load = useCallback(async () => {
    // A private host link carries the key in the URL fragment. Store it, then
    // clear it from the address bar so it isn't shared by accident.
    const fromLink = new URLSearchParams(window.location.hash.slice(1)).get('key');
    if (fromLink) {
      saveHostKey(sessionId, fromLink);
      window.history.replaceState(null, '', window.location.pathname);
    }
    const key = loadHostKey(sessionId);

    try {
      const sessionRes = await fetch(`/api/session/${sessionId}`, { cache: 'no-store' });
      if (sessionRes.status === 404) return setStatus('not-found');
      if (!sessionRes.ok) return setStatus('error');
      if (!key) return setStatus('no-access');

      const access = await fetch(`/api/session/${sessionId}/beers`, {
        headers: { 'x-host-key': key },
        cache: 'no-store',
      });
      if (access.status === 401) return setStatus('no-access');
      if (!access.ok) return setStatus('error');

      applySession(await sessionRes.json());
      setHostKey(key);
      setMessage(null);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [sessionId]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  const editLineup = (beers: SetStateAction<BeerInput[]>) => {
    setLineup(beers);
    setIsDirty(true);
    setMessage(null);
  };

  const handleRemove = (beer: BeerInput) => {
    if (!savedIds.includes(beer.id)) return;
    // An unsaved retake is discarded; the beer keeps its saved photo.
    const saved: BeerInput = { ...beer };
    delete saved.pendingPhoto;
    setRemoved(prev => [...prev, { ...saved, removed: true }]);
  };

  const restore = (beer: Beer) => {
    setRemoved(prev => prev.filter(b => b.id !== beer.id));
    editLineup([...lineup, { ...beer, removed: false } as BeerInput]);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lineup.some(beer => !beer.name.trim())) {
      setMessage({ text: 'Every beer needs a name.', isError: true });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const uploaded = await uploadPendingPhotos(lineup, (beerId, photoUrl) =>
        setLineup(list => list.map(b => (b.id === beerId ? { ...b, photoUrl, pendingPhoto: undefined } : b)))
      );
      const res = await fetch(`/api/session/${sessionId}/beers`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-host-key': hostKey },
        body: JSON.stringify({
          version,
          beers: [...uploaded.map(beer => ({ ...beer, removed: false })), ...removed],
        }),
      });
      const data = await res.json();
      if (res.ok) {
        applySession(data);
        setMessage({ text: '✅ Lineup saved. Tasters will see it within about 20 seconds.', isError: false });
      } else {
        setMessage({ text: data.error || 'Could not save. Please try again.', isError: true, canReload: res.status === 409 });
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Check your connection';
      setMessage({ text: `Could not save: ${reason}. Your changes are still here, so try again.`, isError: true });
    }
    setIsSaving(false);
  };

  const copyHostLink = async () => {
    const link = hostLink(window.location.origin, sessionId, hostKey);
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      window.prompt('Copy your private host link:', link);
    }
  };

  if (status !== 'ready') {
    const copy = {
      loading: { emoji: '🍺', title: 'Fetching the lineup...', body: '' },
      'not-found': { emoji: '😵', title: 'Session Not Found!', body: 'Double-check the code and try again.' },
      'no-access': { emoji: '🔒', title: 'Host Access Needed', body: 'Open your private host link, or use the device that created this session. Sessions created before host links existed can’t be edited.' },
      error: { emoji: '😵', title: 'Couldn’t Load', body: 'Connection hiccup. Reload the page to try again.' },
    }[status];
    return (
      <main className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', textAlign: 'center' }}>
        <div className="glass-panel" style={{ maxWidth: '450px' }}>
          <div style={{ fontSize: '4rem', marginBottom: '16px' }}>{copy.emoji}</div>
          <h2 className="title-marker" style={{ color: 'var(--amber-light)', marginBottom: '16px' }}>{copy.title}</h2>
          {copy.body && <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>{copy.body}</p>}
          {status !== 'loading' && <Link href="/" className="btn btn-secondary">🏠 Back Home</Link>}
        </div>
      </main>
    );
  }

  return (
    <main className="container" style={{ padding: '40px 20px', maxWidth: '800px', minHeight: '100vh' }}>
      <div style={{ textAlign: 'center', marginBottom: '24px' }}>
        <h1 className="title-display" style={{ fontSize: 'clamp(2rem, 6vw, 3rem)' }}>Manage Beers</h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '8px' }}>{sessionName} • Code {sessionId}</p>
        <div style={{ display: 'flex', gap: '10px', justifyContent: 'center', flexWrap: 'wrap', marginTop: '16px' }}>
          <Link href={`/showdown/${sessionId}`} className="btn btn-secondary">🏆 Showdown</Link>
          <button type="button" onClick={copyHostLink} className="btn btn-secondary">
            {linkCopied ? '✅ Host link copied' : '🔑 Copy private host link'}
          </button>
        </div>
      </div>

      <form onSubmit={save} className="glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
        <BeerLineupEditor
          beers={lineup}
          onChange={editLineup}
          addPosition="end"
          needsConfirm={beer => savedIds.includes(beer.id)}
          onRemove={handleRemove}
          onBusyChange={setIsProcessingPhotos}
        />

        {removed.length > 0 && (
          <div>
            <h2 className="title-marker" style={{ fontSize: '1.1rem', marginBottom: '10px' }}>Removed beers</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {removed.map(beer => (
                <div key={beer.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', padding: '10px 14px', background: 'rgba(0,0,0,0.25)', borderRadius: '12px' }}>
                  <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{beer.name}</span>
                  <button type="button" className="btn btn-secondary" style={{ padding: '6px 14px', fontSize: '0.85rem', flexShrink: 0 }} onClick={() => restore(beer)}>
                    ↩️ Restore
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {message && (
          <div role="status" style={{ textAlign: 'center', color: message.isError ? '#fca5a5' : 'var(--neon-green)', fontSize: '0.95rem' }}>
            {message.text}
            {message.canReload && (
              <div style={{ marginTop: '10px' }}>
                <button type="button" className="btn btn-secondary" onClick={load}>
                  🔄 Reload latest (discards your unsaved changes)
                </button>
              </div>
            )}
          </div>
        )}

        <button type="submit" className="btn btn-primary" style={{ fontSize: '1.2rem', padding: '16px' }} disabled={isSaving || isProcessingPhotos || !isDirty}>
          {isSaving ? '🔄 Saving...' : isDirty ? '💾 Save lineup' : 'No unsaved changes'}
        </button>
      </form>
    </main>
  );
}
