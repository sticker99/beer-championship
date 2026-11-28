'use client';

import { useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import BeerPhoto from '@/components/BeerPhoto';
import { MAX_BEERS, newBeerId, type Beer } from '@/lib/beers';
import { compressImage } from '@/lib/compressImage';
import { fetchLabelDetails, fillBlankFields, LABEL_MESSAGES, type LabelStatus } from '@/lib/labelClient';
import type { PendingPhoto } from '@/lib/uploadPhotos';

export type BeerInput = Omit<Beer, 'removed'> & { pendingPhoto?: PendingPhoto };

export const emptyBeer = (): BeerInput => ({ id: newBeerId(), name: '', brewery: '', type: '' });

const beerEmojis = ['🍺', '🍻', '🥂', '🍷', '🥃', '🍾', '🫗', '🍹'];

type EditableField = 'name' | 'brewery' | 'type';

const isBlank = (beer: BeerInput) =>
  !beer.name && !beer.brewery && !beer.type && !beer.photoUrl && !beer.pendingPhoto;

// A button that opens the camera or the photo library.
function PhotoPicker({ label, camera, multiple, className, onFiles }: {
  label: string;
  camera?: boolean;
  multiple?: boolean;
  className?: string;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <button type="button" className={className ?? 'photo-button'} onClick={() => inputRef.current?.click()}>
        {label}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture={camera ? 'environment' : undefined}
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = ''; // allow choosing the same file again
          if (files.length) onFiles(files);
        }}
      />
    </>
  );
}

function SortableBeerCard({
  beer,
  index,
  beerEmoji,
  beersLength,
  updateBeer,
  removeBeer,
  moveBeer,
  needsConfirm,
  setPhoto,
  clearPhoto,
  labelStatus,
}: {
  beer: BeerInput;
  index: number;
  beerEmoji: string;
  beersLength: number;
  updateBeer: (index: number, field: EditableField, value: string) => void;
  removeBeer: (index: number) => void;
  moveBeer: (index: number, direction: 'up' | 'down') => void;
  needsConfirm: boolean;
  setPhoto: (beerId: string, file: File) => void;
  clearPhoto: (beerId: string) => void;
  labelStatus?: LabelStatus;
}) {
  const [confirming, setConfirming] = useState(false);
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: beer.id });

  const photoSrc = beer.pendingPhoto?.previewUrl ?? beer.photoUrl;

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 100 : 'auto' as const,
  };

  return (
    // The fade-in sits on an inner element: its animation would otherwise
    // override the drag transform.
    <div ref={setNodeRef} style={style}>
      <div className={`lineup-card animate-fade-in ${isDragging ? 'lineup-card--dragging' : ''}`}>
        <div className="lineup-card__bar">
          <div {...attributes} {...listeners} className="lineup-card__handle" title="Drag to reorder" aria-label="Drag to reorder">
            <span aria-hidden="true">{beerEmoji}</span>
            <span className="lineup-card__number">Beer #{index + 1}</span>
          </div>
          <button type="button" className="icon-button" aria-label="Move up" onClick={() => moveBeer(index, 'up')} disabled={index === 0}>▲</button>
          <button type="button" className="icon-button" aria-label="Move down" onClick={() => moveBeer(index, 'down')} disabled={index === beersLength - 1}>▼</button>
          {beersLength > 1 && (
            <button
              type="button"
              className="icon-button icon-button--danger"
              aria-label={`Remove ${beer.name || `beer ${index + 1}`}`}
              onClick={() => (needsConfirm ? setConfirming(true) : removeBeer(index))}
            >
              ✕
            </button>
          )}
        </div>

        {confirming && (
          <div className="lineup-card__confirm">
            <span>Remove this beer? Its scores will be hidden until you restore it.</span>
            <button type="button" className="photo-button" onClick={() => removeBeer(index)}>Yes, remove</button>
            <button type="button" className="photo-button" onClick={() => setConfirming(false)}>Keep it</button>
          </div>
        )}

        {photoSrc ? (
          <BeerPhoto src={photoSrc} alt={beer.name || `Beer ${index + 1}`} variant="hero" className="beer-photo--editor">
            <div className="beer-photo__actions">
              <PhotoPicker label="📷 Retake" camera className="photo-button photo-button--overlay" onFiles={([file]) => setPhoto(beer.id, file)} />
              <PhotoPicker label="🖼️ Choose" className="photo-button photo-button--overlay" onFiles={([file]) => setPhoto(beer.id, file)} />
              <button type="button" className="photo-button photo-button--overlay" aria-label="Remove photo" onClick={() => clearPhoto(beer.id)}>🗑️</button>
            </div>
          </BeerPhoto>
        ) : (
          <div className="photo-empty">
            <PhotoPicker label="📷 Take photo" camera onFiles={([file]) => setPhoto(beer.id, file)} />
            <PhotoPicker label="🖼️ Choose" onFiles={([file]) => setPhoto(beer.id, file)} />
          </div>
        )}

        {labelStatus && (
          <p role="status" className={`label-status label-status--${labelStatus}`}>{LABEL_MESSAGES[labelStatus]}</p>
        )}

        <input
          className="input-field"
          placeholder={`Beer #${index + 1} Name`}
          value={beer.name}
          onChange={(e) => updateBeer(index, 'name', e.target.value)}
          required
          style={{ fontWeight: 700 }}
        />
        <div className="lineup-card__details">
          <input
            className="input-field"
            placeholder="Brewery"
            value={beer.brewery}
            onChange={(e) => updateBeer(index, 'brewery', e.target.value)}
          />
          <input
            className="input-field"
            placeholder="Style (e.g. IPA)"
            value={beer.type}
            onChange={(e) => updateBeer(index, 'type', e.target.value)}
          />
        </div>
      </div>
    </div>
  );
}

export default function BeerLineupEditor({
  beers,
  onChange,
  addPosition,
  needsConfirm = () => false,
  onRemove,
  onBusyChange,
}: {
  beers: BeerInput[];
  // A state setter, because photos finish processing after other edits.
  onChange: Dispatch<SetStateAction<BeerInput[]>>;
  addPosition: 'start' | 'end';
  needsConfirm?: (beer: BeerInput) => boolean;
  onRemove?: (beer: BeerInput) => void;
  // True while photos are being processed, so saving can wait.
  onBusyChange?: (busy: boolean) => void;
}) {
  const busyCount = useRef(0);
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [labelStatuses, setLabelStatuses] = useState<Record<string, LabelStatus>>({});
  const labelQueue = useRef<Promise<void>>(Promise.resolve());

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 8 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 200, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const addBeer = () => {
    onChange(addPosition === 'start' ? [emptyBeer(), ...beers] : [...beers, emptyBeer()]);
  };

  const trackBusy = (change: number) => {
    busyCount.current += change;
    setBusy(busyCount.current > 0);
    onBusyChange?.(busyCount.current > 0);
  };

  // Returns the preview, or null after showing why the file couldn't be used.
  const prepare = async (file: File): Promise<PendingPhoto | null> => {
    try {
      const blob = await compressImage(file);
      return { blob, previewUrl: URL.createObjectURL(blob) };
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : 'Couldn’t use that photo.');
      return null;
    }
  };

  // Reads one label at a time, to stay within model rate limits. The host can
  // keep editing meanwhile; only fields still empty are filled in.
  const queueLabelRead = (beerId: string, photo: PendingPhoto) => {
    const setStatus = (status: LabelStatus) => setLabelStatuses(prev => ({ ...prev, [beerId]: status }));
    setStatus('reading');
    labelQueue.current = labelQueue.current.then(async () => {
      const { status, details } = await fetchLabelDetails(photo.blob);
      if (details) {
        // Skip if the photo was replaced or removed while it was being read.
        onChange(list => list.map(b =>
          b.id === beerId && (!b.pendingPhoto || b.pendingPhoto === photo) ? fillBlankFields(b, details) : b
        ));
      }
      setStatus(status);
    });
  };

  const setPhoto = async (beerId: string, file: File) => {
    setPhotoError('');
    trackBusy(1);
    const pendingPhoto = await prepare(file);
    if (pendingPhoto) {
      onChange(list => list.map(b => (b.id === beerId ? { ...b, pendingPhoto } : b)));
      queueLabelRead(beerId, pendingPhoto);
    }
    trackBusy(-1);
  };

  const clearPhoto = (beerId: string) => {
    onChange(list => list.map(b => (b.id === beerId ? { ...b, photoUrl: undefined, pendingPhoto: undefined } : b)));
  };

  // One new beer per photo. An untouched empty card is filled first.
  const addBeersFromPhotos = async (files: File[]) => {
    setPhotoError('');
    trackBusy(1);
    for (const file of files) {
      const pendingPhoto = await prepare(file);
      if (!pendingPhoto) continue;
      const added = { ...emptyBeer(), pendingPhoto };
      onChange(list => {
        const blank = list.find(isBlank);
        if (blank) return list.map(b => (b.id === blank.id ? added : b));
        return list.length >= MAX_BEERS ? list : [...list, added];
      });
      queueLabelRead(added.id, pendingPhoto);
    }
    trackBusy(-1);
  };

  const updateBeer = (index: number, field: EditableField, value: string) => {
    const newBeers = [...beers];
    newBeers[index] = { ...newBeers[index], [field]: value };
    onChange(newBeers);
  };

  const removeBeer = (index: number) => {
    onRemove?.(beers[index]);
    onChange(beers.filter((_, i) => i !== index));
  };

  const moveBeer = (index: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= beers.length) return;
    onChange(arrayMove(beers, index, newIndex));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = beers.findIndex((b) => b.id === active.id);
      const newIndex = beers.findIndex((b) => b.id === over.id);
      onChange(arrayMove(beers, oldIndex, newIndex));
    }
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
        }}
      >
        <h2 className="title-marker" style={{ fontSize: '1.5rem' }}>
          🍺 The Lineup
        </h2>
        <button
          type="button"
          onClick={addBeer}
          className="btn btn-secondary"
          style={{ padding: '10px 20px', fontSize: '0.95rem' }}
        >
          + Add Beer
        </button>
      </div>

      <div className="photo-toolbar">
        <PhotoPicker label="📸 Snap a bottle" camera className="photo-tile" onFiles={addBeersFromPhotos} />
        <PhotoPicker label="🖼️ Add from photos" multiple className="photo-tile" onFiles={addBeersFromPhotos} />
      </div>
      {busy && <p role="status" style={{ textAlign: 'center', color: 'var(--amber-light)', fontSize: '0.85rem', marginBottom: '10px' }}>⏳ Preparing photo...</p>}
      {photoError && <p role="alert" style={{ textAlign: 'center', color: '#fca5a5', fontSize: '0.85rem', marginBottom: '10px' }}>{photoError}</p>}

      <p style={{
        color: 'var(--text-secondary)',
        fontSize: '0.85rem',
        marginBottom: '14px',
        textAlign: 'center',
        opacity: 0.7,
      }}>
        ↕️ Drag the beer emoji or use ▲▼ to reorder
      </p>

      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
      >
        <SortableContext items={beers.map((b) => b.id)} strategy={verticalListSortingStrategy}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {beers.map((beer, index) => (
              <SortableBeerCard
                key={beer.id}
                beer={beer}
                index={index}
                beerEmoji={beerEmojis[index % beerEmojis.length]}
                beersLength={beers.length}
                updateBeer={updateBeer}
                removeBeer={removeBeer}
                moveBeer={moveBeer}
                needsConfirm={needsConfirm(beer)}
                setPhoto={setPhoto}
                clearPhoto={clearPhoto}
                labelStatus={labelStatuses[beer.id]}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
