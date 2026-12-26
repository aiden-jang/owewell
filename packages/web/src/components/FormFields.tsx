import { currencySymbol } from '@owewell/shared';
import { normalizeAmountInput, updateAmountInput } from '../lib/format';
import { Button } from './Button';
import { SelectField } from './SelectField';
import { useEffect, useRef, type ReactNode } from 'react';
import type { GroupMember } from '../lib/groups';

/** The one field skin. Every form on the site reads it, so a change here lands everywhere. */
export const inputClass = 'field-control w-full';

export function EntryAmount({
  label,
  value,
  onChange,
  caption,
  inputLabel = label,
  errorId,
  onNext,
  required = true,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  caption?: string;
  inputLabel?: string;
  errorId?: string | undefined;
  onNext?: (() => void) | undefined;
  required?: boolean;
}): ReactNode {
  return (
    <label className="entry-amount">
      <span className="entry-amount-label">{label}</span>
      <span className="entry-amount-value">
        <span aria-hidden>{currencySymbol()}</span>
        <input
          value={value}
          onChange={(event) => updateAmountInput(event.target.value, onChange)}
          onBlur={() => onChange(normalizeAmountInput(value))}
          placeholder="0.00"
          inputMode="decimal"
          enterKeyHint="next"
          onKeyDown={(event) => {
            if (onNext && event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              onNext();
            }
          }}
          aria-label={inputLabel}
          aria-invalid={!!errorId}
          aria-describedby={errorId}
          required={required}
          className="tnum"
          style={{ fontSize: `clamp(1.125rem, ${110 / Math.max(4, value.length)}cqi, var(--amount-size))` }}
        />
      </span>
      {caption && (
        <span aria-live="polite" className="entry-caption">
          {caption}
        </span>
      )}
    </label>
  );
}

export function DescriptionField({
  value,
  onChange,
  placeholder = 'What was it for?',
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}): ReactNode {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      enterKeyHint="next"
      placeholder={placeholder}
      aria-label="What the expense was for"
      required
      className={inputClass}
    />
  );
}

export function PayerSelect({
  members,
  value,
  onChange,
}: {
  members: GroupMember[];
  value: string;
  onChange: (userId: string) => void;
}): ReactNode {
  const hasPayer = members.some((m) => m.userId === value);
  return (
    <SelectField
      value={hasPayer ? value : ''}
      onChange={(e) => onChange(e.target.value)}
      className={inputClass}
      aria-label="Paid by"
    >
      {!hasPayer && (
        <option value="" disabled>
          Choose who paid
        </option>
      )}
      {members.map((m) => (
        <option key={m.userId} value={m.userId}>
          {m.displayName} paid
        </option>
      ))}
    </SelectField>
  );
}

export function DateField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}): ReactNode {
  return (
    <input
      type="date"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label="Date"
      className={inputClass}
    />
  );
}

/* Optional and unlabelled on purpose: a placeholder is enough for a field nobody has to fill, and a
   label would give it the same weight as the amount. */
export function NoteField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}): ReactNode {
  return (
    <input
      value={value}
      onChange={(e) => onChange(e.target.value)}
      maxLength={280}
      placeholder="Add a note (optional)"
      aria-label="Note"
      className={inputClass}
    />
  );
}

export function FormError({ message }: { message: string | null }): ReactNode {
  const errorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message) errorRef.current?.scrollIntoView?.({ block: 'center' });
  }, [message]);
  if (!message) return null;
  return (
    <p ref={errorRef} className="form-error scroll-mb-24 text-sm font-medium text-neg" role="alert">
      {message}
      {message === 'Your sign-in expired. Sign in again, then retry.' && (
        <span className="mt-2 block text-muted">
          Keep this tab open. Your fields stay here while you sign in.
          <a
            href={
              '/sign-in#return_to=' +
              encodeURIComponent(window.location.pathname + window.location.search + window.location.hash)
            }
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 block font-semibold text-accent underline underline-offset-4"
          >
            Sign in again (opens a new tab)
          </a>
        </span>
      )}
    </p>
  );
}

export function SubmitButton({
  submitting,
  children,
}: {
  submitting: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <div className="form-submit-bar">
      <p>Saved expenses update the group’s balances.</p>
      <span role="status" className="sr-only">
        {submitting ? 'Saving…' : ''}
      </span>
      <Button type="submit" disabled={submitting} aria-busy={submitting}>
        {submitting ? 'Saving…' : children}
      </Button>
    </div>
  );
}
