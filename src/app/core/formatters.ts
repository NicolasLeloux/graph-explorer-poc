import { FieldFormat, situationDef } from './graph-schema';

const dateFormat = new Intl.DateTimeFormat('fr-BE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});
const amountFormat = new Intl.NumberFormat('fr-BE', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});
const compactAmountFormat = new Intl.NumberFormat('fr-BE', {
  style: 'currency',
  currency: 'EUR',
  notation: 'compact',
  maximumFractionDigits: 1,
});
const numberFormat = new Intl.NumberFormat('fr-BE');

export const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

export function formatValue(value: unknown, format: FieldFormat = 'text'): string {
  if (isEmpty(value)) {
    return '—';
  }
  switch (format) {
    case 'date': {
      const t = Date.parse(String(value));
      return Number.isNaN(t) ? String(value) : dateFormat.format(t);
    }
    case 'amount':
      return amountFormat.format(Number(value));
    case 'number':
      return numberFormat.format(Number(value));
    case 'situation':
      return situationDef(value).label;
    case 'score':
      return `${Math.round(Number(value))} / 100`;
    default:
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
}

export const formatCompactAmount = (amount: number) => compactAmountFormat.format(amount);

/** « 1 voisin ajouté », « 3 voisins ajoutés ». */
export const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count > 1 ? pluralForm : singular}`;

export const isPastDate = (value: unknown) => {
  if (isEmpty(value)) return false;
  const t = Date.parse(String(value));
  return !Number.isNaN(t) && t < Date.now();
};
