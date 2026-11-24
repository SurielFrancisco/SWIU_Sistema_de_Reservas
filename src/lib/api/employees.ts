import { apiFetch } from './client';

export type EmployeeRole = 'RECEPCIONISTA' | 'MESERO';
export interface ApiEmployee { id: string; email: string; nombre: string; rol: EmployeeRole; activo: boolean }

export const getEmployees = (token: string, restaurantId: string) =>
  apiFetch<{ empleados: ApiEmployee[] }>(`/restaurants/${restaurantId}/employees`, { token });
export const createEmployee = (token: string, restaurantId: string, input: { nombre: string; email: string; password: string; rol: EmployeeRole }) =>
  apiFetch<{ empleado: ApiEmployee }>(`/restaurants/${restaurantId}/employees`, { method: 'POST', token, body: JSON.stringify(input) });
export const updateEmployee = (token: string, employeeId: string, input: Partial<Pick<ApiEmployee, 'rol' | 'activo'>>) =>
  apiFetch<{ empleado: ApiEmployee }>(`/employees/${employeeId}`, { method: 'PATCH', token, body: JSON.stringify(input) });
