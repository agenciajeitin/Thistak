"use client";

import { useEffect, useState, type RefObject } from "react";
import { loadMaskAlpha, placeClock, type MaskAlpha } from "./client";

export interface ClockPlacementState {
  topPct: number;
  scaleFactor: number;
  hasOcclusion: boolean;
  ready: boolean;
}

/**
 * Calcula, com as dimensões reais da tela e da fonte, a altura e a escala em que
 * o relógio fica 100% legível com a base encaixada atrás do assunto.
 * Recalcula ao redimensionar a janela, trocar fonte/estilo ou trocar de máscara.
 */
export function useClockPlacement(
  maskSrc: string | null,
  containerRef: RefObject<HTMLElement | null>,
  clockRef: RefObject<HTMLElement | null>,
  layoutKey: string,
  fallbackTopPct = 10,
  minTopPct = 5
): ClockPlacementState {
  const [state, setState] = useState<ClockPlacementState>({
    topPct: Math.max(fallbackTopPct, minTopPct),
    scaleFactor: 1,
    hasOcclusion: false,
    ready: false
  });

  useEffect(() => {
    let cancelled = false;
    let mask: MaskAlpha | null = null;
    let maskSettled = !maskSrc;
    let raf = 0;

    const compute = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const container = containerRef.current;
        const clock = clockRef.current;
        if (cancelled || !container || !clock || !maskSettled) return;
        const r = mask
          ? placeClock(mask, container, clock, minTopPct)
          : { topPct: Math.max(fallbackTopPct, minTopPct), scaleFactor: 1, hasOcclusion: false };
        setState((prev) =>
          prev.ready &&
          prev.topPct === r.topPct &&
          prev.scaleFactor === r.scaleFactor &&
          prev.hasOcclusion === r.hasOcclusion
            ? prev
            : { topPct: r.topPct, scaleFactor: r.scaleFactor, hasOcclusion: r.hasOcclusion, ready: true }
        );
      });
    };

    setState((prev) => ({ ...prev, ready: false }));
    if (maskSrc) {
      loadMaskAlpha(maskSrc)
        .then((m) => {
          mask = m;
        })
        .catch(() => {
          mask = null;
        })
        .finally(() => {
          maskSettled = true;
          compute();
        });
    } else {
      compute();
    }

    const ro = new ResizeObserver(compute);
    if (containerRef.current) ro.observe(containerRef.current);
    if (clockRef.current) ro.observe(clockRef.current);
    void document.fonts?.ready.then(compute);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [maskSrc, layoutKey, fallbackTopPct, minTopPct, containerRef, clockRef]);

  return state;
}
