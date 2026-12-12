import { usePageTitle } from '../hooks/usePageTitle';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { formatMoney as fmt, participantLabels } from '@owewell/shared';
import type { SharedGroupSummary } from '@owewell/core';
import { useAuth } from '../auth/AuthContext';
import { ApiError } from '../lib/api';
import { groupsApi } from '../lib/groups';
import { EmptyState } from '../components/EmptyState';
import { Skeleton } from '../components/Skeleton';
import { Avatar } from '../components/Avatar';
import { BrandMark } from '../components/BrandMark';
import { Icon } from '../components/Icon';
import { SharedReceipt } from '../components/SharedReceipt';
import { SharedSpendBreakdown } from '../components/SharedSpendBreakdown';
import { useToast } from '../components/Toast';
import { useAsyncScope } from '../lib/useAsyncScope';
import { SessionNotice } from '../components/SessionNotice';

function balanceLabel(netCents: number, hasActivity: boolean): { text: string; tone: string } {
  // With no expenses yet, nobody is settled OR owing — there's just nothing to settle.
  if (!hasActivity) return { text: '', tone: 'text-muted' };
  if (netCents === 0) return { text: 'settled up', tone: 'text-muted' };
  const amount = fmt(Math.abs(netCents));
  return netCents > 0
    ? { text: `is owed ${amount}`, tone: 'text-pos' }
    : { text: `owes ${amount}`, tone: 'text-neg' };
}

export function SharedGroupPage(): ReactNode {
  const { token } = useParams<{ token: string }>();
  return <SharedGroupView key={token} token={token} />;
}

function SharedGroupView({ token }: { token: string | undefined }): ReactNode {
  const { user, login, loading, sessionError } = useAuth();
  const { begin } = useAsyncScope();
  const { captureScope } = useAsyncScope(user?.id);
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'ready' | 'notfound' | 'failed'>('loading');
  const [summary, setSummary] = useState<SharedGroupSummary | null>(null);
  usePageTitle(status === 'ready' && summary ? summary.groupName : 'Shared group');
  const [claiming, setClaiming] = useState<string | null>(null);
  const [expiredSeat, setExpiredSeat] = useState<string | null>(null);
  const loadSummaryAfterClaim = useRef<(() => void) | null>(null);
  useEffect(() => {
    setClaiming(null);
    setExpiredSeat(null);
  }, [user?.id]);

  const signInForSeat = useCallback(
    (seatId: string) => {
      const returnTo = new URL(`/s/${encodeURIComponent(token ?? '')}`, window.location.origin);
      returnTo.searchParams.set('claim', seatId);
      login(returnTo.href);
    },
    [login, token],
  );

  // Keep the requested seat until the claim completes or the server rules it out.
  const claimSeat = useCallback(
    async (seatId: string): Promise<void> => {
      if (!token || loading || sessionError) return;
      if (!user || expiredSeat) {
        signInForSeat(seatId);
        return;
      }
      setClaiming(seatId);
      const current = captureScope();
      try {
        const { groupId } = await groupsApi.claimSeat(token, seatId, user.id);
        if (current()) navigate(`/groups/${groupId}`);
      } catch (err) {
        if (!current()) return;
        if (err instanceof ApiError && err.status === 401) {
          setExpiredSeat(seatId);
        } else {
          toast.error(err instanceof Error ? err.message : 'Could not claim that spot.');
          if (err instanceof ApiError && [400, 403, 404, 409].includes(err.status)) {
            setSearchParams(
              (params) => {
                const next = new URLSearchParams(params);
                next.delete('claim');
                return next;
              },
              { replace: true },
            );
            loadSummaryAfterClaim.current?.();
          }
        }
        setClaiming(null);
      }
    },
    [
      captureScope,
      expiredSeat,
      loading,
      navigate,
      sessionError,
      setSearchParams,
      signInForSeat,
      toast,
      token,
      user,
    ],
  );

  const viewerIsMember =
    !!user && !!summary && summary.members.some((m) => !m.former && m.userId === user.id);
  const hasOpenSeats = !!summary && summary.members.some((m) => m.isPlaceholder && !m.former);
  const canJoin = hasOpenSeats && !viewerIsMember;

  const loadSummary = useCallback((): void => {
    const current = begin();
    if (!token) {
      setStatus('notfound');
      return;
    }
    setStatus('loading');
    groupsApi
      .sharedSummary(token)
      .then((s) => {
        if (!current()) return;
        setSummary(s);
        setStatus('ready');
      })
      .catch((err) => {
        if (!current()) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 403)) setStatus('notfound');
        else setStatus('failed');
      });
  }, [begin, token]);

  loadSummaryAfterClaim.current = loadSummary;
  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  const requestedSeat = searchParams.get('claim');
  const labels = participantLabels(summary?.members ?? []);
  useEffect(() => {
    if (requestedSeat && status === 'ready' && viewerIsMember && summary) {
      navigate(`/groups/${summary.groupId}`, { replace: true });
    }
  }, [navigate, requestedSeat, status, summary, viewerIsMember]);

  return (
    <div className="flex flex-1 flex-col">
      <header className="site-header">
        <div className="site-bar">
          <Link to="/" className="site-brand">
            <BrandMark /> owewell
          </Link>
          <span className="ml-auto text-xs text-muted">Shared with you</span>
        </div>
      </header>

      <main id="main" tabIndex={-1} className="shared-page animate-rise">
        {status === 'loading' && (
          <div aria-busy="true" aria-label="Loading the tab">
            <Skeleton className="h-10 w-44" />
            <Skeleton className="mt-2 h-5 w-32" />
            <div className="shared-layout mt-6">
              <Skeleton className="h-64 rounded-2xl" />
              <Skeleton className="h-56 rounded-2xl" />
            </div>
          </div>
        )}

        {status === 'notfound' && (
          <EmptyState
            tone="problem"
            icon="link"
            titleAs="h1"
            title="This link isn't valid."
            body="This link was turned off or the group was removed. Ask the person who shared it for a new link."
          />
        )}

        {status === 'failed' && (
          <EmptyState
            tone="problem"
            icon="link"
            titleAs="h1"
            title="Couldn't load this tab."
            body="Check your connection and try opening the same tab again."
            action={
              <button
                type="button"
                onClick={loadSummary}
                className="btn-gradient inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 font-semibold transition active:scale-[0.98]"
              >
                <Icon name="arrow-up-right" size={16} /> Try again
              </button>
            }
          />
        )}

        {status === 'ready' && summary && (
          <>
            <div className="shared-heading">
              <h1>{summary.groupName}</h1>
              <p className="mt-2.5 text-sm text-muted">
                {summary.memberCount} {summary.memberCount === 1 ? 'person' : 'people'} · Read-only tab
              </p>
              {canJoin && (
                <a
                  className={`shared-join items-center gap-2 text-sm font-semibold text-accent ${summary.suggested.length > 3 ? 'mt-3 inline-flex' : 'sr-only focus:not-sr-only focus:inline-flex'}`}
                  href="#shared-people"
                >
                  Find your name to join <Icon name="arrow-up-right" size={15} />
                </a>
              )}
            </div>

            <div className="shared-layout">
              <SharedReceipt summary={summary} />
              <div className="min-w-0">
                <section
                  id="shared-people"
                  aria-labelledby="shared-people-heading"
                  tabIndex={-1}
                  className="shared-people"
                >
                  <h2 id="shared-people-heading">{canJoin ? 'Find your name' : 'Members'}</h2>
                  {canJoin && (
                    <>
                      <p className="shared-intro">
                        Choose your name to connect this spot and its balances to your account.
                      </p>
                      <SessionNotice />
                    </>
                  )}
                  {expiredSeat && (
                    <p role="status" className="mt-3 text-sm text-muted">
                      Your sign-in expired.{' '}
                      <button
                        type="button"
                        onClick={() => signInForSeat(expiredSeat)}
                        className="tap font-medium text-accent underline underline-offset-4"
                      >
                        Sign in again to claim your spot
                      </button>
                    </p>
                  )}
                  {requestedSeat && user && canJoin && (
                    <p className="mt-3 text-sm text-muted" role="status">
                      Review the names and balances, then choose your spot to join this group.
                    </p>
                  )}
                  <ul className="shared-roster">
                    {summary.members.map((m) => {
                      const name = labels.get(m.userId) ?? m.displayName;
                      const label = balanceLabel(
                        m.netCents,
                        summary.totalSpentCents > 0 || summary.totalSettledCents > 0,
                      );
                      const claimable = m.isPlaceholder && !m.former && canJoin;
                      return (
                        <li
                          key={m.userId}
                          className={`shared-person ${
                            requestedSeat === m.userId && claimable ? 'outline outline-accent' : ''
                          }`}
                        >
                          <span className="shared-person-info">
                            <Avatar name={m.displayName} />
                            <span className="flex min-w-0 flex-1 flex-col gap-1">
                              <span className="text-sm font-medium">{name}</span>
                              {label.text && (
                                <span className={`tnum text-xs font-medium ${label.tone}`}>{label.text}</span>
                              )}
                            </span>
                          </span>
                          {claimable ? (
                            <button
                              type="button"
                              onClick={() => void claimSeat(m.userId)}
                              disabled={claiming !== null || loading || sessionError}
                              aria-label={
                                claiming === m.userId ? `Claiming ${name}’s spot` : `This is me (${name})`
                              }
                              className="shared-claim transition hover:bg-accent-soft disabled:opacity-60"
                            >
                              {claiming === m.userId ? 'Claiming…' : 'This is me'}
                            </button>
                          ) : (
                            <span className="text-xs text-muted">
                              {m.former ? 'Former member' : m.isPlaceholder ? 'Unclaimed' : 'Member'}
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>

                {viewerIsMember ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/groups/${summary.groupId}`)}
                    className="btn-gradient mt-8 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 font-semibold transition active:scale-[0.98]"
                  >
                    <Icon name="arrow-up-right" size={16} /> Open in owewell
                  </button>
                ) : hasOpenSeats ? (
                  <p className="shared-note">
                    {(!user || expiredSeat) && !loading && !sessionError && 'You’ll sign in before joining. '}
                    If your name is missing, ask a member to add you.
                  </p>
                ) : (
                  <p className="shared-note">Viewing only. Ask a member to add you to edit this group.</p>
                )}
                <SharedSpendBreakdown breakdown={summary.breakdown} total={summary.totalSpentCents} />
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
