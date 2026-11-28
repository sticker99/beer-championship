'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import BeerLineupEditor, { emptyBeer, type BeerInput } from '@/components/BeerLineupEditor';
import { saveHostKey } from '@/lib/hostKey';
import { uploadPendingPhotos } from '@/lib/uploadPhotos';

export default function AdminPage() {
  const router = useRouter();
  const [sessionName, setSessionName] = useState('');
  const [beers, setBeers] = useState<BeerInput[]>(() => [emptyBeer()]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionName || beers.some((b) => !b.name))
      return alert("Don't forget to name all your beers! 🍺");
    setIsSubmitting(true);
    try {
      const uploaded = await uploadPendingPhotos(beers, (beerId, photoUrl) =>
        setBeers(list => list.map(b => (b.id === beerId ? { ...b, photoUrl, pendingPhoto: undefined } : b)))
      );
      const res = await fetch('/api/session/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: sessionName, beers: uploaded }),
      });
      const data = await res.json();
      if (data.sessionId) {
        saveHostKey(data.sessionId, data.hostKey);
        router.push(`/admin/success?code=${data.sessionId}`);
      } else {
        alert(data.error || 'Something went wrong! Try again. 😢');
      }
    } catch (error) {
      alert(`${error instanceof Error ? error.message : 'Something went wrong'}. Your lineup is still here, so try again. 😢`);
    }
    setIsSubmitting(false);
  };

  return (
    <main
      className="container"
      style={{ padding: '40px 20px', maxWidth: '800px', minHeight: '100vh' }}
    >
      <div style={{ textAlign: 'center', marginBottom: '32px' }} className="animate-fade-in">
        <span style={{ fontSize: '3rem' }}>🎯</span>
        <h1
          className="title-display"
          style={{ fontSize: 'clamp(2rem, 6vw, 3.5rem)', marginTop: '8px' }}
        >
          Set Up Your Tasting
        </h1>
        <p style={{ color: 'var(--text-secondary)', marginTop: '8px', fontSize: '1.1rem' }}>
          Add the beers and let the battle begin!
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="glass-panel animate-fade-in"
        style={{ display: 'flex', flexDirection: 'column', gap: '28px', animationDelay: '0.15s' }}
      >
        <div>
          <label style={{ display: 'block', marginBottom: '10px', fontWeight: 700, fontSize: '1.1rem' }}>
            🏷️ Event Name
          </label>
          <input
            className="input-field"
            placeholder="e.g. Friday Night IPA Throwdown"
            value={sessionName}
            onChange={(e) => setSessionName(e.target.value)}
            required
          />
        </div>

        <BeerLineupEditor beers={beers} onChange={setBeers} addPosition="start" onBusyChange={setIsProcessingPhotos} />

        <button
          type="submit"
          className="btn btn-primary animate-pulse"
          style={{ width: '100%', marginTop: '8px', fontSize: '1.3rem', padding: '18px' }}
          disabled={isSubmitting || isProcessingPhotos}
        >
          {isSubmitting ? '🔄 Creating...' : '🚀 Launch Tasting Session!'}
        </button>
      </form>
    </main>
  );
}
