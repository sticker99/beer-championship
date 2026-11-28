'use client';

import { useState } from 'react';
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
import { newBeerId, type Beer } from '@/lib/beers';

export type BeerInput = Omit<Beer, 'removed'>;

export const emptyBeer = (): BeerInput => ({ id: newBeerId(), name: '', brewery: '', type: '' });

const beerEmojis = ['🍺', '🍻', '🥂', '🍷', '🥃', '🍾', '🫗', '🍹'];

type EditableField = 'name' | 'brewery' | 'type';

function SortableBeerCard({
  beer,
  index,
  beerEmoji,
  beersLength,
  updateBeer,
  removeBeer,
  moveBeer,
  needsConfirm,
}: {
  beer: BeerInput;
  index: number;
  beerEmoji: string;
  beersLength: number;
  updateBeer: (index: number, field: EditableField, value: string) => void;
  removeBeer: (index: number) => void;
  moveBeer: (index: number, direction: 'up' | 'down') => void;
  needsConfirm: boolean;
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

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 100 : 'auto' as const,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="animate-fade-in"
    >
      <div
        style={{
          display: 'flex',
          gap: '12px',
          alignItems: 'stretch',
          background: isDragging ? 'rgba(245, 158, 11, 0.15)' : 'rgba(0,0,0,0.3)',
          padding: '20px',
          borderRadius: '16px',
          border: isDragging
            ? '2px solid var(--amber)'
            : '1px solid rgba(245, 158, 11, 0.1)',
          animationDelay: `${index * 0.05}s`,
          transition: 'background 0.2s, border-color 0.2s',
        }}
      >
        {/* Drag handle + reorder buttons */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '4px',
            flexShrink: 0,
            minWidth: '44px',
          }}
        >
          <button
            type="button"
            onClick={() => moveBeer(index, 'up')}
            disabled={index === 0}
            style={{
              background: 'none',
              border: 'none',
              color: index === 0 ? 'rgba(254,243,199,0.15)' : 'var(--amber-light)',
              fontSize: '0.9rem',
              cursor: index === 0 ? 'default' : 'pointer',
              padding: '2px 6px',
              borderRadius: '6px',
              transition: 'all 0.2s',
            }}
          >
            ▲
          </button>
          <div
            {...attributes}
            {...listeners}
            style={{
              cursor: 'grab',
              touchAction: 'none',
              fontSize: '1.6rem',
              padding: '4px',
              color: 'rgba(254,243,199,0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="Drag to reorder"
          >
            {beerEmoji}
          </div>
          <button
            type="button"
            onClick={() => moveBeer(index, 'down')}
            disabled={index === beersLength - 1}
            style={{
              background: 'none',
              border: 'none',
              color: index === beersLength - 1 ? 'rgba(254,243,199,0.15)' : 'var(--amber-light)',
              fontSize: '0.9rem',
              cursor: index === beersLength - 1 ? 'default' : 'pointer',
              padding: '2px 6px',
              borderRadius: '6px',
              transition: 'all 0.2s',
            }}
          >
            ▼
          </button>
        </div>

        {/* Beer info inputs */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <input
            className="input-field"
            placeholder={`Beer #${index + 1} Name`}
            value={beer.name}
            onChange={(e) => updateBeer(index, 'name', e.target.value)}
            required
            style={{ fontWeight: 700 }}
          />
          <div style={{ display: 'flex', gap: '10px' }}>
            <input
              className="input-field"
              placeholder="Brewery"
              value={beer.brewery}
              onChange={(e) => updateBeer(index, 'brewery', e.target.value)}
              style={{ flex: 1 }}
            />
            <input
              className="input-field"
              placeholder="Style (e.g. IPA)"
              value={beer.type}
              onChange={(e) => updateBeer(index, 'type', e.target.value)}
              style={{ flex: 1 }}
            />
          </div>
          {confirming && (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', fontSize: '0.85rem', color: '#fca5a5' }}>
              <span>Remove this beer? Its scores will be hidden until you restore it.</span>
              <button type="button" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => removeBeer(index)}>
                Yes, remove
              </button>
              <button type="button" className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '0.8rem' }} onClick={() => setConfirming(false)}>
                Keep it
              </button>
            </div>
          )}
        </div>

        {/* Remove button */}
        {beersLength > 1 && (
          <button
            type="button"
            onClick={() => (needsConfirm ? setConfirming(true) : removeBeer(index))}
            aria-label={`Remove ${beer.name || `beer ${index + 1}`}`}
            className="btn"
            style={{
              background: 'rgba(239, 68, 68, 0.2)',
              color: '#fca5a5',
              padding: '12px',
              borderRadius: '12px',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              fontSize: '1.2rem',
              alignSelf: 'center',
            }}
          >
            ✕
          </button>
        )}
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
}: {
  beers: BeerInput[];
  onChange: (beers: BeerInput[]) => void;
  addPosition: 'start' | 'end';
  needsConfirm?: (beer: BeerInput) => boolean;
  onRemove?: (beer: BeerInput) => void;
}) {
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
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
    </div>
  );
}
