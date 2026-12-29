import { useId } from "react";
import { Sparkles } from "lucide-react";

/**
 * Símbolo da inteligência artificial, sempre colorido: marca todo botão, título
 * e resultado que passa pela IA. As quatro cores têm contraste acima de 3:1 nos
 * temas claro e escuro.
 */
export function IconeIa({ className }: { className?: string }) {
  const cores = useId();
  return (
    <Sparkles
      aria-hidden="true"
      data-icone-ia=""
      stroke={`url(#${cores})`}
      fill={`url(#${cores})`}
      fillOpacity={0.3}
      className={className}
    >
      <defs>
        {/* em coordenadas do desenho: os traços retos não têm área para um gradiente relativo */}
        <linearGradient id={cores} gradientUnits="userSpaceOnUse" x1="5" y1="5" x2="19" y2="19">
          <stop offset="0" stopColor="#0284c7" />
          <stop offset="0.45" stopColor="#9333ea" />
          <stop offset="0.75" stopColor="#db2777" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
    </Sparkles>
  );
}
