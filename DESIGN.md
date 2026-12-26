# Owewell UI

Owewell uses a sage background, warm paper, ruled rows and an outlined receipt mark.
Dark green receipts become pale mint in the dark theme. Both themes follow the device until
the user saves a choice. Instrument Serif sets the page titles. Inter handles controls and
ledger figures. Large balances use smaller cents while retaining the full currency string.
Labels explain the direction of money alongside color.

## Shared design system

Use the semantic colors and sizing in `packages/web/src/index.css`. The shared controls
and receipt surface live in `design-system.css`. The page styles own their layout.

| Role                    | Use                                                                                                                                                                     |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Page and section titles | Instrument Serif for the page title, Inter at 600 for sections. Reserve italic type for the guest introduction.                                                         |
| Text and numbers        | Inter at 16px for input, 14px for actions, 13px for labels and 12px for captions at default zoom. Use MoneyText for balances and keep cents in the accessible value.    |
| Spacing and shape       | Use the 4px spacing scale. Corners are 12px on fields and actions, 20px on panels and 24px on sheets. Reserve floating shadows for overlays.                            |
| Surfaces and borders    | Canvas surrounds paper cards. Use line for dividers and control-line for field edges. The latter has at least 3:1 contrast in each theme.                               |
| Receipts                | Use receipt-paper with receipt-ink and receipt-muted. Separate amounts with a dashed receipt-rule. The calculator adds a cut edge and two notches around the rule.      |
| Feedback                | Use the positive and negative colors alongside explicit direction or error text. Press feedback takes 140ms, reveals 220ms and entrances 320ms. Respect reduced motion. |

Use Button for form actions, inputClass for text controls, SelectField for native menus
and EntryAmount for bill, expense and payment totals. EntryAmount sizes long figures to the form
and shows one focus ring around the amount. Include visible labels, keyboard focus and a
44px target for primary controls. Keep native checkboxes inside the participant label.
CategoryGlyph and the Spending view share the same eight decorative CategoryIcon drawings.

The guest introduction pairs two illustrated receipts with the account-free message.
Form fields come first in reading order. The stronger receipt surface draws attention to
the amount owed and Copy summary. Show the You badge when the current person has a different name.

## Screen behavior

Your tabs keeps the balance beside the group list on larger screens and above it on phones.
The total always covers all active groups. Amounts owed to you and amounts you owe stay
separate when both exist, even if they cancel out. A group can have a payment before
its first expense. A zero personal balance can also leave other members owing money.

New group opens a name field and optional illustrated suggestions. Pending changes appear
above the directory, including unsaved splits and offline actions. Open personal balances
come first, with recent activity first within each section. Search by group name and the
balance filters narrow the list together. Archived matches stay folded until opened.
Hiding a selected group removes it from bulk actions. Deletion requires ownership of
all selected groups and a fresh confirmation if the selection or ownership changes.

The header links to Split a bill, and the wordmark returns to Your tabs.
A group opens on Activity, with a personal
balance and the primary action above it. Balances holds suggested transfers
and the settled recap. People opens the roster. A new group opens directly with Add people as the
primary action and still allows a solo expense. Once there are people to invite, the group exposes
a read-only link and explains how a named member joins.

Spending opens the confirmed ledger by day, category or payer. My activity separates
the viewer’s contributions from their own shares and shows recorded payments in the
remaining balance. The group name in the header returns to Activity. Guests see
category totals and balances without access to individual receipts. The settled recap
shows the viewer’s share privately and previews the exact text before sharing.

The public calculator starts with the amount. Enter advances to the first unnamed person
on a single bill. Add item sits beside the split options, and Add person sits beside the tip
control. Both actions focus the new field. A participant’s Set payer button and the native
payer menu update the same choice. With separate payers enabled under More options, the menu
sets the default and each item can override it.

Wide screens place the receipt beside the form. On phones, an inline summary shows the personal
share and net balance without covering the fields. View split moves focus to the full receipt.
Copy summary comes first in the receipt’s tab order.

Preview message shows the exact text that Copy summary places on the clipboard. Each amount
comes from the calculated shares and transfers. A per-person figure appears only when all
shares match to the cent. Duplicate names carry the same suffixes on the form, receipt and
message. When the sender is still named You, the message uses I and me. Use my name selects
the sender’s name for editing. Clipboard failure opens the preview for manual copying.

Start another bill keeps the current bill in the device’s draft picker and opens a blank bill.
If the browser cannot keep a copy, the current bill stays open. Starting fresh from a restored
draft still requires confirmation to discard it. The picker includes tips in bill totals.

Humor belongs in the introduction, not amounts, validation, payments or destructive decisions.
The split math, rounding, saved drafts, offline queue, group membership and shared Accounts
redirects retain their existing behavior. Movement respects the existing reduced-motion setting.
Browser and installed-app colors follow the page background.

The capture workflow and verification limits are in [quality checks](docs/quality.md).

Balance figures take priority over metadata. When both directions are present, the overview
shows owed-to-you and you-owe on separate receipt lines. Activity groups entries by date.
Expense rows align the total and the viewer’s share on the right, with payer and split method
under the description. Sheets use a grip on phones, distinct
selected modes, and a sticky action bar. Existing keyboard focus and scroll locking remain.

The receipt face appears in inviting empty states and successful status messages. Its nod and
blink run once on confirmation and are disabled for reduced motion. Errors retain their alert
icon and clear copy. Paper illustrations are decorative and do not contain ledger values.

The calculator leads each bill row with its amount. Descriptions and split methods live behind
a native keyboard-accessible disclosure; existing described, itemized or unequal drafts expose
their details automatically. Results emphasize the visitor’s own share before payment transfers.

Tips are an optional disclosure. Inline amount errors explain valid positive amounts before
saving. Blank calculators explain what is needed to produce an answer.

Expense entry shows the viewer’s share beneath the total and puts the payer, split method and people
before category choices. Category, date and note share a disclosure for total expenses,
expanded when editing or copying.
Successful new expenses remember only the group’s split method and participants on this device.
Amounts and exact/percentage allocations always start fresh; shares restart at one each.
Preferences are checked against the current roster and never override an edit or template.

Balances labels external payment links with the recipient and app, and shows them to the sender.
Record payment updates the ledger. Record a different amount opens the same ledger task with editable parties and amount.
The confirmation identifies sender, recipient, amount and payment method. Manual payment entry
keeps sender and recipient labels visible and summarizes the record before submission. The
recorded receipt gives its amount stronger hierarchy and announces the successful recording.

Group directory balances include explicit Owed to you / You owe labels. The overall balance
explains when opposing group balances net to zero without settling either group. Activity dates
are labeled as updates; new accounts have one first-group action and a labeled group-name field.

Group options support arrow keys, Home/End and Escape with focus returned to the trigger.
Rename and member edits show saving states and block repeated submissions. Detail-page group
and member names wrap rather than hiding their full text; notes and large amounts wrap safely.
Options use the theme’s surface for keyboard focus, and disabled controls retain a visible cue.

Unfinished expense and payment sheets ask before discarding changes, including browser back
and page exits. Expired sign-in errors offer a separate sign-in tab so entered fields remain
in the original form for retry. Offline payment records remain excluded from balances until
synced; invite conflicts refresh the roster and invalid links explain how to request a new one.

Expense and payment text inputs advance on Enter without submitting. Money fields request the
mobile Next key; narrow screens constrain large amounts and give participant choices a full
tap target. Installed apps refresh HTML, icons and metadata online while retaining cached
hashed bundles offline. Update checks never reload an unfinished form automatically.

Dialog keyboard traps include disclosure summaries and exclude hidden controls. Nested dialogs
handle their own keys. Closing Members and Add expense returns focus to the opening control.
Saving and payment recording expose polite status announcements and busy button states.

Payment receipts explicitly distinguish a saved ledger record from a money transfer. Shared invites explain that viewing is read-only and choosing an existing name connects that spot and its balances to an account. Long unbroken names wrap in payment and shared-member rows; large shared totals scale to fit without shortening the amount.

Group rows keep names and activity together, with right-aligned amounts and explicit balance
labels. Receipt faces connect the overview, group balance, split result and settled recap. Selection
and hover use the same soft green surface as other controls,
with a separate visible keyboard focus outline.

Expense and payment sheets show the amount in a bordered panel with an explicit label.
Participant rows have separate rules. Sender and recipient controls sit side by side when
there is room. The selected entry mode uses a raised paper surface. The amount panel owns
its visible focus outline so the numeric field has one clear cue.

Switching between a total and an itemized receipt asks before discarding typed entry data.
Format controls are disabled while saving. Choosing a format on an otherwise blank sheet
does not create a false unsaved-changes warning. Group renaming returns keyboard focus to
Group options, and receipt detail lines wrap so full item names remain readable.

Itemized receipt rows use numbered paper panels, aligned name and amount fields, quiet selected
participant tags and a dashed payer divider. Category choices use compact rounded rectangles
and highlight the selection with the accent color.

The result receipt labels the bill total separately from your share and the proposed transfers.
Results fade in once when they appear, only when reduced motion is not requested.

Payment-method selects keep native menus with an inset chevron and the shared field spacing.
Pointer use keeps a quiet border; keyboard navigation retains a visible focus outline.
Cancelling group creation closes the draft without validating its empty name and returns focus to the opening button.

Group creation keeps Dinner, Trip and Home as optional illustrated name ideas in a closed disclosure. Selection fills only the name, closes the ideas and returns focus to the field. These exact names use matching decorative art in the group directory; custom names retain their existing initials. No category, balance or ledger value is inferred from an illustration.
