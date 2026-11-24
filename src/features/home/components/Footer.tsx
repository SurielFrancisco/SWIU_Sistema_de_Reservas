import { Link, useLocation } from 'react-router-dom';
import BrandLogo from '@/components/BrandLogo';
import { CalendarCheck, CreditCard, ShieldCheck } from 'lucide-react';
import { MastercardLogo, VisaLogo } from '@/features/reservations/components/PaymentModal';

const linkClass = 'text-sm text-gray-500 transition-colors hover:text-brand-primary';

export default function Footer() {
  const { pathname } = useLocation();
  const isHome = pathname === '/' || pathname === '/admin/vista-cliente';
  return (
    <footer className="mt-24 border-t border-border bg-white/60">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:grid-cols-4 lg:px-8">
        <div>
          <BrandLogo />
          <p className="mt-4 max-w-xs text-sm leading-relaxed text-gray-500">
            Reserva tu mesa en los mejores restaurantes en segundos. Sin llamadas, sin esperas.
          </p>
        </div>

        <nav aria-label="Explorar">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Explorar</h3>
          <ul className="mt-4 space-y-3">
            {isHome ? (
              <>
                <li><button type="button" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })} className={linkClass}>Inicio</button></li>
                <li><button type="button" onClick={() => document.getElementById('restaurants')?.scrollIntoView({ behavior: 'smooth' })} className={linkClass}>Todos los restaurantes</button></li>
              </>
            ) : (
              <>
                <li><Link to="/" className={linkClass}>Inicio</Link></li>
                <li><Link to="/" className={linkClass}>Todos los restaurantes</Link></li>
              </>
            )}
            <li><Link to="/?reservas=1" className={linkClass}>Mis reservas</Link></li>
          </ul>
        </nav>

        <nav aria-label="Cuenta">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Cuenta</h3>
          <ul className="mt-4 space-y-3">
            <li><Link to="/login" className={linkClass}>Iniciar sesión</Link></li>
            <li><Link to="/register" className={linkClass}>Crear cuenta</Link></li>
            <li><Link to="/login/admin" className={linkClass}>Soy restaurante</Link></li>
          </ul>
        </nav>

        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">Reserva con confianza</h3>
          <ul className="mt-4 space-y-3 text-sm text-gray-500">
            <li className="flex items-center gap-2"><CalendarCheck className="h-4 w-4 text-brand-primary" /> Confirmación inmediata</li>
            <li className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-brand-primary" /> Pagos seguros</li>
            <li className="flex items-center gap-2"><CreditCard className="h-4 w-4 text-brand-primary" /> Pago con tarjeta</li>
          </ul>
          <div className="mt-4 flex items-center gap-2">
            <span className="flex h-7 items-center rounded border border-gray-200 bg-white px-2"><VisaLogo className="h-4" /></span>
            <span className="flex h-7 items-center rounded border border-gray-200 bg-white px-2"><MastercardLogo className="h-5" /></span>
          </div>
        </div>
      </div>

      <div className="border-t border-gray-200">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-6 text-xs text-gray-400 sm:flex-row sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} SDReservas. Todos los derechos reservados.</p>
          <p>Hecho con cariño para amantes de la buena mesa.</p>
        </div>
      </div>
    </footer>
  );
}
