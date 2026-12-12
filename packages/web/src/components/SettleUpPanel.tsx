import { formatMoney as fmt } from '@owewell/shared';
import { useState, type ReactNode } from 'react';
import type { PaymentMethod } from '@owewell/core';
import { PaymentMethodSelect } from './PaymentMethodSelect';
import { Avatar } from './Avatar';
import { Icon } from './Icon';
import { useToast } from './Toast';
import { payLinks } from '../lib/payLinks';
import { bestSettlementStep } from '../lib/settlementGuide';
import { paymentNudgeText, type NudgeTone } from '../lib/paymentNudge';
import { useShareAction } from '../lib/useShareAction';
import type { Balance, GroupDetail } from '../lib/groups';
import type { SuggestedPayment } from '../lib/settlements';

/*
 * Who pays whom, and everything you can do about it.
 *
 * Marking a payment deliberately stays with the page: it moves the ledger, builds a receipt and
 * refetches balances. This panel only says which payment and by what method.
 */

export function SettleUpPanel({
  group,
  suggested,
  balances,
  settling,
  onMarkPaid,
  viewerId,
  onRecordAnother,
}: {
  group: GroupDetail;
  suggested: SuggestedPayment[];
  balances: Balance[];
  /** A mark-paid is in flight, so every button in the list is disabled. */
  settling: boolean;
  /**
   * Records the payment. Takes the method because the picker for it lives in here, and resolves
   * true when it landed, which is what clears the row's "sent it" state.
   */
  onMarkPaid: (payment: SuggestedPayment, method: PaymentMethod) => Promise<boolean>;
  viewerId: string | undefined;
  onRecordAnother?: () => void;
}): ReactNode {
  const toast = useToast();
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('cash');
  const { status: settleShareStatus, share: sharePlan } = useShareAction(toast.error);
  const { status: nudgeShareStatus, share: shareNudge, reset: resetNudgeShare } = useShareAction(toast.error);
  const [paymentInFlight, setPaymentInFlight] = useState<{ key: string; method: PaymentMethod } | null>(null);
  const [paymentNudge, setPaymentNudge] = useState<string | null>(null);
  const [nudgeTone, setNudgeTone] = useState<NudgeTone>('gentle');

  const settlePlanTotal = suggested.reduce((sum, payment) => sum + payment.amountCents, 0);
  // Only feeds the "Start here" flag on the top row.
  const bestSettleStep = bestSettlementStep(balances, suggested);
  const recommendedPaymentKey = bestSettleStep
    ? `${bestSettleStep.payment.fromUserId}-${bestSettleStep.payment.toUserId}`
    : null;
  // The best next move goes first, so the list reads top-down as the order to do things in.
  const orderedSuggestions = recommendedPaymentKey
    ? [...suggested].sort((a, b) =>
        `${a.fromUserId}-${a.toUserId}` === recommendedPaymentKey
          ? -1
          : `${b.fromUserId}-${b.toUserId}` === recommendedPaymentKey
            ? 1
            : 0,
      )
    : suggested;

  function shareSettlePlan(): void {
    if (suggested.length === 0) return;
    const lines = orderedSuggestions.map(
      (payment) => `• ${payment.fromName} pays ${payment.toName} ${fmt(payment.amountCents)}`,
    );
    void sharePlan({
      title: `${group.name} settle-up`,
      text: [
        `Hey everyone! Here’s what’s left to settle for ${group.name}.`,
        lines.join('\n'),
        `${fmt(settlePlanTotal)} remaining in total. Once you’ve paid, please record it in owewell.`,
      ].join('\n\n'),
      failureMessage: 'Could not share the settle-up plan.',
    });
  }

  function sharePaymentNudge(payment: SuggestedPayment): void {
    void shareNudge({
      title: `${group.name} payment reminder`,
      text: nudgeTextFor(payment),
      failureMessage: 'Could not share that reminder.',
    });
  }

  async function markPaid(payment: SuggestedPayment): Promise<void> {
    const key = `${payment.fromUserId}-${payment.toUserId}`;
    const method = paymentInFlight?.key === key ? paymentInFlight.method : settleMethod;
    if ((await onMarkPaid(payment, method)) && paymentInFlight?.key === key) setPaymentInFlight(null);
  }

  /** A member with no handles still gets links built for them, payLinks just returns none. */
  function payeeOf(payment: SuggestedPayment) {
    return (
      group.members.find((member) => member.userId === payment.toUserId) ?? {
        venmoHandle: null,
        cashappCashtag: null,
        paypalHandle: null,
      }
    );
  }

  function linksFor(payment: SuggestedPayment) {
    return payLinks(payeeOf(payment), payment.amountCents, `owewell: ${group.name}`);
  }

  /** The preview and the share button have to read identically, so both come from here. */
  function nudgeTextFor(payment: SuggestedPayment): string {
    return paymentNudgeText(
      {
        fromName: payment.fromName,
        toName: payment.toName,
        amountCents: payment.amountCents,
        groupName: group.name,
        payUrl: linksFor(payment)[0]?.url,
      },
      nudgeTone,
      fmt,
    );
  }

  const single = suggested.length === 1;
  const methodField = (
    <label className="transfer-method">
      Payment method
      <PaymentMethodSelect
        value={paymentInFlight?.method ?? settleMethod}
        onChange={(method) => {
          setSettleMethod(method);
          setPaymentInFlight((current) => current && { ...current, method });
        }}
      />
    </label>
  );
  const recordAnother = onRecordAnother && (
    <button type="button" className="tap transfer-alternate" onClick={onRecordAnother}>
      Record a different amount
    </button>
  );
  return (
    <section className="settlement-plan">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-lg font-semibold tracking-tight">Suggested payments</h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button"
            onClick={shareSettlePlan}
            disabled={settleShareStatus !== null}
            aria-label={
              settleShareStatus === 'sharing'
                ? 'Opening settle-up plan sharing'
                : settleShareStatus === 'shared'
                  ? 'Settle-up plan shared'
                  : settleShareStatus === 'copied'
                    ? 'Settle-up plan copied'
                    : 'Share settle-up plan'
            }
            className="tap inline-flex items-center gap-1 text-xs font-medium text-muted transition hover:text-ink hover:underline disabled:cursor-default disabled:opacity-70"
          >
            <Icon name="share" size={13} />
            {settleShareStatus === 'sharing'
              ? 'Opening…'
              : settleShareStatus === 'shared'
                ? 'Plan shared'
                : settleShareStatus === 'copied'
                  ? 'Plan copied'
                  : 'Share plan'}
          </button>
        </div>
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Pay in your usual app, then record the payment here. Owewell doesn’t send money.
      </p>
      {!single && (
        <div className="transfer-summary">
          <div>
            <p>{suggested.length} transfers left</p>
            <p className="tnum font-medium">{fmt(settlePlanTotal)} remaining</p>
          </div>
          {methodField}
          {recordAnother}
        </div>
      )}
      <ul className="transfer-list">
        {orderedSuggestions.map((payment) => {
          const key = `${payment.fromUserId}-${payment.toUserId}`;
          return (
            <li key={key} className="transfer-row" data-in-flight={paymentInFlight?.key === key || undefined}>
              <div className="transfer-path">
                <Avatar name={payment.fromName} size="md" />
                <div className="min-w-0">
                  <p>
                    <span className="font-medium">{payment.fromName}</span> pays{' '}
                    <span className="font-medium">{payment.toName}</span>
                  </p>
                  {single ? (
                    <p className="text-xs text-muted">1 transfer left</p>
                  ) : (
                    key === recommendedPaymentKey && (
                      <p className="text-xs font-medium text-accent">Start here</p>
                    )
                  )}
                </div>
                <strong className="transfer-amount tnum">
                  {fmt(payment.amountCents)}
                  {single && <span> remaining</span>}
                </strong>
              </div>
              <div className="transfer-controls">
                {single && methodField}
                <button
                  type="button"
                  disabled={settling}
                  onClick={() => void markPaid(payment)}
                  title={`Record ${payment.fromName}'s payment to ${payment.toName}`}
                  className={`group-primary ${key === recommendedPaymentKey || single ? 'btn-gradient' : 'group-secondary'}`}
                >
                  {paymentInFlight?.key === key ? 'Record sent payment' : 'Record payment'}
                </button>
              </div>
              <div className="transfer-links">
                {payment.fromUserId === viewerId &&
                  linksFor(payment).map((link) => (
                    <a
                      key={link.label}
                      href={link.url}
                      target="_blank"
                      aria-describedby="external-link-hint"
                      rel="noreferrer"
                      onClick={() => {
                        setPaymentInFlight({ key, method: link.method });
                      }}
                      title={`Pay ${payment.toName} via ${link.label}`}
                      className="tap rounded-full border border-line-strong bg-surface2 px-3 py-1.5 text-xs font-medium transition hover:border-accent active:scale-[0.98]"
                    >
                      Pay {payment.toName} in {link.label}
                    </a>
                  ))}
                <button
                  type="button"
                  aria-expanded={paymentNudge === key}
                  onClick={() => {
                    setPaymentNudge((current) => (current === key ? null : key));
                    resetNudgeShare();
                  }}
                  className="tap text-left"
                >
                  {paymentNudge === key ? 'Close nudge' : 'Nudge'}
                  {paymentNudge !== key && <span aria-hidden="true"> {payment.fromName}</span>}
                </button>
                {single && recordAnother}
                {paymentInFlight?.key === key && (
                  <span className="basis-full text-2xs text-muted" role="status">
                    Payment app opened. Record it here once it&rsquo;s sent.
                  </span>
                )}
              </div>
              {paymentNudge === key && (
                <div className="w-full basis-full rounded-xl border border-line bg-surface2/50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-2xs font-semibold uppercase tracking-[0.12em] text-faint">
                      Make it sound like you
                    </p>
                    <div className="flex gap-1" role="group" aria-label="Reminder tone">
                      {(['gentle', 'direct', 'playful'] as NudgeTone[]).map((tone) => (
                        <button
                          key={tone}
                          type="button"
                          aria-pressed={nudgeTone === tone}
                          onClick={() => setNudgeTone(tone)}
                          className={`rounded-full border px-2.5 py-1 text-2xs font-medium capitalize transition ${
                            nudgeTone === tone
                              ? 'border-accent bg-accent-soft text-accent'
                              : 'border-line bg-field text-muted hover:text-ink'
                          }`}
                        >
                          {tone}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 whitespace-pre-line rounded-lg border border-line bg-field/70 px-3 py-2.5 text-xs leading-relaxed text-ink">
                    {nudgeTextFor(payment)}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <span className="text-2xs text-muted">Nothing is sent automatically.</span>
                    <button
                      type="button"
                      disabled={nudgeShareStatus !== null}
                      onClick={() => sharePaymentNudge(payment)}
                      className="rounded-full bg-accent px-4 py-1.5 text-xs font-semibold text-accent-ink transition active:scale-[0.98] disabled:opacity-60"
                    >
                      {nudgeShareStatus === 'sharing'
                        ? 'Opening…'
                        : nudgeShareStatus === 'shared'
                          ? 'Reminder shared'
                          : nudgeShareStatus === 'copied'
                            ? 'Reminder copied'
                            : 'Send reminder'}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-xs text-muted">Recording a payment updates this tab.</p>
    </section>
  );
}
