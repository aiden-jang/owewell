import { usePageTitle } from '../hooks/usePageTitle';
import { useQuickSplitDraft } from '../lib/useQuickSplitDraft';
import { QuickSplitLink, QuickSplitResult } from '../components/QuickSplitResult';
import { QuickSplitPeople } from '../components/QuickSplitPeople';
import { QuickSplitActions } from '../components/QuickSplitActions';
import { QuickSplitTip } from '../components/QuickSplitTip';
import { QuickSplitDraftNotice } from '../components/QuickSplitDraftNotice';
import { SplitIntro } from '../components/SplitIntro';
import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Money } from '@owewell/shared';
import { useAuth } from '../auth/AuthContext';
import { PublicHeader } from '../components/PublicHeader';
import { QUICK_SPLIT_LIMITS } from '@owewell/core';
import { useSaveQuickSplit } from '../lib/useSaveQuickSplit';
import { computeQuickSplit } from '../lib/quickSplitResult';
import { AppHeader } from '../components/AppHeader';
import QuickSplitItemRow from '../components/QuickSplitItemRow';
import { splitLabels, splitMessage } from '../lib/quickSplitMessage';
import { inputClass } from '../components/FormFields';
import { SelectField } from '../components/SelectField';
import { SessionNotice } from '../components/SessionNotice';
import { useConfirm } from '../components/Confirm';
import { Icon } from '../components/Icon';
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
    startAnotherBill,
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
  const senderField = useRef<HTMLInputElement>(null);
  const result = computeQuickSplit({ people, items, payerId, youId, splitPayers });
  const { named, effectivePayerId, effectiveYouId, grandTotal, transfers } = result;
  const itemCount = items.filter((item) => item.amount.trim()).length;
  const overItemLimit = itemCount > QUICK_SPLIT_LIMITS.items;
  const labels = splitLabels(named, effectiveYouId);
  const nameById = (id: string): string => labels.get(id) ?? 'Someone';
  const labeledPeople = named.map((person) => ({ ...person, name: nameById(person.id) }));

  // Focus a new field as soon as it mounts. Waiting a frame can steal the next click or keystroke.
  const focusAfterEdit = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    const focus = focusAfterEdit.current;
    focusAfterEdit.current = null;
    focus?.();
  }, [items, people]);

  function focusPerson(index: number): void {
    billDetails.current?.querySelectorAll<HTMLInputElement>('.split-person input')[index]?.focus();
  }

  function focusAmount(index: number): void {
    billDetails.current?.querySelectorAll<HTMLInputElement>('.entry-amount input')[index]?.focus();
  }

  const editableItems = items.filter((item) => !item.generatedTip);
  const firstUnnamed = people.findIndex((person) => !person.name.trim());
  const addItemAction = (
    <button
      type="button"
      onClick={() => {
        focusAfterEdit.current = () => focusAmount(editableItems.length);
        addItem();
      }}
      disabled={items.length >= QUICK_SPLIT_LIMITS.items}
      className="split-action split-add-item disabled:opacity-50"
    >
      + Add item
    </button>
  );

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
      <main id="main" tabIndex={-1} className="quicksplit-page mx-auto w-full animate-rise">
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
                  addItemAction={item === editableItems.at(-1) ? addItemAction : null}
                  onNext={
                    items.length === 1 && firstUnnamed !== -1 ? () => focusPerson(firstUnnamed) : undefined
                  }
                  named={labeledPeople}
                  splitPayers={splitPayers}
                  effectivePayerId={effectivePayerId}
                  onUpdate={updateItem}
                  onUpdateValue={updateItemValue}
                  onRemove={removeItem}
                />
              ))}
            </div>
            <QuickSplitPeople
              people={people}
              named={named}
              payerId={effectivePayerId}
              youId={effectiveYouId}
              splitPayers={splitPayers}
              nameById={nameById}
              onPayer={setPayerId}
              onName={(id, name) => updatePerson(id, { name })}
              onRemove={removePerson}
              senderRef={senderField}
            />
            <div className="split-person-tools">
              <button
                type="button"
                onClick={() => {
                  focusAfterEdit.current = () => focusPerson(people.length);
                  addPerson();
                }}
                disabled={people.length >= QUICK_SPLIT_LIMITS.people}
                className="split-action disabled:opacity-50"
              >
                <Icon name="plus" size={16} /> Add person
              </button>
              <QuickSplitTip
                generatedTipTotal={generatedTipTotal}
                activeTip={activeTip}
                customTip={customTip}
                setCustomTip={setCustomTip}
                addTip={addTip}
                clearGeneratedTip={clearGeneratedTip}
              />
            </div>
            {result.transfers && <QuickSplitLink result={result} />}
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
          </fieldset>
          <aside
            id="split-summary"
            aria-labelledby="split-summary-title"
            tabIndex={-1}
            className="receipt-paper split-summary"
          >
            <header>
              <h2 id="split-summary-title">{transfers ? 'Your split' : 'Split summary'}</h2>
              <ReceiptFace />
            </header>
            {result.transfers ? (
              <QuickSplitResult result={result} nameById={nameById} />
            ) : (
              <div className="split-empty">
                <h3>Who owes what?</h3>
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
            {result.transfers && (
              <QuickSplitActions
                text={splitMessage(result, items, nameById)}
                saving={saving}
                useSenderName={nameById(effectiveYouId) === 'You'}
                onName={() => {
                  senderField.current?.focus();
                  senderField.current?.select();
                }}
                onNew={() => {
                  if (startAnotherBill()) focusAfterEdit.current = () => focusAmount(0);
                }}
              />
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
            {!user && !loading && !sessionError && grandTotal > 0 && (
              <p className="split-footnote">Sign in or create an account to keep this split.</p>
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
