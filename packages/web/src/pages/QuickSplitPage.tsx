import { usePageTitle } from '../hooks/usePageTitle';
import { useQuickSplitDraft } from '../lib/useQuickSplitDraft';
import { QuickSplitResult } from '../components/QuickSplitResult';
import { QuickSplitTip } from '../components/QuickSplitTip';
import { QuickSplitDraftNotice } from '../components/QuickSplitDraftNotice';
import { SplitIntro } from '../components/SplitIntro';
import { useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Money, participantLabels } from '@owewell/shared';
import { useAuth } from '../auth/AuthContext';
import { PublicHeader } from '../components/PublicHeader';
import { QUICK_SPLIT_LIMITS } from '@owewell/core';
import { useSaveQuickSplit } from '../lib/useSaveQuickSplit';
import { computeQuickSplit } from '../lib/quickSplitResult';
import { AppHeader } from '../components/AppHeader';
import QuickSplitItemRow from '../components/QuickSplitItemRow';
import { useShareAction } from '../lib/useShareAction';
import { inputClass } from '../components/FormFields';
import { SelectField } from '../components/SelectField';
import { SessionNotice } from '../components/SessionNotice';
import { useConfirm } from '../components/Confirm';
import { Icon } from '../components/Icon';
import { Avatar } from '../components/Avatar';
import { ReceiptFace } from '../components/ReceiptFace';

export function QuickSplitPage(): ReactNode {
  usePageTitle('Split a bill');
  const { user, loading, sessionError } = useAuth();
  const confirm = useConfirm();
  const billDetails = useRef<HTMLFieldSetElement>(null);
  const {
    draft,
    people,
    items,
    payerId,
    setPayerId,
    splitPayers,
    setSplitPayers,
    youId,
    setYouId,
    error,
    setError,
    customTip,
    setCustomTip,
    draftRestored,
    otherDrafts,
    restoreDraft,
    persistDraft,
    startFresh,
    finishDraft,
    updatePerson,
    addPerson,
    removePerson,
    updateItem,
    updateItemValue,
    addItem,
    addTip,
    clearGeneratedTip,
    removeItem,
    activeTip,
    generatedTipTotal,
    canTryExample,
    tryExample,
  } = useQuickSplitDraft(user?.id);
  const { saving, save } = useSaveQuickSplit(setError, persistDraft, finishDraft);
  const { status: shareStatus, share } = useShareAction(setError);

  const { named, effectivePayerId, effectiveYouId, transfers, grandTotal, yourShareCents } =
    computeQuickSplit({ people, items, payerId, youId, splitPayers });
  const itemCount = items.filter((item) => item.amount.trim()).length;
  const overItemLimit = itemCount > QUICK_SPLIT_LIMITS.items;

  const labels = participantLabels(
    named.map(({ id, name }, index) => ({
      userId: id,
      displayName: name.trim() === 'You' && id !== effectiveYouId ? 'Person ' + (index + 1) : name.trim(),
    })),
  );
  const nameById = (id: string): string => labels.get(id) ?? 'Someone';
  const labeledPeople = named.map((p) => ({ ...p, name: nameById(p.id) }));

  function summaryText(): string {
    const title = items.find((i) => i.description.trim())?.description.trim() ?? 'Split';
    const lines = [`${title} · ${Money.fromCents(grandTotal).format()}`, ''];
    for (const t of transfers ?? []) {
      const from = nameById(t.fromUserId);
      const to = nameById(t.toUserId);
      lines.push(
        `${from === 'You' ? 'I owe' : from + ' owes'} ${to === 'You' ? 'me' : to} ${Money.fromCents(t.amountCents).format()}`,
      );
    }
    if (transfers?.length === 0) lines.push('All settled up. Nobody owes anybody.');
    return lines.join('\n');
  }

  function shareSummary(): void {
    void share({
      title: 'owewell split',
      text: summaryText(),
      failureMessage: 'Couldn’t copy the split. Try again in a moment.',
      copyOnly: true,
    });
  }

  async function confirmStartFresh(): Promise<void> {
    const discard = await confirm({
      title: 'Discard this bill and start fresh?',
      body: 'This draft will be cleared from this device.',
      confirmLabel: 'Discard and start fresh',
      cancelLabel: 'Keep draft',
      tone: 'danger',
    });
    if (!discard) return;
    startFresh();
    requestAnimationFrame(() => billDetails.current?.focus({ preventScroll: true }));
  }

  return (
    <div className="flex-1">
      {user ? <AppHeader /> : <PublicHeader />}
      <main id="main" tabIndex={-1} className="workspace-width quicksplit-page mx-auto w-full animate-rise">
        <SplitIntro signedIn={!!user} />
        <div id="split-bill" className="split-layout">
          <QuickSplitDraftNotice
            restored={draftRestored}
            otherDrafts={otherDrafts}
            saving={saving}
            onStartFresh={confirmStartFresh}
            onRestore={restoreDraft}
          />

          <fieldset
            ref={billDetails}
            tabIndex={-1}
            className="split-receipt"
            disabled={saving}
            aria-label="Bill details"
          >
            <div className="split-section-heading">
              <h2>The bill</h2>
              {!user && canTryExample ? (
                <button
                  type="button"
                  className="split-action"
                  onClick={() => {
                    tryExample();
                    requestAnimationFrame(() => document.getElementById('split-summary')?.focus());
                  }}
                >
                  Try a $48 example ↗
                </button>
              ) : itemCount > 1 ? (
                <span>{itemCount} items</span>
              ) : null}
            </div>
            <div className="space-y-3">
              {items.map((item, index) => (
                <QuickSplitItemRow
                  key={item.id}
                  item={item}
                  index={index}
                  itemCount={items.length}
                  named={labeledPeople}
                  splitPayers={splitPayers}
                  effectivePayerId={effectivePayerId}
                  onUpdate={updateItem}
                  onUpdateValue={updateItemValue}
                  onRemove={removeItem}
                />
              ))}
            </div>
            <div className="split-section-heading">
              <h2>Who’s splitting?</h2>
              {named.length >= 2 && <span>{named.length} people</span>}
            </div>
            <div className="split-people">
              {people.map((person, index) => (
                <div key={person.id} className="split-person">
                  {person.name.trim() ? (
                    <Avatar name={person.name} size="sm" />
                  ) : (
                    <span className="split-person-placeholder">
                      <Icon name="users" size={15} />
                    </span>
                  )}
                  <input
                    maxLength={QUICK_SPLIT_LIMITS.name}
                    value={person.name}
                    onChange={(e) => updatePerson(person.id, { name: e.target.value })}
                    placeholder={`Person ${index + 1}`}
                    aria-label={`Person ${index + 1} name`}
                  />
                  {person.id === effectiveYouId && person.name.trim() && (
                    <span className="split-you">You</span>
                  )}
                  {people.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removePerson(person.id)}
                      className="tap grid min-h-11 min-w-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-canvas"
                      aria-label={`Remove person ${index + 1}`}
                    >
                      &times;
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addPerson}
              disabled={people.length >= QUICK_SPLIT_LIMITS.people}
              className="split-action disabled:opacity-50"
            >
              <Icon name="plus" size={16} /> Add person
            </button>

            <div className="split-payer-row">
              <label className="block min-w-0 text-sm">
                <span className="mb-1 block text-xs font-medium text-muted">Who paid?</span>
                <SelectField
                  value={effectivePayerId}
                  onChange={(event) => setPayerId(event.target.value)}
                  className={inputClass}
                  aria-label="Who paid?"
                >
                  {named.map((person) => (
                    <option key={person.id} value={person.id}>
                      {nameById(person.id)}
                    </option>
                  ))}
                </SelectField>
              </label>
              <QuickSplitTip
                generatedTipTotal={generatedTipTotal}
                activeTip={activeTip}
                customTip={customTip}
                setCustomTip={setCustomTip}
                addTip={addTip}
                clearGeneratedTip={clearGeneratedTip}
              />
            </div>
            <details className="split-tools" open={splitPayers}>
              <summary>More options</summary>
              <details>
                <summary>Change whose share is shown</summary>
                <label className="block pt-2 text-sm">
                  <span className="mb-1 block text-xs font-medium text-muted">Which one are you?</span>
                  <SelectField
                    value={effectiveYouId}
                    onChange={(e) => setYouId(e.target.value)}
                    className={inputClass}
                  >
                    {named.map((p) => (
                      <option key={p.id} value={p.id}>
                        {nameById(p.id)}
                      </option>
                    ))}
                  </SelectField>
                </label>
              </details>
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={addItem}
                  disabled={items.length >= QUICK_SPLIT_LIMITS.items}
                  className="split-action disabled:opacity-50"
                >
                  + Add item
                </button>
                <label className="tap flex items-center gap-2 text-sm text-muted">
                  <input
                    type="checkbox"
                    checked={splitPayers}
                    onChange={(e) => setSplitPayers(e.target.checked)}
                  />
                  different people paid
                </label>
              </div>
            </details>
            {transfers && (
              <a href="#split-summary" className="split-see-result tap font-semibold text-accent">
                See split and copy summary ↓
              </a>
            )}
          </fieldset>
          <aside
            id="split-summary"
            aria-labelledby="split-summary-title"
            tabIndex={-1}
            className="split-summary"
          >
            <header>
              <h2 id="split-summary-title">{transfers ? 'Your split' : 'Split summary'}</h2>
              <ReceiptFace />
            </header>
            {transfers ? (
              <QuickSplitResult
                transfers={transfers}
                yourId={effectiveYouId}
                yourShareCents={yourShareCents}
                nameById={nameById}
                grandTotal={grandTotal}
                personCount={named.length}
              />
            ) : (
              <div className="split-empty">
                <h3>
                  The answer
                  <br />
                  goes here.
                </h3>
                <p>
                  {named.length < 2
                    ? 'Add an amount and at least two names. We’ll work out who owes whom.'
                    : 'Enter a valid amount to see the split.'}
                </p>
                <p className="split-receipt-line">
                  <span>Bill total</span>
                  <span>{grandTotal > 0 ? Money.fromCents(grandTotal).format() : '—'}</span>
                </p>
                <p className="split-receipt-line">
                  <span>Your share</span>
                  <span>—</span>
                </p>
              </div>
            )}
            {error && (
              <p className="split-warning" role="alert">
                {error}
              </p>
            )}
            {transfers && (
              <button
                type="button"
                onClick={shareSummary}
                disabled={shareStatus !== null}
                aria-live="polite"
                className="split-copy disabled:cursor-default disabled:opacity-70"
              >
                <Icon name={shareStatus === 'copied' ? 'check' : 'copy'} size={17} />
                {shareStatus === 'sharing'
                  ? 'Copying…'
                  : shareStatus === 'shared'
                    ? 'Split shared'
                    : shareStatus === 'copied'
                      ? 'Split copied'
                      : 'Copy summary'}
              </button>
            )}
            <SessionNotice />
            <div role="status">
              {overItemLimit && (
                <p id="split-item-limit" className="split-warning">
                  This bill has {itemCount} items. You can save up to {QUICK_SPLIT_LIMITS.items} including
                  tips.
                  {activeTip ? ' Remove items or turn off automatic tips to save.' : ' Remove items to save.'}
                </p>
              )}
            </div>
            {(grandTotal > 0 || loading || sessionError) && (
              <button
                type="button"
                onClick={() => void save(draft, effectivePayerId, effectiveYouId)}
                aria-describedby={overItemLimit ? 'split-item-limit' : undefined}
                disabled={saving || transfers === null || loading || sessionError || overItemLimit}
                className="split-save disabled:opacity-70"
              >
                {loading
                  ? 'Checking sign-in…'
                  : saving
                    ? 'Saving…'
                    : user
                      ? 'Save to my account'
                      : 'Sign in to save split'}
              </button>
            )}
            {!user && !loading && !sessionError && (
              <p className="split-footnote">
                {grandTotal > 0
                  ? 'Sign in or create an account to keep this split.'
                  : 'No account needed to split a bill.'}
              </p>
            )}
            {user && (
              <Link to="/" className="split-save">
                Back to your groups
              </Link>
            )}
          </aside>
        </div>
      </main>
    </div>
  );
}
