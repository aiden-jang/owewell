import { groups } from './fixtures.mjs';

const money = (cents) => `$${(cents / 100).toFixed(2)}`;
const icon = (name, size = 20) => {
  const paths = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    back: '<path d="m14 5-7 7 7 7M7 12h13"/>',
    share: '<path d="M12 16V3m-5 5 5-5 5 5M5 13v7h14v-7"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="3"/><path d="M15 8V3H3v12h5"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
    food: '<path d="M6 3v7m-3-7v4c0 4 6 4 6 0V3M6 11v10M17 3c-5 5-5 10 1 10V3v18"/>',
    receipt: '<path d="M5 3h14v18l-3-2-4 2-4-2-3 2V3Z"/><path d="M8 7h8M8 11h8M8 15h4"/>',
    people:
      '<circle cx="9" cy="8" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6M18 15a6 6 0 0 1 3 6"/>',
  };
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] ?? paths.receipt}</svg>`;
};
const face = `<svg class="receipt-face" viewBox="0 0 72 86" fill="none" aria-hidden="true"><path d="M9 5h54v75l-9-5-9 5-9-5-9 5-9-5-9 5V5Z" fill="currentColor" fill-opacity=".06" stroke="currentColor" stroke-width="1.5"/><path d="M21 19h30M21 27h18M23 42h3m20 0h3m-18 8q5 5 10 0M21 64h30" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;
const avatar = (name, index = 0) => `<span class="avatar av-${index % 4}">${name[0]}</span>`;
const button = (label, primary = false, glyph = '') =>
  `<button type="button" class="button ${primary ? 'primary' : 'secondary'}">${glyph ? icon(glyph, 17) : ''}${label}</button>`;
const field = (label, value = '', placeholder = '', type = 'text') =>
  `<label class="field"><span>${label}</span><input type="${type}" value="${value}" placeholder="${placeholder}" /></label>`;
const select = (label, value) =>
  `<label class="field"><span>${label}</span><select><option>${value}</option></select></label>`;
const heading = (title, detail, action = '') =>
  `<div class="page-heading"><div><h1>${title}</h1><p>${detail}</p></div>${action}</div>`;

function header(guest = false, shared = false) {
  return `<header class="app-header"><div class="header-inner"><a class="brand" href="#"><span class="brand-mark">${icon('receipt', 19)}</span>owewell</a>${shared ? '<span class="view-label">Shared with you</span>' : guest ? `<div class="header-actions">${button('Sign in')}${button('Get started', true)}</div>` : `<nav class="app-nav"><a class="active" href="#">Your tabs</a><a href="#">Split a bill</a></nav><button class="account" aria-label="Alex’s account">${avatar('Alex', 1)}<span>Alex</span></button>`}</div></header>`;
}

const footer = `<footer class="app-footer"><span>made by aiden jang</span><div><a href="#">Privacy</a><a href="#">Terms</a><span>Light / Dark</span></div></footer>`;

function summaryReceipt(result) {
  return `<aside class="result-receipt ${result ? 'has-result' : ''}"><div class="receipt-top"><span>${result ? 'Your split' : 'Split summary'}</span>${face}</div>${result ? `<p class="receipt-label">You’re owed</p><div class="receipt-amount">$32<span>.00</span></div><div class="receipt-share">Your share <strong>$16.00</strong></div><div class="receipt-rule"></div><div class="receipt-line"><span>Bill total</span><strong>$48.00</strong></div><div class="receipt-line"><span>Split between</span><strong>3 people</strong></div><h2>Who owes what</h2><div class="transfer-line"><span>Sam owes you</span><strong>$16.00</strong></div><div class="transfer-line"><span>Jo owes you</span><strong>$16.00</strong></div>${button('Copy summary', true, 'copy')}<button class="receipt-save">Sign in to save split</button><p class="receipt-footnote">No account needed to copy.</p>` : `<h2>The answer<br>goes here.</h2><p>Add an amount and at least two names. We’ll work out who owes whom.</p><div class="receipt-rule"></div><div class="empty-receipt-line"><span>Bill total</span><span>—</span></div><div class="empty-receipt-line"><span>Your share</span><span>—</span></div><p class="receipt-footnote">No account needed to split a bill.</p>`}</aside>`;
}

function splitter(result) {
  return `${header(true)}<main class="workspace split-workspace">${heading('Split the bill.<br class="phone-break"> Keep the peace.', 'Dinner, rent, the suspiciously expensive weekend.')}<div class="calculator"><section class="bill-form"><div class="section-heading"><h2>The bill</h2>${result ? '<span class="quiet">Dinner (example)</span>' : '<button class="text-button" data-example>Try a $48 example</button>'}</div><label class="bill-amount"><span>Amount</span><div><span>$</span><input aria-label="Bill amount" value="${result ? '48.00' : ''}" placeholder="0.00" inputmode="decimal" /></div></label><details class="details"><summary>Details & split options</summary><p>Split equally, by shares, percentages or exact amounts.</p></details><div class="section-heading"><h2>Who’s splitting?</h2><span class="quiet">${result ? '3 people' : ''}</span></div><div class="people-fields">${[
    'You',
    result ? 'Sam' : '',
  ]
    .concat(result ? ['Jo'] : [])
    .map(
      (name, i) =>
        `<div class="person-field">${name ? avatar(name, i) : '<span class="avatar av-1">' + icon('people', 15) + '</span>'}<input aria-label="Person ${i + 1}" value="${name}" placeholder="Person ${i + 1}" />${i === 0 ? '<span class="you-tag">You</span>' : ''}</div>`,
    )
    .join(
      '',
    )}</div><button class="text-button add-person">${icon('plus', 16)}Add person</button><div class="form-row">${select('Who paid?', 'You')}<details class="details tip"><summary>Add a tip</summary><p>18% &nbsp; 20% &nbsp; 25% &nbsp; Custom</p></details></div><details class="details"><summary>More options</summary><p>Different payers, more bill items and whose share is shown.</p></details></section>${summaryReceipt(result)}</div></main>${footer}`;
}

function netBalance() {
  return `<section class="net-balance"><div class="net-main"><p>You’re owed overall</p><div class="net-amount">$24<span>.00</span></div></div><dl class="net-sides"><div><dt>Owed to you</dt><dd>$60.00</dd></div><div><dt>You owe</dt><dd>$36.00</dd></div></dl><p class="net-note">Groups settle separately.</p>${face}</section>`;
}

function dashboard(empty = false) {
  return `${header()}<main class="workspace">${heading('Your tabs', 'Your balances across all groups.')}${empty ? `<section class="first-group"><div class="first-group-art">${face}</div><h2>The calm before the tab.</h2><p>Create a group to start keeping track<br>of shared expenses.</p>${button('Create your first group', true, 'plus')}<p class="quiet">Dinner, a trip, or everyday life together.</p></section>` : `${netBalance()}<section class="group-directory"><div class="section-heading"><h2>Your groups <span class="count">4</span></h2><div class="directory-actions"><button class="text-button">Select</button>${button('New group', true, 'plus')}</div></div><div class="directory-head"><span>Group</span><span>Your balance</span></div>${groups.map((group, index) => `<a class="group-row" href="#">${avatar(group.name, index)}<div class="group-info"><strong>${group.name}</strong><span>2 people <span class="dot">·</span> Updated Oct 10</span></div><div class="group-balance ${index ? 'negative' : 'positive'}"><strong>${money(Math.abs(group.netCents))}</strong><span>${index ? 'You owe' : 'Owed to you'}</span></div>${icon('chevron', 17)}</a>`).join('')}</section>`}</main>${footer}`;
}

function groupHeading() {
  return `<div class="group-crumb"><a href="#">${icon('back', 15)}Your groups</a><span>Switch group ⌄</span></div>${heading('Weekend away', 'A tab for good company.', `<div class="group-heading-actions">${button('Invite', false, 'share')}<button class="icon-button" aria-label="Group options">${icon('more')}</button></div>`)}`;
}

function groupBalance(settled = false) {
  return `<section class="group-balance-band"><div>${settled ? '<p>Everyone is clear</p><h2 class="settled-title">All settled.</h2><span class="quiet">$60.00 recorded as paid</span>' : '<p>You’re owed</p><div class="group-amount">$60<span>.00</span></div>'}</div><div class="balance-members"><div class="avatar-stack">${avatar('Alex', 1)}${avatar('Sam', 0)}</div><span>You and Sam</span></div>${face}${button('Add expense', true, 'plus')}</section>`;
}

const activity = `<div class="activity-layout"><section><div class="section-heading"><h2>Activity</h2><button class="text-button">All activity ⌄</button></div><div class="date-divider">Oct 10</div><button class="activity-row"><span class="category-icon">${icon('food', 20)}</span><span><strong>Dinner</strong><small>Alex paid · Split equally</small></span><span class="activity-money"><strong>$120.00</strong><small>Your share $60.00</small></span>${icon('chevron', 16)}</button></section><aside class="spending"><h2>Spending together</h2><div class="spending-total">$120.00</div><p>1 expense · 2 people</p><div class="receipt-line"><span>Food & drink</span><strong>100%</strong></div><div class="spending-caption">$60.00 per person</div></aside></div>`;

function suggested() {
  return `<section class="settlement-section"><div class="section-heading"><h2>Suggested payments</h2><button class="text-button">${icon('share', 16)}Share plan</button></div><p class="section-copy">Pay in your usual app, then record it here. Owewell doesn’t send money.</p><div class="settlement-row"><div class="payment-path">${avatar('Sam', 0)}<div><strong>Sam pays Alex</strong><span>1 transfer left</span></div></div><strong class="transfer-amount">$60.00</strong><div class="settlement-controls">${select('Payment method', 'Cash')}${button('Record payment', true)}</div><div class="settlement-links"><button class="text-button">Nudge Sam</button><button class="text-button">Record a different amount</button></div></div><p class="subtle-note">Recording a payment updates this tab.</p></section>`;
}

function recap() {
  return `<section class="recap"><span class="settled-seal">${icon('check', 24)}</span><h2>The settled tab</h2><p>Weekend away · 2 people</p><dl><div><dt>Total spent</dt><dd>$120.00</dd></div><div><dt>Biggest expense</dt><dd>Dinner · $120.00</dd></div><div><dt>Top category</dt><dd>Food & drink</dd></div><div><dt>Tab open</dt><dd>1 day</dd></div></dl>${button('Share recap', false, 'share')}</section>`;
}

function groupView(view = 'group') {
  const balances = ['balances', 'payment', 'settled'].includes(view);
  return `${header()}<main class="workspace group-workspace">${groupHeading()}${groupBalance(view === 'settled')}<nav class="group-tabs"><a href="#" class="${!balances ? 'selected' : ''}">Activity</a><a href="#" class="${balances ? 'selected' : ''}">Balances</a><button>People <span>2</span></button></nav>${view === 'settled' ? recap() : balances ? suggested() : activity}</main>${footer}`;
}

function sheet(payment = false) {
  return `${groupView(payment ? 'payment' : 'group')}<div class="sheet-backdrop"><section class="entry-sheet"><div class="sheet-grip"></div><header class="sheet-heading"><div><h2>${payment ? 'Record payment' : 'Add expense'}</h2><p>Weekend away</p></div><button class="icon-button" aria-label="Close">${icon('close')}</button></header><div class="sheet-body">${payment ? `<p class="payment-help">Already paid? Record it here.<br>Owewell doesn’t send money.</p><button class="suggestion"><span>Use suggested transfer</span><strong>Sam pays Alex <span>$60.00</span></strong></button><div class="party-fields">${select('From', 'Alex (you)')}${select('To', 'Sam')}</div><label class="sheet-amount"><span>Payment amount</span><div><span>$</span><input aria-label="Payment amount" placeholder="0.00" inputmode="decimal" /></div></label>${select('Paid with', 'Cash')}` : `<div class="format-toggle"><button class="selected">Split a total</button><button>Itemize a receipt</button></div><label class="sheet-amount"><span>Amount</span><div><span>$</span><input aria-label="Amount" placeholder="0.00" inputmode="decimal" /></div><small>Your share appears as you enter an amount.</small></label>${field('What was it for?', '', 'Dinner, groceries, the usual…')}<div class="party-fields">${select('Paid by', 'Alex (you)')}${select('Split', 'Equally')}</div><div class="section-heading participants-heading"><h3>Split between</h3><span class="quiet">2 people</span></div><label class="participant-row">${avatar('Alex', 1)}<strong>Alex <span class="quiet">(you)</span></strong><input type="checkbox" checked aria-label="Include Alex" /></label><label class="participant-row">${avatar('Sam', 0)}<strong>Sam</strong><input type="checkbox" checked aria-label="Include Sam" /></label><details class="details"><summary>Category, date & note</summary><p>Other · Today</p></details>`}</div><div class="sheet-footer">${payment ? '<p>Creates a ledger record. No money is sent.</p>' : '<p>Saved expenses update the group’s balances.</p>'}${button(payment ? 'Record payment' : 'Add expense', true)}</div></section></div>`;
}

function shared() {
  return `${header(true, true)}<main class="workspace">${heading('Weekend away', '2 people · Read-only tab')}<div class="shared-layout"><aside class="shared-summary"><p>Spent together</p><div class="shared-amount">$120<span>.00</span></div><div class="receipt-line"><span>Average per person</span><strong>$60.00</strong></div><div class="receipt-rule"></div><h2>Who owes whom</h2><div class="shared-transfer"><span>Sam pays Alex</span><strong>$60.00</strong></div>${face}</aside><section class="shared-people"><h2>Find your name</h2><p>Choose your name to connect this spot and its balances to your account.</p><div class="shared-person">${avatar('Alex', 1)}<div><strong>Alex</strong><span class="positive">Is owed $60.00</span></div><span class="quiet">Member</span></div><div class="shared-person">${avatar('Sam', 0)}<div><strong>Sam</strong><span class="negative">Owes $60.00</span></div>${button('This is me')}</div><p class="subtle-note">You’ll sign in before joining.</p><div class="shared-spend"><h2>Spending together</h2><div class="receipt-line"><span>Food & drink</span><strong>$120.00</strong></div></div></section></div></main>${footer}`;
}

export function proposal(screen) {
  if (screen === 'split' || screen === 'result') return splitter(screen === 'result');
  if (screen === 'dashboard' || screen === 'empty') return dashboard(screen === 'empty');
  if (screen === 'shared') return shared();
  if (screen === 'expense' || screen === 'payment') return sheet(screen === 'payment');
  return groupView(screen);
}
