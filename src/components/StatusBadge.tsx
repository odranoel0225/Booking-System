import { getToneClasses } from '../utils';

interface StatusBadgeProps {
  value: string;
}

export function StatusBadge({ value }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-xs font-semibold leading-none ${getToneClasses(
        value
      )}`}
    >
      {value}
    </span>
  );
}
