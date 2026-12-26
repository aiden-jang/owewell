import { Icon } from './Icon';
import { ReceiptAmount, ReceiptItem, ReceiptPayer, type ItemDraft } from './ReceiptItem';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { formatMoney as fmt, dollarsToCents } from '@owewell/shared';
import { expensesApi, type Expense } from '../lib/expenses';
import type { GroupMember } from '../lib/groups';
import { receiptSharePreview } from '../lib/expenseSharePreview';
import { CategoryPicker } from './CategoryPicker';
import { DateField, DescriptionField, FormError, NoteField, SubmitButton } from './FormFields';
import { useExpenseDraft } from '../lib/useExpenseDraft';
import { saveExpense } from '../lib/saveExpense';
import type { QueuedCreate, QueuedEdit } from '../lib/outbox';
import { readExpenseEditorDraft } from '../lib/expenseEditorDraft';
import { useExpenseEditorRecovery } from '../lib/useExpenseEditorRecovery';

function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

interface Props {
  groupId: string;
  ownerId?: string | undefined;
  members: GroupMember[];
  /** Handed the saved expense so the caller can show it without waiting on a refetch. */
  onCreated: (expense: Expense) => void;
  /** When set (an ITEMIZED expense), the form edits that receipt in place. */
  editing?: Expense;
  /** Prefill a new receipt from an old one while keeping today as the date. */
  template?: Expense;
  correction?: QueuedCreate | QueuedEdit | undefined;
  correctionConflict?: boolean;
  draftKey?: string | undefined;
  /** Called instead of onCreated when the write could not leave the device and was queued. */
  onQueued?: (description: string) => void;
  onPendingChange?: (pending: boolean) => void;
}

export function AddItemizedExpenseForm({
  groupId,
  ownerId,
  members,
  onCreated,
  onQueued,
  onPendingChange,
  editing,
  template,
  correction,
  correctionConflict = false,
  draftKey,
}: Props): ReactNode {
  const [stored] = useState(() => readExpenseEditorDraft(draftKey));
  const restored = stored?.input.mode === 'itemized' ? stored : null;
  const input = stored?.input.mode === 'itemized' ? stored.input : null;
  const {
    source,
    defaultPayer,
    description,
    setDescription,
    payerId,
    setPayerId,
    date,
    setDate,
    category,
    setCategory,
    note,
    setNote,
    error,
    setError,
    submitting,
    setSubmitting,
  } = useExpenseDraft(members, editing, template, !!correction, restored?.fields);
  useEffect(() => {
    onPendingChange?.(submitting);
    return () => onPendingChange?.(false);
  }, [submitting, onPendingChange]);
  const memberIds = new Set(members.map((m) => m.userId));
  const initialItems = (): ItemDraft[] =>
    source?.items && source.items.length > 0
      ? source.items.map((it) => ({
          expanded: false,
          name: it.name,
          amount: centsToInput(it.amountCents),
          participantIds: new Set(
            it.participantIds.filter((id) => members.some((member) => member.userId === id)),
          ),
          payerId: it.payerId && (correction || memberIds.has(it.payerId)) ? it.payerId : defaultPayer,
        }))
      : [{ expanded: true, name: '', amount: '', participantIds: memberIds, payerId: defaultPayer }];
  const [tax, setTax] = useState(input?.tax ?? (source?.taxCents ? centsToInput(source.taxCents) : ''));
  const [tip, setTip] = useState(input?.tip ?? (source?.tipCents ? centsToInput(source.tipCents) : ''));
  const [items, setItems] = useState<ItemDraft[]>(() =>
    input
      ? input.items.map((item) => ({
          ...item,
          expanded: !item.name || !item.amount,
          participantIds: new Set(item.participantIds),
        }))
      : initialItems(),
  );
  const baseVersion = restored?.baseVersion ?? editing?.version;
  const recovery = useExpenseEditorRecovery(
    draftKey,
    {
      fields: { description, payerId, date, category, note },
      input: {
        mode: 'itemized',
        tax,
        tip,
        // Opening an assignment by itself must never create a recoverable draft.
        items: items.map(({ name, amount, payerId, participantIds }) => ({
          name,
          amount,
          payerId,
          participantIds: [...participantIds],
        })),
      },
      baseVersion,
    },
    restored,
  );

  const { totalCents, caption, evenCaption } = receiptSharePreview(
    items,
    tax,
    tip,
    memberIds,
    ownerId,
    editing?.id,
  );

  function clearAfterCreate(): void {
    setDescription('');
    setTax('');
    setTip('');
    setNote('');
    setItems([{ expanded: true, name: '', amount: '', participantIds: memberIds, payerId }]);
  }

  function updateItem(index: number, patch: Partial<ItemDraft>): void {
    setItems((prev) => prev.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function toggleParticipant(index: number, userId: string): void {
    setItems((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;
        const next = new Set(item.participantIds);
        if (next.has(userId)) next.delete(userId);
        else next.add(userId);
        return { ...item, participantIds: next };
      }),
    );
  }

  const lines = useRef<HTMLDivElement>(null);
  const focusLine = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (focusLine.current === null) return;
    lines.current?.querySelectorAll<HTMLInputElement>('.receipt-name')[focusLine.current]?.focus();
    focusLine.current = null;
  }, [items.length]);

  function addItem(): void {
    focusLine.current = items.length;
    setItems((prev) => [
      ...prev.map((item) =>
        item.name.trim() && item.amount && item.participantIds.size ? { ...item, expanded: false } : item,
      ),
      { expanded: true, name: '', amount: '', participantIds: memberIds, payerId },
    ]);
  }

  function removeItem(index: number): void {
    focusLine.current = Math.min(index, items.length - 2);
    setItems((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== index)));
  }

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (submitting || correctionConflict) return;
    setError(null);

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setError('Add a name for this receipt.');
      return;
    }

    if (!memberIds.has(payerId) || items.some((item) => item.payerId && !memberIds.has(item.payerId))) {
      setError('Choose who paid from the current group members.');
      return;
    }

    let payloadItems: { name: string; amountCents: number; participantIds: string[]; payerId?: string }[];
    try {
      payloadItems = items.map((item) => {
        const amountCents = dollarsToCents(item.amount);
        const participantIds = [...item.participantIds].filter((id) => memberIds.has(id));
        if (amountCents <= 0 || !item.name.trim() || participantIds.length === 0) {
          throw new Error('invalid item');
        }
        return {
          name: item.name.trim(),
          amountCents,
          participantIds,
          ...(item.payerId ? { payerId: item.payerId } : {}),
        };
      });
    } catch {
      setError('Each item needs a name, an amount, and at least one person.');
      return;
    }

    let taxCents: number;
    let tipCents: number;
    try {
      taxCents = tax.trim() ? dollarsToCents(tax) : 0;
      tipCents = tip.trim() ? dollarsToCents(tip) : 0;
    } catch {
      setError('Check the tax and tip amounts.');
      return;
    }

    setSubmitting(true);
    try {
      const outcome = await saveExpense({
        groupId,
        ownerId,
        attempt: recovery.attempt,
        onAttempt: recovery.rememberAttempt,
        onCorrectionQueued: recovery.clearSavedDraft,
        editing: editing && baseVersion !== undefined ? { ...editing, version: baseVersion } : editing,
        correction,
        base: {
          description: trimmedDescription,
          payerId,
          taxCents,
          tipCents,
          items: payloadItems,
          category,
          date,
          note: note.trim(),
        },
        amountCents: payloadItems.reduce((sum, i) => sum + i.amountCents, 0) + taxCents + tipCents,
        kinds: { create: 'itemized', edit: 'edit-itemized' },
        create: expensesApi.createItemized,
        update: expensesApi.updateItemized,
        canQueue: onQueued != null,
        failureMessage: 'Could not save the receipt.',
      });
      if (outcome.status === 'failed') {
        setError(outcome.message);
        return;
      }
      recovery.finish();
      if (!editing) clearAfterCreate();
      if (outcome.status === 'queued') onQueued?.(trimmedDescription);
      else onCreated(outcome.expense);
    } finally {
      setSubmitting(false);
    }
  }

  const total = totalCents === null ? '—' : fmt(totalCents);
  const summary = items.some((item) => item.expanded) ? caption : (evenCaption ?? caption);

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="entry-form receipt-form">
      <fieldset disabled={submitting} className="entry-fields min-w-0">
        <div className="receipt-pair">
          <label>
            Description
            <DescriptionField value={description} onChange={setDescription} />
          </label>
          <label>
            Paid by
            <ReceiptPayer members={members} value={payerId} label="Paid by" onChange={setPayerId} />
          </label>
        </div>
        <div ref={lines} className="receipt-items">
          {items.map((item, index) => (
            <ReceiptItem
              key={index}
              item={item}
              number={index + 1}
              members={members}
              payerId={payerId}
              update={(patch) => updateItem(index, patch)}
              toggle={(id) => toggleParticipant(index, id)}
              remove={items.length > 1 ? () => removeItem(index) : undefined}
            />
          ))}
          <button type="button" className="receipt-add" onClick={addItem}>
            <Icon name="plus" size={16} /> Add item
          </button>
        </div>
        <div className="receipt-pair">
          <label>
            Tax
            <ReceiptAmount label="Tax" value={tax} onChange={setTax} />
          </label>
          <label>
            Tip
            <ReceiptAmount label="Tip" value={tip} onChange={setTip} />
          </label>
        </div>

        <div className="receipt-result tnum" aria-live="polite">
          <span>
            Receipt total
            <small>{summary ?? (totalCents ? 'Items, tax and tip' : 'Add a line item')}</small>
          </span>
          <strong>{total}</strong>
        </div>
        <details className="receipt-more">
          <summary>
            Category, date &amp; note <Icon name="chevron-down" size={16} />
          </summary>
          <div className="space-y-3">
            <CategoryPicker value={category} onChange={setCategory} />
            <DateField value={date} onChange={setDate} />
            <NoteField value={note} onChange={setNote} />
          </div>
        </details>
      </fieldset>
      {!correctionConflict && (
        <>
          <FormError message={error} />
          <SubmitButton submitting={submitting}>
            {editing ? 'Save changes' : 'Add receipt'}
            {totalCents !== null && totalCents > 0 && <span aria-hidden> · {total}</span>}
          </SubmitButton>
        </>
      )}
    </form>
  );
}
