import { Link } from 'react-router-dom';
import { UtensilsCrossed } from 'lucide-react';

interface BrandLogoProps {
  /** 'light' para usarlo sobre fotos o fondos oscuros. */
  tone?: 'default' | 'light';
  to?: string;
  /** Sin enlace: el logo solo se muestra y no lleva a ninguna parte. */
  static?: boolean;
  className?: string;
}

/** Logo de SDReservas: se coloca siempre en la esquina superior izquierda de cada pantalla. */
export default function BrandLogo({ tone = 'default', to = '/', static: isStatic = false, className = '' }: BrandLogoProps) {
  if (isStatic) {
    return (
      <span
        className={`inline-flex select-none items-center gap-2 ${tone === 'light' ? 'text-white' : 'text-brand-primary'} ${className}`}
      >
        <UtensilsCrossed className="h-7 w-7" aria-hidden="true" />
        <span className="font-serif text-2xl font-bold tracking-tight">SDReservas</span>
      </span>
    );
  }

  return (
    <Link
      to={to}
      aria-label="SDReservas, ir al inicio"
      className={`inline-flex items-center gap-2 transition-opacity hover:opacity-80 ${
        tone === 'light' ? 'text-white' : 'text-brand-primary'
      } ${className}`}
    >
      <UtensilsCrossed className="h-7 w-7" aria-hidden="true" />
      <span className="font-serif text-2xl font-bold tracking-tight">SDReservas</span>
    </Link>
  );
}
