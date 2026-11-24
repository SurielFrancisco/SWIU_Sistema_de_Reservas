import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  Flag,
  LayoutDashboard,
  LogOut,
  Moon,
  Store,
  User,
  UserCog,
  X,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/app/hooks';
import { signIn, signOut, type AuthState } from '@/features/auth/store/authSlice';
import { getReputation, type ReputationSummary } from '@/lib/api/reputation';
import { updateCurrentUser } from '@/lib/api/auth';
import { ApiError } from '@/lib/api/client';

const roleLabels: Record<AuthState['role'], string> = {
  customer: 'Cliente',
  admin: 'Administrador',
  receptionist: 'Recepción',
  waiter: 'Mesero',
};

const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || '?';

const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError) return error.details?.[0]?.mensaje ?? error.message;
  return error instanceof Error ? error.message : fallback;
};

const itemClass =
  'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-gray-700 transition-colors hover:bg-brand-secondary';

const inputClass =
  'h-11 w-full rounded-xl border border-border bg-white px-4 text-sm outline-none transition-colors focus:border-brand-primary';

function Avatar({ name, size = 'md' }: { name: string; size?: 'md' | 'lg' }) {
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full border border-border bg-brand-secondary font-serif font-medium text-brand-primary ${
        size === 'lg' ? 'h-14 w-14 text-xl' : 'h-11 w-11 text-base'
      }`}
    >
      {initialsOf(name)}
    </span>
  );
}

function Message({ error, success }: { error?: string; success?: string }) {
  if (!error && !success) return null;
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={`mt-4 border-l-2 py-0.5 pl-3 text-sm font-medium ${
        error ? 'border-red-700 text-red-700' : 'border-emerald-700 text-emerald-800'
      }`}
    >
      {error || success}
    </p>
  );
}

function Modal({ title, subtitle, onClose, children }: { title: string; subtitle?: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 12, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        className="my-auto w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl md:p-8"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl font-medium text-brand-primary">{title}</h2>
            {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="rounded-full p-2 text-gray-500 transition-colors hover:text-brand-primary"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

/** Icono de usuario con menú desplegable y perfil editable. Lo usan cliente y administrador. */
export default function UserMenu() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const dispatch = useAppDispatch();
  const auth = useAppSelector((state) => state.auth);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportMessage, setReportMessage] = useState('');
  const [isDark, setIsDark] = useState(() => localStorage.getItem('sdreservas-theme') === 'dark');
  const [reputation, setReputation] = useState<ReputationSummary | null>(null);

  // Formulario de datos personales
  const [name, setName] = useState(auth.userName);
  const [email, setEmail] = useState(auth.email);
  const [emailPassword, setEmailPassword] = useState('');
  const [dataError, setDataError] = useState('');
  const [dataSuccess, setDataSuccess] = useState('');
  const [savingData, setSavingData] = useState(false);

  // Formulario de contraseña
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    localStorage.setItem('sdreservas-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    setName(auth.userName);
    setEmail(auth.email);
  }, [auth.userName, auth.email]);

  useEffect(() => {
    if (!auth.token || auth.role !== 'customer') {
      setReputation(null);
      return;
    }
    getReputation(auth.token).then(setReputation).catch(() => setReputation(null));
  }, [auth.token, auth.role]);

  useEffect(() => {
    if (!profileOpen) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setProfileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [profileOpen]);

  const isStaff = auth.role === 'receptionist' || auth.role === 'waiter';
  const emailChanged = email.trim().toLowerCase() !== auth.email;
  const nameChanged = name.trim() !== auth.userName;

  const refreshSession = (user: { id: string; email: string; nombre: string }) =>
    dispatch(signIn({
      token: auth.token,
      userId: user.id,
      email: user.email,
      userName: user.nombre,
      role: auth.role,
      restaurantId: auth.restaurantId ?? undefined,
    }));

  const openProfile = () => {
    setName(auth.userName);
    setEmail(auth.email);
    setEmailPassword('');
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setDataError('');
    setDataSuccess('');
    setPasswordError('');
    setPasswordSuccess('');
    setProfileModalOpen(true);
    setProfileOpen(false);
  };

  const saveData = async (event: FormEvent) => {
    event.preventDefault();
    setDataError('');
    setDataSuccess('');
    if (!auth.token) {
      setDataError('Inicia sesión para editar tu perfil.');
      return;
    }
    if (name.trim().length < 2) {
      setDataError('El nombre debe tener al menos 2 caracteres.');
      return;
    }
    if (emailChanged && !emailPassword) {
      setDataError('Escribe tu contraseña actual para cambiar el correo.');
      return;
    }
    const input: { nombre?: string; email?: string; passwordActual?: string } = {};
    if (nameChanged) input.nombre = name.trim();
    if (emailChanged) {
      input.email = email.trim().toLowerCase();
      input.passwordActual = emailPassword;
    }
    setSavingData(true);
    try {
      const { user } = await updateCurrentUser(auth.token, input);
      refreshSession(user);
      setEmailPassword('');
      setDataSuccess('Datos actualizados.');
    } catch (error) {
      setDataError(errorMessage(error, 'No se pudo actualizar el perfil.'));
    } finally {
      setSavingData(false);
    }
  };

  const savePassword = async (event: FormEvent) => {
    event.preventDefault();
    setPasswordError('');
    setPasswordSuccess('');
    if (!auth.token) {
      setPasswordError('Inicia sesión para cambiar tu contraseña.');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Las contraseñas no coinciden.');
      return;
    }
    setSavingPassword(true);
    try {
      await updateCurrentUser(auth.token, { password: newPassword, passwordActual: currentPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Contraseña actualizada.');
    } catch (error) {
      setPasswordError(errorMessage(error, 'No se pudo cambiar la contraseña.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const submitReport = () => {
    if (!reportMessage.trim()) return;
    const reports = JSON.parse(localStorage.getItem('sdreservas-error-reports') ?? '[]') as unknown[];
    reports.push({
      message: reportMessage.trim(),
      email: auth.email,
      createdAt: new Date().toISOString(),
    });
    localStorage.setItem('sdreservas-error-reports', JSON.stringify(reports));
    setReportMessage('');
    setReportModalOpen(false);
  };

  const logout = () => {
    const loginPath = auth.role === 'customer' ? '/login' : '/login/admin';
    dispatch(signOut());
    setProfileOpen(false);
    navigate(loginPath, { replace: true });
  };

  const goTo = (path: string) => {
    setProfileOpen(false);
    navigate(path);
  };

  const onAdminPanel = pathname.startsWith('/admin') && !pathname.startsWith('/admin/vista-cliente');

  return (
    <>
      <div className="relative">
        <button
          type="button"
          onClick={() => {
            if (!auth.isAuthenticated) {
              navigate('/login');
              return;
            }
            setProfileOpen((open) => !open);
          }}
          aria-label={auth.isAuthenticated ? 'Abrir menú de usuario' : 'Iniciar sesión'}
          aria-haspopup={auth.isAuthenticated ? 'menu' : undefined}
          aria-expanded={auth.isAuthenticated ? profileOpen : undefined}
          className="flex h-9 w-9 items-center justify-center rounded-full border border-gray-200/50 bg-white/50 text-brand-primary shadow-sm backdrop-blur-md transition-all hover:bg-white hover:shadow-md sm:h-10 sm:w-10"
        >
          {auth.isAuthenticated ? (
            <span className="font-serif text-sm font-medium sm:text-base">{initialsOf(auth.userName)}</span>
          ) : (
            <User className="h-4 w-4 sm:h-5 sm:w-5" />
          )}
        </button>

        <AnimatePresence>
          {profileOpen && auth.isAuthenticated && (
            <>
              <button
                type="button"
                aria-label="Cerrar menú"
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setProfileOpen(false)}
              />
              <motion.div
                role="menu"
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.98 }}
                className="absolute right-0 z-50 mt-3 w-80 rounded-2xl border border-border bg-card p-2 shadow-xl"
              >
                <div className="flex items-center gap-3 px-3 py-3">
                  <Avatar name={auth.userName} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-brand-primary">{auth.userName}</p>
                    <p className="truncate text-xs text-gray-500">{auth.email}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      {roleLabels[auth.role]}
                      {reputation && ` · Reputación ${reputation.reputacion.toFixed(2)} (${reputation.nivel})`}
                    </p>
                  </div>
                </div>

                <div className="border-t border-border pt-1">
                  <button type="button" role="menuitem" onClick={openProfile} className={itemClass}>
                    <UserCog className="h-4 w-4" /> Mi perfil
                  </button>
                  {auth.role === 'customer' && (
                    <button type="button" role="menuitem" onClick={() => goTo('/?reservas=1')} className={itemClass}>
                      <CalendarDays className="h-4 w-4" /> Mis reservas
                    </button>
                  )}
                  {auth.role === 'admin' && (
                    onAdminPanel ? (
                      <button type="button" role="menuitem" onClick={() => goTo('/admin/vista-cliente')} className={itemClass}>
                        <Store className="h-4 w-4" /> Vista cliente
                      </button>
                    ) : (
                      <button type="button" role="menuitem" onClick={() => goTo('/admin')} className={itemClass}>
                        <LayoutDashboard className="h-4 w-4" /> Panel administrador
                      </button>
                    )
                  )}
                </div>

                <div className="mt-1 border-t border-border pt-1">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={isDark}
                    onClick={() => setIsDark((dark) => !dark)}
                    className={`${itemClass} justify-between`}
                  >
                    <span className="flex items-center gap-3">
                      <Moon className="h-4 w-4" /> Modo oscuro
                    </span>
                    <span
                      aria-hidden="true"
                      className={`relative h-5 w-9 rounded-full transition-colors ${isDark ? 'bg-brand-primary' : 'bg-gray-300'}`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-[#fff] shadow transition-transform ${isDark ? 'translate-x-4' : ''}`}
                      />
                    </span>
                  </button>
                  {auth.role !== 'admin' && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => { setReportModalOpen(true); setProfileOpen(false); }}
                      className={itemClass}
                    >
                      <Flag className="h-4 w-4" /> Reportar un error
                    </button>
                  )}
                </div>

                <div className="mt-1 border-t border-border pt-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={logout}
                    className={`${itemClass} hover:bg-red-50 hover:text-red-700`}
                  >
                    <LogOut className="h-4 w-4" /> Cerrar sesión
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {profileModalOpen && (
          <Modal title="Mi perfil" subtitle={roleLabels[auth.role]} onClose={() => setProfileModalOpen(false)}>
            <div className="mb-8 flex items-center gap-4">
              <Avatar name={auth.userName} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-medium text-brand-primary">{auth.userName}</p>
                <p className="truncate text-sm text-gray-500">{auth.email}</p>
              </div>
            </div>

            <form onSubmit={saveData} noValidate>
              <h3 className="font-serif text-xl font-medium">Datos personales</h3>
              <div className="mt-4 space-y-4">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-600">Nombre</span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    autoComplete="name"
                    readOnly={isStaff}
                    disabled={isStaff}
                    className={`${inputClass} disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500`}
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-600">Correo electrónico</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    readOnly={isStaff}
                    disabled={isStaff}
                    className={`${inputClass} disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500`}
                  />
                  {isStaff && (
                    <span className="mt-1.5 block text-xs text-gray-500">Tu nombre y correo los administra el administrador del restaurante.</span>
                  )}
                </label>
                {emailChanged && (
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-gray-600">Contraseña actual</span>
                    <input
                      type="password"
                      value={emailPassword}
                      onChange={(event) => setEmailPassword(event.target.value)}
                      autoComplete="current-password"
                      className={inputClass}
                    />
                    <span className="mt-1.5 block text-xs text-gray-500">Es necesaria para confirmar el cambio de correo.</span>
                  </label>
                )}
              </div>
              <Message error={dataError} success={dataSuccess} />
              {!isStaff && (
              <button
                type="submit"
                disabled={savingData || (!nameChanged && !emailChanged)}
                className="mt-5 h-11 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
              >
                {savingData ? 'Guardando…' : 'Guardar datos'}
              </button>
              )}
            </form>

            {isStaff && (
              <p className="mt-10 border-t border-border pt-6 text-sm text-gray-500">
                Por seguridad, tu contraseña solo puede ser cambiada por el administrador del restaurante.
              </p>
            )}
            {!isStaff && (
            <form onSubmit={savePassword} noValidate className="mt-10 border-t border-border pt-8">
              <h3 className="font-serif text-xl font-medium">Contraseña</h3>
              <div className="mt-4 space-y-4">
                <label className="block">
                  <span className="mb-2 block text-sm font-medium text-gray-600">Contraseña actual</span>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(event) => setCurrentPassword(event.target.value)}
                    autoComplete="current-password"
                    className={inputClass}
                  />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-gray-600">Nueva contraseña</span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      autoComplete="new-password"
                      className={inputClass}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-2 block text-sm font-medium text-gray-600">Confirmar</span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      autoComplete="new-password"
                      className={inputClass}
                    />
                  </label>
                </div>
              </div>
              <Message error={passwordError} success={passwordSuccess} />
              <button
                type="submit"
                disabled={savingPassword || !currentPassword || !newPassword}
                className="mt-5 h-11 rounded-full border border-border bg-white px-6 text-sm font-medium text-brand-primary transition-colors hover:border-gray-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {savingPassword ? 'Guardando…' : 'Cambiar contraseña'}
              </button>
            </form>
            )}
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {reportModalOpen && (
          <Modal
            title="Reportar un error"
            subtitle="Describe qué ocurrió y cómo reproducirlo."
            onClose={() => setReportModalOpen(false)}
          >
            <textarea
              value={reportMessage}
              onChange={(event) => setReportMessage(event.target.value)}
              rows={5}
              className="w-full resize-none rounded-xl border border-border bg-white p-4 text-sm outline-none transition-colors focus:border-brand-primary"
              placeholder="Ej. No pude completar una reserva..."
            />
            <button
              type="button"
              onClick={submitReport}
              disabled={!reportMessage.trim()}
              className="mt-5 h-11 rounded-full bg-brand-primary px-6 text-sm font-medium text-white transition-colors hover:bg-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              Guardar reporte
            </button>
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
