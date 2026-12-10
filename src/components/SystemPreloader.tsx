"use client";

import React, { useEffect, useState } from "react";

interface SystemPreloaderProps {
  hydrated: boolean;
  backgroundReady: boolean;
}

type BootPhase = "entering" | "visible" | "exiting" | "done";

export function SystemPreloader({ hydrated, backgroundReady }: SystemPreloaderProps) {
  const [fontsReady, setFontsReady] = useState(false);
  const [minFadeInDone, setMinFadeInDone] = useState(false);
  const [phase, setPhase] = useState<BootPhase>("entering");

  useEffect(() => {
    let mounted = true;
    const finishFonts = () => mounted && setFontsReady(true);

    // Garante sempre um fade-in suave ao abrir (nunca aparece de forma abrupta)
    const raf = requestAnimationFrame(() => {
      if (mounted) setPhase("visible");
    });
    const minTimer = window.setTimeout(() => {
      if (mounted) setMinFadeInDone(true);
    }, 640);

    if (document.fonts?.ready) {
      void document.fonts.ready.then(finishFonts).catch(finishFonts);
    } else {
      finishFonts();
    }

    return () => {
      mounted = false;
      cancelAnimationFrame(raf);
      window.clearTimeout(minTimer);
    };
  }, []);

  // Só inicia o fade-out quando fontes, estado e papel de parede estiverem 100% prontos
  useEffect(() => {
    if (phase !== "visible") return;
    if (!fontsReady || !hydrated || !backgroundReady || !minFadeInDone) return;
    setPhase("exiting");
  }, [phase, fontsReady, hydrated, backgroundReady, minFadeInDone]);

  // Desmonta após o fade-out suave terminar completamente
  useEffect(() => {
    if (phase !== "exiting") return;
    const doneTimer = window.setTimeout(() => setPhase("done"), 660);
    return () => window.clearTimeout(doneTimer);
  }, [phase]);

  if (phase === "done") return null;

  return (
    <div
      className={`system-preloader ${
        phase === "visible" ? "is-visible" : phase === "exiting" ? "is-exiting" : ""
      }`}
      role="status"
      aria-live="polite"
      aria-label="Carregando thistakOS"
    >
      <div className="preloader-backdrop" aria-hidden="true" />
      <div className="preloader-brand-wrap" aria-label="thistakOS">
        <span className="preloader-brand-text">
          thistakOS<sup>®</sup>
        </span>
      </div>
    </div>
  );
}
