import { formatMoney } from '@owewell/shared';
import type { ExpenseEditDifference } from '../lib/expenseEditDifferences';
import { Icon } from './Icon';

interface Review {
  description: string;
  amountCents: number;
  editedDescription: string;
  editedAmountCents: number;
  changedAgain: boolean;
  rows: ExpenseEditDifference[] | null;
}

export function expenseEditReview({
  description,
  amountCents,
  editedDescription,
  editedAmountCents,
  changedAgain,
  rows,
}: Review) {
  const change = changedAgain ? 'changed again' : 'changed while you were offline';
  const title = `“${editedDescription}” ${change}`;
  const actions = { confirmLabel: 'Apply mine', cancelLabel: 'Keep theirs' };
  const versions = `The tab shows “${description}” for ${formatMoney(amountCents)}. Your edit is “${editedDescription}” for ${formatMoney(editedAmountCents)}.`;
  if (!rows) {
    return {
      ...actions,
      title,
      body: `${versions} A full comparison is unavailable. Applying your edit replaces the expense and its split. Keeping theirs discards your edit.`,
    };
  }

  const delta = editedAmountCents - amountCents;
  const renamed = description !== editedDescription;
  const heading = delta && !renamed ? 'Which total is right?' : 'Which version is right?';
  return {
    ...actions,
    title: `${heading} ${title}`,
    body: (
      <>
        {renamed ? 'This expense' : description} {change}.{' '}
        {renamed ? (
          versions
        ) : delta === 0 ? (
          <>
            Both versions total <strong>{formatMoney(amountCents)}</strong>.
          </>
        ) : (
          <>
            Your edit {delta > 0 ? 'adds' : 'removes'} <strong>{formatMoney(Math.abs(delta))}</strong>{' '}
            {delta > 0 ? 'to' : 'from'} the group’s total.
          </>
        )}
      </>
    ),
    comparison: {
      heading,
      subtitle: `${editedDescription} · Offline edit`,
      content: <ExpenseEditComparison rows={rows} />,
    },
  };
}

function ExpenseEditComparison({ rows }: { rows: ExpenseEditDifference[] }) {
  return (
    <>
      <table className="offline-changes tnum">
        <caption className="sr-only">What changed</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Change</span>
            </th>
            <th scope="col">
              Current tab<span className="sr-only"> (In the ledger)</span>
            </th>
            <th scope="col">Your edit</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ label, ledger, edit }, index) => (
            <tr key={index}>
              <th scope="row">{label}</th>
              <td>{ledger}</td>
              <td>{edit}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="offline-caution">
        <Icon name="alert" size={16} />
        Applying your edit replaces the current expense and its split. Keeping theirs discards your edit.
      </p>
    </>
  );
}
