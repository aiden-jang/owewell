import { useId } from 'react';
import { currencySymbol, dollarsToCents, formatMoney } from '@owewell/shared';
import { normalizeAmountInput, updateAmountInput } from '../lib/format';
import type { GroupMember } from '../lib/groups';
import { Icon } from './Icon';
import { SelectField } from './SelectField';

export interface ItemDraft {
  name: string;
  amount: string;
  participantIds: Set<string>;
  payerId: string;
  expanded: boolean;
}

export function ReceiptPayer({
  members,
  value,
  label,
  onChange,
}: {
  members: GroupMember[];
  value: string;
  label: string;
  onChange: (id: string) => void;
}) {
  const known = members.some((member) => member.userId === value);
  return (
    <SelectField value={known ? value : ''} onChange={(e) => onChange(e.target.value)} aria-label={label}>
      {!known && (
        <option value="" disabled>
          Choose who paid
        </option>
      )}
      {members.map((member) => (
        <option key={member.userId} value={member.userId}>
          {member.displayName}
        </option>
      ))}
    </SelectField>
  );
}

export function ReceiptAmount({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (amount: string) => void;
}) {
  return (
    <span className="receipt-money">
      <span aria-hidden>{currencySymbol()}</span>
      <input
        aria-label={label}
        inputMode="decimal"
        enterKeyHint="next"
        placeholder="0.00"
        value={value}
        style={{ inlineSize: `${Math.max(4, value.length)}ch` }}
        onChange={(e) => updateAmountInput(e.target.value, onChange)}
        onBlur={() => onChange(normalizeAmountInput(value))}
      />
    </span>
  );
}

function lineSummary(item: ItemDraft, members: GroupMember[], payerId: string) {
  const names = members.filter((m) => item.participantIds.has(m.userId)).map((m) => m.displayName);
  const payer = members.find((m) => m.userId === item.payerId);
  if (!payer) return 'Choose who paid';
  if (!names.length) return 'Choose who shared this item';
  const participants = names.length > 2 ? `${names.length} people` : names.join(' & ');
  const paidBy = item.payerId !== payerId ? ` · Paid by ${payer.displayName}` : '';
  let each = '';
  // A remainder can go to different people when the receipt gets its ID.
  if (names.length > 1 && item.amount) {
    try {
      const cents = dollarsToCents(item.amount);
      if (Number.isSafeInteger(cents) && cents > 0 && cents % names.length === 0)
        each = ` · ${formatMoney(cents / names.length)} each`;
    } catch {
      // Let someone finish typing a decimal before previewing its split.
    }
  }
  return participants + each + paidBy;
}

export function ReceiptItem({
  item,
  number,
  members,
  payerId,
  update,
  toggle,
  remove,
}: {
  item: ItemDraft;
  number: number;
  members: GroupMember[];
  payerId: string;
  update: (patch: Partial<ItemDraft>) => void;
  toggle: (id: string) => void;
  remove: (() => void) | undefined;
}) {
  const detailsId = useId();
  const label = `Item ${number}`;
  return (
    <div className="receipt-item">
      <div className="receipt-line">
        <span className="receipt-number" aria-hidden>
          {number}
        </span>
        <div className="min-w-0">
          <input
            value={item.name}
            onChange={(e) => update({ name: e.target.value })}
            placeholder={label}
            aria-label={`${label} name`}
            className="receipt-name"
            enterKeyHint="next"
          />
          <small id={`${detailsId}-summary`}>{lineSummary(item, members, payerId)}</small>
        </div>
        <label>
          <ReceiptAmount
            label={`${label} amount`}
            value={item.amount}
            onChange={(amount) => update({ amount })}
          />
        </label>
        <button
          type="button"
          aria-label={`${label} split and payer`}
          aria-expanded={item.expanded}
          aria-controls={detailsId}
          aria-describedby={`${detailsId}-summary`}
          onClick={() => update({ expanded: !item.expanded })}
        >
          <Icon name={item.expanded ? 'chevron-down' : 'chevron-right'} size={16} />
        </button>
      </div>
      <div id={detailsId} hidden={!item.expanded} className="receipt-assignment">
        <fieldset>
          <legend>Split between</legend>
          <div className="flex flex-wrap gap-1">
            {members.map((m) => (
              <label key={m.userId}>
                <input
                  type="checkbox"
                  checked={item.participantIds.has(m.userId)}
                  onChange={() => toggle(m.userId)}
                />
                <span>{m.displayName}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="receipt-payer">
          <label>
            Paid by
            <ReceiptPayer
              members={members}
              value={item.payerId}
              label={`${label} paid by`}
              onChange={(id) => update({ payerId: id })}
            />
          </label>
          {remove && (
            <button type="button" aria-label={`Remove item ${number}`} onClick={remove}>
              <Icon name="trash" size={16} /> Remove
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
