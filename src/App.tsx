import { lazy, Suspense, useEffect, useRef } from 'react';
import { Navigate, Routes, Route, useLocation, useParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from './app/hooks';
import { signIn, signOut } from './features/auth/store/authSlice';
import { isRestaurantOpen } from './lib/restaurantHours';
import { getMyReservations, mapReservation } from './lib/api/reservations';
import { hydrateReservations } from './features/reservations/store/reservationsSlice';
import { getCurrentUser } from './lib/api/auth';
import { API_UNAUTHORIZED_EVENT, ApiError } from './lib/api/client';

import Footer from './features/home/components/Footer';

const HomeView = lazy(() => import('./features/home/HomeView'));
const BookingView = lazy(() => import('./features/booking/BookingView'));
const LoginView = lazy(() => import('./features/auth/LoginView'));
const AdminLoginView = lazy(() => import('./features/auth/AdminLoginView'));
const RegisterView = lazy(() => import('./features/auth/RegisterView'));
const AdminRegisterView = lazy(() => import('./features/auth/AdminRegisterView'));
const AdminView = lazy(() => import('./features/admin/AdminView'));
const ReceptionView = lazy(() => import('./features/reception/ReceptionView'));
const WaiterView = lazy(() => import('./features/waiter/WaiterView'));

function AdminRoute() {
  const auth = useAppSelector((state) => state.auth);
  const location = useLocation();
  if (!auth.isAuthenticated) return <Navigate to="/login/admin" replace state={{ returnTo: location.pathname }} />;
  if (auth.role !== 'admin') return <Navigate to="/" replace />;
  return <AdminView />;
}

function HomeRoute() {
  const auth = useAppSelector((state) => state.auth);
  return auth.isAuthenticated && auth.role === 'admin'
    ? <Navigate to="/admin" replace />
    : <HomeView />;
}

function AdminPreviewRoute() {
  const auth = useAppSelector((state) => state.auth);
  if (!auth.isAuthenticated || auth.role !== 'admin') return <Navigate to="/login/admin" replace />;
  return <HomeView preview />;
}

function ReceptionRoute() {
  const auth = useAppSelector((state) => state.auth);
  const restaurants = useAppSelector((state) => state.admin.restaurants);
  const location = useLocation();
  const { restaurantId } = useParams();
  if (!auth.isAuthenticated) return <Navigate to="/login" replace state={{ returnTo: location.pathname }} />;
  if (auth.role !== 'admin' && auth.role !== 'receptionist') return <Navigate to="/" replace />;
  if (auth.role === 'receptionist' && auth.restaurantId !== restaurantId) return <Navigate to="/" replace />;
  if (auth.role === 'receptionist' && !isRestaurantOpen(restaurants.find((restaurant) => restaurant.id === restaurantId))) {
    return <Navigate to="/login/admin" replace state={{ accessMessage: 'El restaurante está fuera de horario.' }} />;
  }
  return <ReceptionView />;
}

function WaiterRoute() {
  const auth = useAppSelector((state) => state.auth);
  const restaurants = useAppSelector((state) => state.admin.restaurants);
  const location = useLocation();
  const { restaurantId } = useParams();
  if (!auth.isAuthenticated) return <Navigate to="/login" replace state={{ returnTo: location.pathname }} />;
  if (auth.role !== 'admin' && auth.role !== 'waiter') return <Navigate to="/" replace />;
  if (auth.role === 'waiter' && auth.restaurantId !== restaurantId) return <Navigate to="/" replace />;
  if (auth.role === 'waiter' && !isRestaurantOpen(restaurants.find((restaurant) => restaurant.id === restaurantId))) {
    return <Navigate to="/login/admin" replace state={{ accessMessage: 'El restaurante está fuera de horario.' }} />;
  }
  return <WaiterView />;
}

function SessionSync() {
  const dispatch = useAppDispatch();
  const token = useAppSelector((state) => state.auth.token);
  const restaurantId = useAppSelector((state) => state.auth.restaurantId);
  // Se lee al validar la sesión, sin ser dependencia: cambiarlo no debe revalidarla.
  const restaurantIdRef = useRef(restaurantId);
  useEffect(() => {
    restaurantIdRef.current = restaurantId;
  }, [restaurantId]);

  useEffect(() => {
    const handleUnauthorized = () => dispatch(signOut());
    window.addEventListener(API_UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(API_UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [dispatch]);

  /**
   * Al cargar la app (o cambiar de token) valida la sesión y, para clientes, trae sus
   * reservas. Antes un `ref` evitaba repetir la validación, pero con el doble montaje de
   * React en desarrollo la anulaba: tras recargar nunca se pedían `/reservations/mine` y
   * «Mis reservas» mostraba la copia vieja del navegador. Además, cualquier error (p. ej.
   * un corte de red) cerraba la sesión; ahora solo la cierra un 401.
   */
  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    const roleMap = {
      CLIENTE: 'customer',
      ADMIN: 'admin',
      RECEPCIONISTA: 'receptionist',
      MESERO: 'waiter',
    } as const;

    getCurrentUser(token)
      .then(async ({ user }) => {
        if (cancelled) return;
        const role = roleMap[user.rol];
        dispatch(signIn({
          token,
          userId: user.id,
          email: user.email,
          userName: user.nombre,
          role,
          restaurantId: restaurantIdRef.current ?? undefined,
        }));
        if (role === 'customer') {
          try {
            const { reservas } = await getMyReservations(token);
            if (!cancelled) dispatch(hydrateReservations(reservas.map((item) => mapReservation(item, user.nombre))));
          } catch {
            // Sin conexión se conserva la copia local; no es motivo para cerrar la sesión.
          }
        }
      })
      .catch((error) => {
        if (!cancelled && error instanceof ApiError && error.status === 401) dispatch(signOut());
      });

    return () => {
      cancelled = true;
    };
  }, [dispatch, token]);

  return null;
}

function App() {
  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 font-sans">
      <SessionSync />
      <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-brand-secondary text-sm text-gray-500">Cargando...</div>}>
        <Routes>
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<LoginView />} />
          <Route path="/login/admin" element={<AdminLoginView />} />
          <Route path="/register" element={<RegisterView />} />
          <Route path="/register/admin" element={<AdminRegisterView />} />
          <Route path="/admin" element={<AdminRoute />} />
          <Route path="/admin/vista-cliente" element={<AdminPreviewRoute />} />
          <Route path="/recepcion/:restaurantId" element={<ReceptionRoute />} />
          <Route path="/mesero/:restaurantId" element={<WaiterRoute />} />
          <Route path="/restaurant/:id" element={<BookingView />} />
        </Routes>
      </Suspense>
      <Footer />
    </div>
  );
}

export default App;
