// A small bridge so any component can ask the ink engine for a burst without importing it.

export const BURST_EVENT = 'ink:burst';

/** x/y are document coordinates (clientX/Y plus scroll), r is the burst's reach in px, delay is in ms. */
export type BurstDetail = { x: number; y: number; r: number; delay?: number };

export function requestBurst(detail: BurstDetail) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<BurstDetail>(BURST_EVENT, { detail }));
}
