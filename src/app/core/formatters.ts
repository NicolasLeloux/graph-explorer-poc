import { FieldFormat } from './graph-schema';

const dateFormat = new Intl.DateTimeFormat('fr-BE', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'UTC',
});
const numberFormat = new Intl.NumberFormat('fr-BE');

export const isEmpty = (v: unknown) => v === null || v === undefined || v === '';

/** Met en forme une valeur. Les statuts sont traduits par l'appelant, qui connaît la catégorie. */
export function formatValue(value: unknown, format: FieldFormat = 'text'): string {
  if (isEmpty(value)) {
    return '—';
  }
  switch (format) {
    case 'date': {
      const t = Date.parse(String(value));
      return Number.isNaN(t) ? String(value) : dateFormat.format(t);
    }
    case 'number':
      return numberFormat.format(Number(value));
    default:
      return typeof value === 'object' ? JSON.stringify(value) : String(value);
  }
}

export const formatNumber = (n: number) => numberFormat.format(n);

/** « 1 voisin ajouté », « 3 voisins ajoutés ». */
export const plural = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${formatNumber(count)} ${count > 1 ? pluralForm : singular}`;

export const isPastDate = (value: unknown) => {
  if (isEmpty(value)) return false;
  const t = Date.parse(String(value));
  return !Number.isNaN(t) && t < Date.now();
};
