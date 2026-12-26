import type { ReactNode, Ref } from 'react';
import { QUICK_SPLIT_LIMITS } from '@owewell/core';
import type { DraftPerson } from '../lib/quickSplitDraft';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { SelectField } from './SelectField';

interface Props {
  people: DraftPerson[];
  named: DraftPerson[];
  payerId: string;
  youId: string;
  splitPayers: boolean;
  nameById: (id: string) => string;
  onPayer: (id: string) => void;
  onName: (id: string, name: string) => void;
  onRemove: (id: string) => void;
  senderRef: Ref<HTMLInputElement>;
}

export function QuickSplitPeople({
  people,
  named,
  payerId,
  youId,
  splitPayers,
  nameById,
  onPayer,
  onName,
  onRemove,
  senderRef,
}: Props): ReactNode {
  return (
    <>
      <div className="split-section-heading">
        <h2>Who’s splitting?</h2>
        <label className="split-payer">
          <span>{splitPayers ? 'Default payer' : 'Paid by'}</span>
          <SelectField
            value={payerId}
            onChange={(event) => onPayer(event.target.value)}
            aria-label="Who paid?"
            disabled={!named.length}
          >
            {!named.length && <option value="">—</option>}
            {named.map((person) => (
              <option key={person.id} value={person.id}>
                {nameById(person.id)}
              </option>
            ))}
          </SelectField>
        </label>
      </div>
      <div className="split-people">
        {people.map((person, index) => {
          const name = person.name.trim();
          const label = nameById(person.id);
          const self = person.id === youId;
          const paid = person.id === payerId;
          return (
            <div key={person.id} className="split-person">
              {self && name && label !== 'You' ? (
                <span className="split-you">You</span>
              ) : name ? (
                <Avatar name={person.name} size="sm" />
              ) : (
                <span className="split-person-placeholder">
                  <Icon name="users" size={15} />
                </span>
              )}
              <input
                ref={self ? senderRef : undefined}
                maxLength={QUICK_SPLIT_LIMITS.name}
                value={person.name}
                onChange={(event) => onName(person.id, event.target.value)}
                placeholder={`Person ${index + 1}`}
                aria-label={`Person ${index + 1} name`}
              />
              {name && label.startsWith(name + ' (') && (
                <span className="split-name-index">{label.slice(name.length)}</span>
              )}
              {name && !splitPayers && (
                <button
                  type="button"
                  className="split-payer-choice"
                  aria-label={paid ? `Paid by ${label}` : `Set payer to ${label}`}
                  aria-pressed={paid}
                  onClick={() => onPayer(person.id)}
                >
                  <span>
                    {paid ? (
                      <>
                        <Icon name="check" size={14} /> Paid
                      </>
                    ) : (
                      'Set payer'
                    )}
                  </span>
                </button>
              )}
              {people.length > 2 && (
                <button
                  type="button"
                  onClick={() => onRemove(person.id)}
                  className="icon-button"
                  aria-label={`Remove person ${index + 1}`}
                >
                  <Icon name="x" size={15} />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
