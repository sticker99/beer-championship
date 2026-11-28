// Browser side of label reading. Every failure leaves manual entry working.
import type { LabelDetails } from './labelReader';

export type LabelStatus = 'reading' | 'filled' | 'unreadable' | 'failed' | 'unavailable';

export const LABEL_MESSAGES: Record<LabelStatus, string> = {
  reading: '🔎 Reading label...',
  filled: '✨ Filled from the label. Please check it.',
  unreadable: 'Couldn’t make out the label. Type the details in.',
  failed: 'Label reading didn’t work this time. Type the details, or retake the photo.',
  unavailable: 'Auto-fill isn’t available. Type the details in.',
};

export async function fetchLabelDetails(photo: Blob): Promise<{ status: LabelStatus; details?: LabelDetails }> {
  try {
    const res = await fetch('/api/beer/identify', {
      method: 'POST',
      headers: { 'Content-Type': 'image/jpeg' },
      body: photo,
    });
    const data = await res.json();
    if (!res.ok) return { status: data.unavailable ? 'unavailable' : 'failed' };
    if (!data.name && !data.brewery && !data.type) return { status: 'unreadable' };
    return { status: 'filled', details: data };
  } catch {
    return { status: 'failed' };
  }
}

export function fillBlankFields<T extends LabelDetails>(beer: T, details: LabelDetails): T {
  return {
    ...beer,
    name: beer.name || details.name,
    brewery: beer.brewery || details.brewery,
    type: beer.type || details.type,
  };
}
