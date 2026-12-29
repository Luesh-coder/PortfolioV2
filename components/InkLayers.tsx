'use client';

import { useEffect, useRef } from 'react';
import { startInk } from '@/lib/ink/engine';

// Type lands like ink: a blot that draws itself in to the letterform. Each filter is one step of that
// (blur and roughen the shape, then harden its edge again); `inkIn` in base.css walks through them.
const STEPS: [blur: number, rough: number][] = [[0.5, 1.5], [1.4, 5], [2.8, 10], [5, 18], [8.5, 30], [13, 46]];

/** The fixed background: sky, ink canvases and camera texture. */
export function InkLayers() {
  const ink = useRef<HTMLCanvasElement>(null);
  const specks = useRef<HTMLCanvasElement>(null);
  const ash = useRef<HTMLCanvasElement>(null);
  const haze = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ink.current || !specks.current || !ash.current || !haze.current) return;
    return startInk({ ink: ink.current, specks: specks.current, ash: ash.current, haze: haze.current });
  }, []);

  return (
    <>
      <div className="sky" aria-hidden="true" />
      <div ref={haze} className="haze" aria-hidden="true" />
      <canvas ref={ink} id="ink" className="layer" aria-hidden="true" />
      <canvas ref={specks} id="specks" className="layer" aria-hidden="true" />
      <canvas ref={ash} id="ash" className="layer" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />
      <svg className="defs" width="0" height="0" aria-hidden="true">
        {STEPS.map(([blur, rough], i) => (
          <filter key={i} id={`ink-${i + 1}`} x="-15%" y="-60%" width="130%" height="220%" colorInterpolationFilters="sRGB">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="3" seed={i + 3} result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={rough} xChannelSelector="R" yChannelSelector="G" />
            <feGaussianBlur stdDeviation={blur} />
            <feColorMatrix values={`1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 14 -${i > 3 ? 4.4 : 5.6}`} />
          </filter>
        ))}
      </svg>
    </>
  );
}
