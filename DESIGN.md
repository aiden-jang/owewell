# Owewell UI

Owewell takes its visual cues from a café receipt: warm ivory, deep teal, ruled rows and an inked
receipt mark. Instrument Serif is locally served for expressive headings and empty or settled states.
Inter handles controls and ledger figures. Warm and dark themes follow the device until an explicit
choice is saved. Teal identifies actions, and words carry the direction of money alongside color.

The overview pairs a balance receipt with a ruled group directory on wide screens. A group opens on
Activity, with a personal balance and the primary action above it. Balances holds suggested transfers
and the settled recap. People opens the roster. A new group opens directly with Add people as the
primary action and still allows a solo expense. Once there are people to invite, the group exposes
a read-only link and explains how a named member joins.

The public calculator starts with the amount, followed by people and the payer. Tips, separate
payers and unequal splits are available as needed. Wide screens place the result beside the input.
On phones, a result link jumps from the form to the copy action. The result starts with the viewer’s
net balance, shows their share separately, and lists every transfer.

Humor belongs in the introduction, not amounts, validation, payments or destructive decisions.
The split math, rounding, saved drafts, offline queue, group membership and shared Accounts
redirects retain their existing behavior. Movement respects the existing reduced-motion setting.
Icons, installed-app metadata and sharing graphics use the shipped warm palette.

The capture workflow and verification limits are in [quality checks](docs/quality.md).

Balance figures take priority over metadata. When both directions are present, the overview
shows owed-to-you and you-owe on separate receipt lines. Ledger amounts align on the right, with quieter
payer/date text and consistently sized category glyphs. Sheets use a grip on phones, distinct
selected modes, and a sticky action bar. Existing keyboard focus and scroll locking remain.

The receipt face appears in inviting empty states and successful status messages. Its nod and
blink run once on confirmation and are disabled for reduced motion. Errors retain their alert
icon and clear copy. Paper illustrations are decorative and do not contain ledger values.

Activity rows separate stronger titles and amounts from quieter payer metadata.

The calculator leads each bill row with its amount. Descriptions and split methods live behind
a native keyboard-accessible disclosure; existing described, itemized or unequal drafts expose
their details automatically. Results emphasize the visitor’s own share before payment transfers.

Payer selection is one labeled Who paid? control. Tips are an optional disclosure. Inline amount
errors explain valid positive amounts before saving. Copy summary is the primary result action;
saving stays secondary. Blank calculators explain what is needed to produce an answer.

Expense entry shows the viewer’s share beneath the total and puts the payer, split method and people
before category choices. Optional date and note live in a disclosure for total expenses,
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
and hover use the same soft teal surface as other controls,
with a separate visible keyboard focus outline.

Expense, itemized receipt and payment sheets share a dashed total panel with an explicit label
and medium-weight numerals. Participant rows sit inside a quiet ruled boundary; sender and
recipient controls share one panel. Selected entry modes use a soft teal surface and subtle
shadow. The total panel owns its visible focus outline so the numeric field has one clear cue.

Switching between a total and an itemized receipt asks before discarding typed entry data.
Format controls are disabled while saving. Choosing a format on an otherwise blank sheet
does not create a false unsaved-changes warning. Group renaming returns keyboard focus to
Group options, and receipt detail lines wrap so full item names remain readable.

Itemized receipt rows use numbered paper panels, aligned name and amount fields, quiet selected
participant tags and a dashed payer divider. Category choices use compact rounded rectangles
and reserve teal for the selection. Form order, native controls and calculation behavior remain.

Calculator bill rows use soft paper panels, medium-weight amounts and dashed disclosure rules.
The result receipt labels the bill total separately from your share and the proposed transfers.
Results fade in once when they appear, only when reduced motion is not requested.

Payment-method selects keep native menus with an inset chevron and the shared field spacing.
Pointer use keeps a quiet border; keyboard navigation retains a visible focus outline.
Cancelling group creation closes the draft without validating its empty name and returns focus to New.

Group creation keeps Dinner, Trip and Home as optional illustrated name ideas in a closed disclosure. Selection fills only the name, closes the ideas and returns focus to the field. These exact names use matching decorative art in the group directory; custom names retain their existing initials. No category, balance or ledger value is inferred from an illustration.
