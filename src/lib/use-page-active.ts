"use client";

import { useEffect, useState } from "react";

/**
 * Monitora se a aba/janela do thistakOS® está ativa e visível.
 * Quando o usuário sai da tela (troca de aba, minimiza ou muda para outro app),
 * retorna `false` para pausar 100% dos serviços, timers, rAF e conexões SSE,
 * retomando e atualizando tudo automaticamente ao voltar.
 */
export function usePageActive(): boolean {
  const [active, setActive] = useState<boolean>(true);

  useEffect(() => {
    const update = () => {
      const visible = document.visibilityState === "visible";
      setActive(visible);
    };

    update();
    document.addEventListener("visibilitychange", update);
    window.addEventListener("focus", update);
    return () => {
      document.removeEventListener("visibilitychange", update);
      window.removeEventListener("focus", update);
    };
  }, []);

  return active;
}
