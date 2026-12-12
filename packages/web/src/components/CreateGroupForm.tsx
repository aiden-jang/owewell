import { useRef, type FormEvent } from 'react';
import { GroupArtwork } from './GroupArtwork';
import { Icon } from './Icon';

type Props = {
  name: string;
  nameTouched: boolean;
  busy: boolean;
  error: string | null;
  onNameChange: (name: string) => void;
  onTouch: () => void;
  onSubmit: (event: FormEvent) => void;
};

export function CreateGroupForm({ name, nameTouched, busy, error, onNameChange, onTouch, onSubmit }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const ideas = useRef<HTMLDetailsElement>(null);
  const invalid = nameTouched && !name.trim();
  return (
    <form className="new-group-form" onSubmit={onSubmit}>
      <label htmlFor="new-group-name" className="block text-[0.8125rem] text-muted">
        Group name
      </label>
      <input
        ref={input}
        id="new-group-name"
        required
        readOnly={busy}
        value={name}
        onChange={(e) => onNameChange(e.target.value)}
        onBlur={(event) => {
          // Choosing a suggestion and dismissing the sheet both move focus off the field.
          if (
            event.relatedTarget instanceof Element &&
            event.relatedTarget.closest('.group-ideas, .sheet-header')
          )
            return;
          onTouch();
        }}
        aria-invalid={invalid}
        aria-describedby={invalid ? 'group-name-error' : 'group-name-hint'}
        placeholder="Weekend trip…"
        className="mt-2 w-full rounded-xl border bg-field px-3.5 py-3 text-base"
      />
      {invalid && (
        <p id="group-name-error" className="mt-2 text-sm font-medium text-neg">
          Give the group a name to create it.
        </p>
      )}
      <details ref={ideas} className="group-ideas" open>
        <summary>
          Start with a name
          <span className="inline-flex items-center gap-1 text-xs font-normal text-muted">
            Optional <Icon name="chevron-down" size={14} />
          </span>
        </summary>
        <div className="group-ideas-grid" role="group" aria-label="Group name ideas">
          {['Dinner', 'Trip', 'Home'].map((idea) => (
            <button
              type="button"
              key={idea}
              disabled={busy}
              onClick={() => {
                onNameChange(idea);
                if (ideas.current) ideas.current.open = false;
                input.current?.focus();
              }}
            >
              <GroupArtwork name={idea} />
              <span>{idea}</span>
            </button>
          ))}
        </div>
      </details>
      <p id="group-name-hint" className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted">
        <Icon name="user-plus" size={17} className="shrink-0" /> You can add people once you’ve created the
        group.
      </p>
      {error && (
        <p role="alert" className="mt-2 text-sm font-medium text-neg">
          {error}
        </p>
      )}
      <div className="form-submit-bar mt-5">
        <button
          type="submit"
          disabled={busy || !name.trim()}
          aria-busy={busy}
          className="btn-gradient inline-flex w-full items-center justify-center gap-2 px-4 py-3 font-semibold transition"
        >
          {busy ? (
            'Creating…'
          ) : (
            <>
              Create group <Icon name="arrow-right" size={16} />
            </>
          )}
        </button>
      </div>
    </form>
  );
}
