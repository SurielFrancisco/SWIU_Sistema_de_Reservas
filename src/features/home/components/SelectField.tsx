import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}

/** Select con flecha propia y separación del borde (el nativo la pega al borde). */
export default function SelectField({ label, value, onChange, children }: SelectFieldProps) {
  return (
    <label className="flex items-center gap-2.5 text-sm text-gray-500">
      {label}
      <span className="relative inline-flex">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 cursor-pointer appearance-none rounded-full border border-gray-200 bg-white py-0 pl-5 pr-11 text-sm font-medium text-brand-primary outline-none transition-colors hover:border-gray-300 focus:border-brand-primary"
        >
          {children}
        </select>
        <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" aria-hidden="true" />
      </span>
    </label>
  );
}
