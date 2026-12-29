"use client";

import { useEffect, useRef } from "react";

/** No celular as abas passam da largura: leva a aba aberta para a parte visível, sem mover a página. */
export function RolarAteAbaAtiva({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const caixa = ref.current;
    const ativa = caixa?.querySelector<HTMLElement>('[aria-current="step"]');
    if (caixa && ativa) caixa.scrollLeft = ativa.offsetLeft - (caixa.clientWidth - ativa.offsetWidth) / 2;
  });
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
