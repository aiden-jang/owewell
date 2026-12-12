import { Avatar } from './Avatar';
import { SelectField } from './SelectField';
import { expenseSplitHint } from '../lib/expenseSplitHint';
import { expenseShareCaption } from '../lib/expenseSharePreview';
import { useEffect, type FormEvent, type ReactNode } from 'react';
import { ExpenseExtras } from './ExpenseExtras';
import { writeSplitPreference } from '../lib/splitPreference';
import {
  EntryAmount,
  DescriptionField,
  FormError,
  PayerSelect,
  SubmitButton,
  inputClass,
} from './FormFields';
import {
  formatMoney as fmt,
  computeEditedSplit,
  computeSplit,
  currencySymbol,
  dollarsToCents,
  type SplitMethod,
} from '@owewell/shared';
import { expensesApi, type Expense } from '../lib/expenses';
import { updateAmountInput } from '../lib/format';
import type { GroupMember } from '../lib/groups';
import { SPLIT_METHODS, splitMethodHint, splitMethodUnit } from '../lib/splitMethods';
import { useTotalExpenseDraft } from '../lib/useTotalExpenseDraft';
import { saveExpense } from '../lib/saveExpense';
import type { QueuedCreate, QueuedEdit } from '../lib/outbox';

interface Props {
  groupId: string;
  ownerId?: string | undefined;
  members: GroupMember[];
  /** Handed the saved expense so the caller can show it without waiting on a refetch. */
  onCreated: (expense: Expense) => void;
  /** When set, the form edits this expense in place instead of creating a new one. */
  editing?: Expense;
  /** Prefill a new expense from an old one while keeping today as the date. */
  template?: Expense;
  correction?: QueuedCreate | QueuedEdit | undefined;
  correctionConflict?: boolean;
  draftKey?: string | undefined;
  /**
   * Called instead of onCreated when the write could not leave the device and was queued.
   *
   * A separate callback rather than a flag on onCreated: the caller has to say something different
   * ("waiting for signal", not "added"), and nothing exists on the server yet to hand back.
   */
  onQueued?: (description: string) => void;
  onPendingChange?: (pending: boolean) => void;
}

export function AddExpenseForm({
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
  const symbol = currencySymbol();
  const {
    source,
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
    amount,
    setAmount,
    method,
    setMethod,
    selected,
    setSelected,
    values,
    setValues,
    baseVersion,
    recovery,
  } = useTotalExpenseDraft(groupId, members, editing, template, !!correction, draftKey);
  useEffect(() => {
    onPendingChange?.(submitting);
    return () => onPendingChange?.(false);
  }, [submitting, onPendingChange]);

  function clearAfterCreate(): void {
    setDescription('');
    setAmount('');
    setValues({});
    setMethod('EQUAL');
    setNote('');
  }

  function toggle(userId: string): void {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) next.delete(userId);
      else next.add(userId);
      return next;
    });
  }

  function buildParticipants(chosen: GroupMember[]): { userId: string; value?: number }[] {
    return chosen.map((m) => {
      if (method === 'EQUAL') return { userId: m.userId };
      const raw = (values[m.userId] ?? '').trim();
      if (method === 'EXACT') {
        const cents = dollarsToCents(raw);
        if (cents < 0) throw new Error('negative amount');
        return { userId: m.userId, value: cents };
      }
      if (method === 'PERCENT') {
        const pct = Number(raw);
        if (!Number.isFinite(pct) || pct < 0) throw new Error('bad percent');
        return { userId: m.userId, value: Math.round(pct * 100) };
      }
      const weight = Number(raw);
      if (!Number.isInteger(weight) || weight <= 0) throw new Error('bad share');
      return { userId: m.userId, value: weight };
    });
  }

  async function onSubmit(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (submitting || correctionConflict) return;
    setError(null);

    const trimmedDescription = description.trim();
    if (!trimmedDescription) {
      setError('Add a short description.');
      return;
    }

    let amountCents: number;
    try {
      amountCents = dollarsToCents(amount);
    } catch {
      setError('Enter a valid amount.');
      return;
    }
    if (amountCents <= 0) {
      setError('Amount must be more than zero.');
      return;
    }

    if (!members.some((m) => m.userId === payerId)) {
      setError('Choose who paid from the current group members.');
      return;
    }
    const chosen = members.filter((m) => selected.has(m.userId));
    if (chosen.length === 0) {
      setError('Pick at least one person.');
      return;
    }

    let participants: { userId: string; value?: number }[];
    try {
      participants = buildParticipants(chosen);
    } catch {
      setError('Check the values for each person.');
      return;
    }

    // Custom splits have to reconcile before we save, otherwise the group's math is wrong from the
    // start. The live hint already shows the running total; this stops a submit that doesn't add up.
    if (method === 'EXACT') {
      const sum = participants.reduce((acc, p) => acc + (p.value ?? 0), 0);
      if (sum !== amountCents) {
        setError(`The amounts need to add up to ${fmt(amountCents)}. Right now they total ${fmt(sum)}.`);
        return;
      }
    }
    if (method === 'PERCENT') {
      const bps = participants.reduce((acc, p) => acc + (p.value ?? 0), 0);
      if (bps !== 10000) {
        setError(`The percentages need to add up to 100%. Right now they total ${(bps / 100).toFixed(2)}%.`);
        return;
      }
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
          amountCents,
          payerId,
          splitMethod: method,
          participants,
          category,
          date,
          note: note.trim(),
        },
        amountCents,
        kinds: { create: 'expense', edit: 'edit' },
        create: expensesApi.create,
        update: expensesApi.update,
        canQueue: onQueued != null,
        failureMessage: 'Could not save the expense.',
      });
      if (outcome.status === 'failed') {
        setError(outcome.message);
        return;
      }
      recovery.finish();
      if (!editing) {
        writeSplitPreference(
          groupId,
          method,
          chosen.map((member) => member.userId),
        );
        clearAfterCreate();
      }
      if (outcome.status === 'queued') onQueued?.(trimmedDescription);
      else onCreated(outcome.expense);
    } finally {
      setSubmitting(false);
    }
  }

  const chosen = members.filter((member) => selected.has(member.userId));
  const splitHint = expenseSplitHint(method, amount, values, chosen, fmt);
  const shares = (() => {
    try {
      const cents = dollarsToCents(amount);
      if (cents <= 0 || chosen.length === 0) return null;
      const participants = buildParticipants(chosen);
      return editing
        ? computeEditedSplit(method, cents, participants, editing)
        : computeSplit(method, cents, participants);
    } catch {
      return null;
    }
  })();

  const shareOf = new Map((shares ?? []).map((s) => [s.userId, s.owedCents]));
  const caption = expenseShareCaption(method, shares, chosen.length, ownerId, !!editing);

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="entry-form space-y-3.5">
      <fieldset disabled={submitting} className="entry-fields min-w-0 space-y-3.5">
        <EntryAmount
          label="Amount"
          value={amount}
          onChange={setAmount}
          caption={
            !amount && chosen.length && ownerId ? 'Your share appears as you enter an amount.' : caption
          }
        />
        <label className="entry-field">
          What was it for?
          <DescriptionField
            value={description}
            onChange={setDescription}
            placeholder="Dinner, groceries, the usual…"
          />
        </label>
        <div className="entry-pair">
          <label className="entry-field">
            Paid by
            <PayerSelect members={members} value={payerId} onChange={setPayerId} />
          </label>
          <label className="entry-field">
            Split
            <SelectField
              value={method}
              onChange={(e) => setMethod(e.target.value as SplitMethod)}
              className={inputClass}
              aria-label="Split method"
            >
              {SPLIT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </SelectField>
          </label>
        </div>

        {method !== 'EQUAL' && <p className="-mt-1 text-xs text-muted">{splitMethodHint(method)}</p>}

        <fieldset className="entry-participants">
          <legend>
            <span>Split between</span>
            <span className="text-xs text-muted">
              {chosen.length} {chosen.length === 1 ? 'person' : 'people'}
            </span>
          </legend>
          {members.map((m) => (
            <div key={m.userId} className="entry-person">
              <label>
                <Avatar name={m.displayName} size="sm" />
                <span>
                  {m.displayName}
                  {ownerId === m.userId && (
                    <span aria-hidden className="text-muted">
                      {' '}
                      (you)
                    </span>
                  )}
                </span>
                <input type="checkbox" checked={selected.has(m.userId)} onChange={() => toggle(m.userId)} />
              </label>
              {method !== 'EQUAL' && selected.has(m.userId) && (
                <div className="entry-allocation">
                  <input
                    value={values[m.userId] ?? ''}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const update = (value: string) => setValues((prev) => ({ ...prev, [m.userId]: value }));
                      if (method === 'EXACT') updateAmountInput(raw, update);
                      else update(raw);
                    }}
                    placeholder="0"
                    inputMode="decimal"
                    enterKeyHint="next"
                    aria-label={
                      method === 'EXACT'
                        ? `Amount for ${m.displayName}`
                        : method === 'PERCENT'
                          ? `Percent for ${m.displayName}`
                          : `Shares for ${m.displayName}`
                    }
                    className="w-24 rounded-lg border border-line bg-field px-2 py-1.5 text-right outline-none focus:border-accent"
                  />
                  <span className="text-sm text-muted">
                    {method === 'EXACT' ? symbol : splitMethodUnit(method)}
                  </span>
                  {/* Shares and percentages are abstractions; this is the dollars they come to. */}
                  <span className="tnum text-right text-sm text-muted">
                    {shareOf.has(m.userId) ? fmt(shareOf.get(m.userId)!) : ''}
                  </span>
                </div>
              )}
            </div>
          ))}
        </fieldset>

        {splitHint && (
          <p className={`text-right text-sm tabular-nums ${splitHint.tone}`} aria-live="polite">
            {splitHint.text}
          </p>
        )}

        <ExpenseExtras
          date={date}
          setDate={setDate}
          category={category}
          setCategory={setCategory}
          note={note}
          setNote={setNote}
          expanded={!!source}
        />
        {method === 'EQUAL' && shares && new Set(shares.map((share) => share.owedCents)).size > 1 && (
          <p className="text-xs leading-relaxed text-muted">
            The total needs a rounding cent. The saved expense will show who has it.
          </p>
        )}
      </fieldset>
      {!correctionConflict && (
        <>
          <FormError message={error} />
          <SubmitButton submitting={submitting}>{editing ? 'Save changes' : 'Add expense'}</SubmitButton>
        </>
      )}
    </form>
  );
}
