'use client';

import { useCallback, useEffect, useState, useRef, Suspense } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import BeerPhoto from '@/components/BeerPhoto';
import { loadDraft, saveDraft, clearDraft } from '@/lib/useTastingDraft';
import { activeBeers, DEFAULT_RATING, type Beer, type Rating, type Ratings, type SessionData } from '@/lib/beers';

type TastingView = 'rating' | 'confirmation';

const LINEUP_REFRESH_MS = 20_000;

const pickRatings = (ratings: Ratings, ids: string[]): Ratings =>
  Object.fromEntries(ids.filter(id => ratings[id]).map(id => [id, ratings[id]]));

const RatingSlider = ({
  label, emoji, field, value, onChange,
}: {
  label: string; emoji: string; field: string; value: number;
  onChange: (field: string, value: number) => void;
}) => {
  const getValueEmoji = (val: number) => {
    if (val <= 1.5) return '😬';
    if (val <= 2.5) return '😐';
    if (val <= 3.5) return '🙂';
    if (val <= 4.5) return '😍';
    return '🤩';
  };
  return (
    <div style={{ marginBottom: '24px', padding: '16px', background: 'rgba(0,0,0,0.2)', borderRadius: '16px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <label style={{ fontWeight: 700, fontSize: '1.05rem' }}>{emoji} {label}</label>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '1.5rem' }}>{getValueEmoji(value)}</span>
          <span style={{ color: 'var(--amber-light)', fontFamily: 'var(--font-display)', fontSize: '1.4rem', letterSpacing: '1px' }}>{value}</span>
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>/ 5</span>
        </div>
      </div>
      <input type="range" min="1" max="5" step="0.5" value={value} onChange={(e) => onChange(field, parseFloat(e.target.value))} />
    </div>
  );
};

function TastingPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParams = useParams();
  const userName = searchParams.get('name') || 'Anonymous Taster';
  const sessionId = nextParams.sessionId as string;

  const [session, setSession] = useState<SessionData | null>(null);
  const [currentBeerId, setCurrentBeerId] = useState<string | null>(null);
  const [ratings, setRatings] = useState<Ratings>({});
  // Beers scored on this device since the last successful submit.
  const [unsavedIds, setUnsavedIds] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [error, setError] = useState(false);
  const [submitError, setSubmitError] = useState(false);
  const [view, setView] = useState<TastingView>('rating');
  const [showDrawer, setShowDrawer] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);
  const [lineupChanged, setLineupChanged] = useState(false);
  const lineupRef = useRef<Beer[] | null>(null);

  // The host can change the lineup at any time, so this runs repeatedly. A
  // failed refresh is ignored; the next one tries again.
  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch(`/api/session/${sessionId}`, { cache: 'no-store' });
      if (res.status === 404) {
        setError(true);
        return;
      }
      if (!res.ok) return;
      const data: SessionData = await res.json();
      const next = activeBeers(data.beers);
      const previous = lineupRef.current;
      lineupRef.current = next;

      if (previous && JSON.stringify(previous) !== JSON.stringify(next)) {
        setLineupChanged(true);
        // If the beer on screen was removed, move to whatever took its place.
        setCurrentBeerId(id => {
          if (!id || next.some(beer => beer.id === id)) return id;
          const oldIndex = Math.max(0, previous.findIndex(beer => beer.id === id));
          return next[Math.min(oldIndex, next.length - 1)]?.id ?? null;
        });
      }
      setSession(data);
    } catch {
      // offline for a moment
    }
  }, [sessionId]);

  useEffect(() => {
    const refreshIfVisible = () => {
      if (document.visibilityState === 'visible') refreshSession();
    };
    const first = setTimeout(refreshSession, 0);
    const timer = setInterval(refreshIfVisible, LINEUP_REFRESH_MS);
    window.addEventListener('focus', refreshIfVisible);
    document.addEventListener('visibilitychange', refreshIfVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener('focus', refreshIfVisible);
      document.removeEventListener('visibilitychange', refreshIfVisible);
    };
  }, [refreshSession]);

  // Load already-submitted scores, with any unsaved draft on this device on top.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const draft = loadDraft(sessionId, userName);
      let submitted: Ratings | null = null;
      try {
        const query = new URLSearchParams({ sessionId, userName });
        const res = await fetch(`/api/rating?${query}`, { cache: 'no-store' });
        if (res.ok) submitted = (await res.json()).ratings;
      } catch {
        // Carry on with the draft. Submitting only sends changed scores and the
        // server merges them, so saved scores are not overwritten.
      }
      if (cancelled) return;

      const unsaved = draft?.ratings ?? {};
      setRatings({ ...submitted, ...unsaved });
      setUnsavedIds(Object.keys(unsaved));
      if (draft) {
        setCurrentBeerId(draft.currentBeerId);
        setView(draft.view);
      }
      if (submitted && Object.keys(unsaved).length === 0) setIsFinished(true);
      setLoaded(true);
    };
    load();
    return () => { cancelled = true; };
  }, [sessionId, userName]);

  // Autosave the draft (debounced) so a closed tab doesn't lose progress.
  useEffect(() => {
    if (!loaded || isFinished) return;
    const t = setTimeout(() => {
      saveDraft(sessionId, userName, { ratings: pickRatings(ratings, unsavedIds), currentBeerId, view });
      setDraftSavedAt(Date.now());
    }, 250);
    return () => clearTimeout(t);
  }, [loaded, isFinished, ratings, unsavedIds, currentBeerId, view, sessionId, userName]);

  const rateBeer = (beerId: string, change: Partial<Rating>) => {
    setRatings(prev => ({ ...prev, [beerId]: { ...DEFAULT_RATING, ...prev[beerId], ...change } }));
    setUnsavedIds(prev => (prev.includes(beerId) ? prev : [...prev, beerId]));
  };

  const submitAllRatings = async () => {
    setIsSubmitting(true);
    setSubmitError(false);
    try {
      const changed = pickRatings(ratings, unsavedIds);
      if (Object.keys(changed).length > 0) {
        const res = await fetch('/api/rating/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId, userName, ratings: changed }),
        });
        if (!res.ok) {
          setSubmitError(true);
          setIsSubmitting(false);
          return;
        }
      }
      clearDraft(sessionId, userName);
      setUnsavedIds([]);
      setIsFinished(true);
    } catch {
      setSubmitError(true);
    }
    setIsSubmitting(false);
  };

  const goToReview = () => {
    refreshSession();
    setView('confirmation');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const showBeer = (beerId: string) => {
    setCurrentBeerId(beerId);
    setShowDrawer(false);
    setView('rating');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const backToRating = () => {
    setView('rating');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ── Loading / error / finished ──────────────────────────────────────────

  if (error) return (
    <main className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', textAlign: 'center' }}>
      <div className="glass-panel animate-fade-in" style={{ maxWidth: '450px' }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>😵</div>
        <h2 className="title-marker" style={{ color: 'var(--danger)', marginBottom: '16px' }}>Session Not Found!</h2>
        <p style={{ color: 'var(--text-secondary)' }}>Double-check the code and try again.</p>
      </div>
    </main>
  );

  if (!session || !loaded) return (
    <main className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', textAlign: 'center' }}>
      <div style={{ fontSize: '4rem' }} className="animate-float">🍺</div>
      <h2 className="title-marker" style={{ marginTop: '16px', color: 'var(--amber-light)' }}>Pouring your tasting...</h2>
    </main>
  );

  const beers = activeBeers(session.beers);
  const totalBeers = beers.length;
  const unratedBeers = beers.filter(beer => !ratings[beer.id]);
  const ratedCount = totalBeers - unratedBeers.length;
  const currentBeerIndex = Math.max(0, beers.findIndex(beer => beer.id === currentBeerId));

  if (isFinished) return (
    <main className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <div className="glass-panel animate-bounce-in" style={{ textAlign: 'center', maxWidth: '600px' }}>
        <div style={{ fontSize: '4rem', marginBottom: '16px' }}>🎉🍻🎉</div>
        <h1 className="title-display" style={{ fontSize: '2.5rem', marginBottom: '12px' }}>Tasting Complete!</h1>
        <p className="title-marker" style={{ color: 'var(--neon-green)', marginBottom: '24px' }}>Nice work, {userName}! 🙌</p>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>
          {unratedBeers.length === 0
            ? 'Your ratings have been locked in. Sit tight for the showdown!'
            : `Your scores are saved. ${unratedBeers.length} ${unratedBeers.length === 1 ? 'beer is' : 'beers are'} not rated yet.`}
        </p>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', alignItems: 'center' }}>
          {unratedBeers.length > 0 && (
            <button onClick={() => { setIsFinished(false); showBeer(unratedBeers[0].id); }} className="btn btn-primary">
              🍺 Rate {unratedBeers.length} remaining
            </button>
          )}
          <button onClick={() => router.push(`/showdown/${sessionId}`)} className={unratedBeers.length > 0 ? 'btn btn-secondary' : 'btn btn-primary'}>🏆 Go to Showdown</button>
          <button onClick={() => { setIsFinished(false); setView('confirmation'); }} className="btn btn-secondary">✏️ Edit my scores</button>
        </div>
      </div>
    </main>
  );

  const ratingEmoji = (val: number) => {
    if (val <= 1.5) return '😬'; if (val <= 2.5) return '😐';
    if (val <= 3.5) return '🙂'; if (val <= 4.5) return '😍';
    return '🤩';
  };

  const lineupNotice = lineupChanged && (
    <button
      type="button"
      onClick={() => setLineupChanged(false)}
      className="lineup-notice"
    >
      🔄 The host updated the beer lineup. Tap to dismiss.
    </button>
  );

  // ── Confirmation screen ─────────────────────────────────────────────────

  if (view === 'confirmation') {
    return (
      <main className="container animate-fade-in" style={{ padding: '30px 20px 48px', maxWidth: '600px', minHeight: '100vh' }}>
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ fontSize: '2.5rem', marginBottom: '8px' }}>📋</div>
          <h1 className="title-display" style={{ fontSize: 'clamp(1.8rem, 5vw, 2.5rem)', marginBottom: '8px' }}>Review Your Scores</h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Happy with everything? Tap any beer to edit, then lock them in.
          </p>
        </div>

        {lineupNotice}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '28px' }}>
          {beers.map((beer) => {
            if (!ratings[beer.id]) return (
              <div
                key={beer.id}
                className="glass-panel taster-card"
                style={{ padding: '14px 18px', cursor: 'pointer', border: '1px dashed rgba(245, 158, 11, 0.4)' }}
                onClick={() => showBeer(beer.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                {beer.photoUrl && <BeerPhoto src={beer.photoUrl} alt={beer.name} variant="thumb" />}
                <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', letterSpacing: '1px' }}>{beer.name}</div>
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '4px 0 10px' }}>
                  ⚠️ Not rated. Tap to rate it.
                </p>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ fontSize: '0.85rem', padding: '8px 14px' }}
                  onClick={(e) => { e.stopPropagation(); rateBeer(beer.id, DEFAULT_RATING); }}
                >
                  ✓ These 3s are my score
                </button>
                </div>
                </div>
              </div>
            );
            const r = ratings[beer.id];
            const total = r.aroma + r.appearance + r.taste + r.overall;
            const avgVal = total / 4;
            return (
              <div
                key={beer.id}
                className="glass-panel taster-card"
                style={{ padding: '14px 18px', cursor: 'pointer' }}
                onClick={() => showBeer(beer.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  {beer.photoUrl ? (
                    <BeerPhoto src={beer.photoUrl} alt={beer.name} variant="thumb">
                      <span className="beer-photo__badge" aria-hidden="true">{ratingEmoji(avgVal)}</span>
                    </BeerPhoto>
                  ) : (
                    <div style={{ fontSize: '1.6rem', flexShrink: 0 }}>{ratingEmoji(avgVal)}</div>
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1rem', letterSpacing: '1px', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {beer.name}
                    </div>
                    <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                      {[
                        { label: '👃', val: r.aroma },
                        { label: '👀', val: r.appearance },
                        { label: '👅', val: r.taste },
                        { label: '🤙', val: r.overall },
                      ].map(({ label, val }) => (
                        <span key={label} style={{
                          fontSize: '0.75rem', padding: '2px 8px', borderRadius: '999px',
                          background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.2)',
                          fontFamily: 'var(--font-display)',
                        }}>
                          {label} {val}
                        </span>
                      ))}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', color: 'var(--amber-light)' }}>{total}</div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)' }}>/20</div>
                    <div style={{ fontSize: '0.65rem', color: 'var(--text-secondary)', marginTop: '2px' }}>tap to edit ✏️</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {submitError && (
          <div className="glass-panel animate-fade-in" style={{
            padding: '14px 18px', marginBottom: '16px', textAlign: 'center',
            border: '1px solid rgba(239, 68, 68, 0.4)', background: 'rgba(239, 68, 68, 0.08)',
          }}>
            <p style={{ color: 'var(--danger, #ef4444)', fontSize: '0.95rem', marginBottom: '4px' }}>
              😢 Couldn&apos;t save your ratings — connection hiccup.
            </p>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
              No worries, your scores are safe on this device. Just try again.
            </p>
          </div>
        )}

        {unratedBeers.length > 0 && (
          <p style={{ textAlign: 'center', color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '12px' }}>
            {`⚠️ ${unratedBeers.length} of ${totalBeers} beers ${unratedBeers.length === 1 ? 'is' : 'are'} not rated and won’t count in your scores.`}
          </p>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <button
            className="btn btn-primary"
            style={{ fontSize: '1.2rem', padding: '18px' }}
            onClick={submitAllRatings}
            disabled={isSubmitting || ratedCount === 0}
          >
            {isSubmitting ? '🔄 Submitting...' : submitError ? '🔄 Retry Lock It In!' : '🔒 Lock It In!'}
          </button>
          <button
            className="btn btn-secondary"
            style={{ fontSize: '1rem', padding: '14px' }}
            onClick={backToRating}
          >
            ← Back to Rating
          </button>
        </div>
      </main>
    );
  }

  // ── Main rating screen ──────────────────────────────────────────────────

  const currentBeer = beers[currentBeerIndex];
  const isCurrentRated = Boolean(ratings[currentBeer.id]);
  const currentRating = ratings[currentBeer.id] ?? DEFAULT_RATING;
  const handleRatingChange = (category: string, value: number) => rateBeer(currentBeer.id, { [category]: value });
  const nextBeer = () => {
    if (currentBeerIndex < totalBeers - 1) showBeer(beers[currentBeerIndex + 1].id);
    else goToReview();
  };
  const progressPercent = ((currentBeerIndex + 1) / totalBeers) * 100;

  return (
    <>
      {/* Drawer backdrop */}
      {showDrawer && (
        <div className="drawer-backdrop" onClick={() => setShowDrawer(false)} />
      )}

      {/* Beer navigation drawer */}
      {showDrawer && (
        <div className="drawer-sheet">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
            <h3 className="title-marker" style={{ fontSize: '1.1rem' }}>🍺 All Beers</h3>
            <button
              onClick={() => setShowDrawer(false)}
              style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', fontSize: '1.4rem', cursor: 'pointer', padding: '4px 8px', lineHeight: 1 }}
            >✕</button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {beers.map((beer, index) => {
              const rating = ratings[beer.id];
              const isRated = rating !== undefined;
              const isCurrent = index === currentBeerIndex && view === 'rating';
              return (
                <button
                  key={beer.id}
                  onClick={() => showBeer(beer.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: '12px',
                    width: '100%', padding: '12px 14px', textAlign: 'left',
                    background: isCurrent ? 'rgba(245, 158, 11, 0.15)' : 'rgba(0,0,0,0.2)',
                    border: isCurrent ? '1px solid rgba(245, 158, 11, 0.4)' : '1px solid rgba(255,255,255,0.05)',
                    borderRadius: '12px', cursor: 'pointer', transition: 'all 0.15s',
                  }}
                >
                  {/* Rated indicator */}
                  <div style={{
                    width: '28px', height: '28px', borderRadius: '50%', flexShrink: 0,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '0.8rem', fontFamily: 'var(--font-display)',
                    background: isRated ? 'rgba(74, 222, 128, 0.2)' : 'rgba(255,255,255,0.05)',
                    border: isRated ? '1px solid rgba(74, 222, 128, 0.5)' : '1px solid rgba(255,255,255,0.1)',
                    color: isRated ? 'var(--neon-green)' : 'var(--text-secondary)',
                  }}>
                    {isRated ? '✓' : index + 1}
                  </div>

                  {beer.photoUrl && <BeerPhoto src={beer.photoUrl} alt="" variant="thumb" className="beer-photo--small" />}

                  {/* Beer info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      fontFamily: 'var(--font-display)', fontSize: '0.95rem', letterSpacing: '1px',
                      color: isCurrent ? 'var(--amber-light)' : 'var(--foam)',
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {beer.name}
                    </div>
                    {beer.brewery && (
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>{beer.brewery}</div>
                    )}
                  </div>

                  {/* Rating summary emoji */}
                  {rating && (
                    <div style={{ fontSize: '1.1rem', flexShrink: 0 }}>
                      {ratingEmoji((rating.aroma + rating.appearance + rating.taste + rating.overall) / 4)}
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Review button when all rated */}
          {ratedCount === totalBeers && (
            <button
              className="btn btn-primary"
              style={{ width: '100%', marginTop: '16px', padding: '14px', fontSize: '1rem' }}
              onClick={() => { setShowDrawer(false); goToReview(); }}
            >
              📋 Review & Submit
            </button>
          )}
        </div>
      )}

      <main className="container" style={{ padding: '30px 20px 48px', maxWidth: '600px', minHeight: '100vh' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '20px' }} className="animate-fade-in">
          <div>
            <p className="title-marker" style={{ color: 'var(--text-secondary)', fontSize: '1rem' }}>{session.name}</p>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '4px' }}>Hey {userName}! 👋</p>
          </div>
          {/* Beer nav pill */}
          <button
            onClick={() => setShowDrawer(true)}
            style={{
              display: 'flex', alignItems: 'center', gap: '6px',
              padding: '8px 14px', flexShrink: 0,
              background: ratedCount === totalBeers ? 'rgba(74, 222, 128, 0.1)' : 'rgba(245, 158, 11, 0.1)',
              border: ratedCount === totalBeers ? '1px solid rgba(74, 222, 128, 0.3)' : '1px solid rgba(245, 158, 11, 0.25)',
              borderRadius: '999px',
              color: ratedCount === totalBeers ? 'var(--neon-green)' : 'var(--amber-light)',
              fontSize: '0.85rem', cursor: 'pointer', fontFamily: 'var(--font-marker)',
              transition: 'all 0.2s',
            }}
          >
            <span>📋</span>
            <span>{ratedCount}/{totalBeers}</span>
          </button>
        </div>

        {lineupNotice}

        {/* Progress bar */}
        <div style={{ marginBottom: '24px' }} className="animate-fade-in">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
            <span>Beer {currentBeerIndex + 1} of {totalBeers}</span>
            <span>{Math.round(progressPercent)}%</span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
          {draftSavedAt !== null && (
            <div
              key={draftSavedAt}
              className="animate-fade-in"
              style={{ marginTop: '6px', fontSize: '0.75rem', color: 'var(--text-secondary)', textAlign: 'right' }}
            >
              💾 saved on this device
            </div>
          )}
        </div>

        {/* Beer card */}
        <div className="glass-panel animate-fade-in" key={`beer-${currentBeer.id}`}>
          <div className="beer-stage">
            {currentBeer.photoUrl ? (
              <BeerPhoto src={currentBeer.photoUrl} alt={`Bottle of ${currentBeer.name}`} variant="hero">
                <span className="beer-photo__tag">Beer #{currentBeerIndex + 1}</span>
              </BeerPhoto>
            ) : (
              <div style={{ fontSize: '3rem' }}>🍺</div>
            )}
            <h3 className="title-display beer-stage__name">{currentBeer.name}</h3>
            {(currentBeer.brewery || currentBeer.type) && (
              <div className="beer-chips">
                {currentBeer.brewery && <span className="beer-chip">🏭 {currentBeer.brewery}</span>}
                {currentBeer.type && <span className="beer-chip beer-chip--style">{currentBeer.type}</span>}
              </div>
            )}
          </div>

          <RatingSlider label="Aroma" emoji="👃" field="aroma" value={currentRating.aroma} onChange={handleRatingChange} />
          <RatingSlider label="Appearance" emoji="👀" field="appearance" value={currentRating.appearance} onChange={handleRatingChange} />
          <RatingSlider label="Taste" emoji="👅" field="taste" value={currentRating.taste} onChange={handleRatingChange} />
          <RatingSlider label="Overall Vibes" emoji="🤙" field="overall" value={currentRating.overall} onChange={handleRatingChange} />

          {!isCurrentRated && (
            <div style={{ textAlign: 'center' }}>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '10px' }}>
                Not rated yet. Move a slider, or keep the scores shown.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ fontSize: '0.9rem', padding: '10px 16px' }}
                onClick={() => rateBeer(currentBeer.id, DEFAULT_RATING)}
              >
                ✓ These 3s are my score
              </button>
            </div>
          )}

          <div style={{ display: 'flex', gap: '12px', marginTop: '24px' }}>
            {currentBeerIndex > 0 && (
              <button className="btn btn-secondary" style={{ flex: 1 }} onClick={() => showBeer(beers[currentBeerIndex - 1].id)}>
                ← Back
              </button>
            )}
            <button className="btn btn-primary" style={{ flex: 2 }} onClick={nextBeer}>
              {currentBeerIndex === totalBeers - 1 ? '📋 Review Scores' : 'Next Beer 🍺 →'}
            </button>
          </div>
        </div>
      </main>
    </>
  );
}

export default function TastingPage() {
  return (
    <Suspense fallback={
      <main className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100vh', textAlign: 'center' }}>
        <div style={{ fontSize: '4rem' }} className="animate-float">🍺</div>
        <h2 className="title-marker" style={{ marginTop: '16px', color: 'var(--amber-light)' }}>Pouring your tasting...</h2>
      </main>
    }>
      <TastingPageInner />
    </Suspense>
  );
}
