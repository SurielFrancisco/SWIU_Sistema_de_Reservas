import { combineReducers, configureStore, type UnknownAction } from '@reduxjs/toolkit';
import authReducer, { hydrateAuth, signIn, signOut, type AuthState } from '@/features/auth/store/authSlice';
import reservationsReducer, {
  hydrateReservations,
  type ReservationDetails,
} from '@/features/reservations/store/reservationsSlice';
import adminReducer, { hydrateAdmin, type AdminState } from '@/features/admin/store/adminSlice';

const PERSISTENCE_KEY = 'sdreservas-state';

interface PersistedState {
  auth?: AuthState;
  reservations?: ReservationDetails[];
  admin?: AdminState;
}

const loadPersistedState = (): PersistedState | null => {
  try {
    const value = window.localStorage.getItem(PERSISTENCE_KEY);
    return value ? (JSON.parse(value) as PersistedState) : null;
  } catch {
    return null;
  }
};

const appReducer = combineReducers({
  auth: authReducer,
  reservations: reservationsReducer,
  admin: adminReducer,
});

type AppState = ReturnType<typeof appReducer>;

/**
 * Quita los datos de la cuenta anterior: sus reservas y la copia de sus restaurantes.
 * El borrador de reserva (restaurante, fecha, mesa elegida) no es personal y se conserva.
 */
const withoutUserData = (state: AppState): AppState => ({
  ...state,
  reservations: { ...state.reservations, reservations: [] },
  admin: { restaurants: [], employees: [] },
});

/**
 * Antes, cerrar sesión solo vaciaba `auth`: las reservas y restaurantes de la cuenta
 * seguían en memoria y en `localStorage`. El siguiente usuario del navegador veía
 * «Mis reservas» de la persona anterior y el plano marcaba mesas ocupadas por ellas.
 * Se limpian al cerrar sesión (botón, 401 o sesión inválida) y al entrar con otra cuenta.
 */
const rootReducer = (state: AppState | undefined, action: UnknownAction): AppState => {
  if (state) {
    // Otra cuenta sin haber cerrado la anterior. Una sesión guardada sin `userId`
    // (versiones anteriores) cuenta como distinta; renovar la misma sesión no limpia nada.
    const switchingAccount =
      signIn.match(action) &&
      state.auth.isAuthenticated &&
      Boolean(action.payload.userId) &&
      action.payload.userId !== state.auth.userId;
    if (signOut.match(action) || switchingAccount) {
      return appReducer(withoutUserData(state), action);
    }
  }
  return appReducer(state, action);
};

export const store = configureStore({ reducer: rootReducer });

const persistedState = loadPersistedState();
if (persistedState?.auth) {
  store.dispatch(hydrateAuth(persistedState.auth));
}
// Solo se restauran datos de usuario si había una sesión abierta: así se descartan los que
// dejaron versiones anteriores, que no los limpiaban al cerrar sesión.
if (persistedState?.auth?.isAuthenticated) {
  if (persistedState.reservations) {
    store.dispatch(hydrateReservations(persistedState.reservations));
  }
  if (persistedState.admin) {
    store.dispatch(hydrateAdmin(persistedState.admin));
  }
}

store.subscribe(() => {
  const state = store.getState();
  window.localStorage.setItem(
    PERSISTENCE_KEY,
    JSON.stringify({ auth: state.auth, reservations: state.reservations.reservations, admin: state.admin }),
  );
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
