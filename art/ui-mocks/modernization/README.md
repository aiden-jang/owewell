# Modernization proposal

Separate design references for the public calculator, result receipt, group directory,
activity, settlement plan, expense and payment sheets, shared tab, first group and settled recap.
The application source remains unchanged until the design is approved.

The proposed palette uses pale sage `#f2f5ef`, paper `#fffefa`, ink `#203b37`, deep green
`#214e47`, muted green `#62736c` and a quiet green surface `#e5ede1`. Instrument Serif
retains the product’s receipt identity in page headings; Inter carries controls and amounts.
The result receipt is the strongest visual element. Group rows and forms stay quiet.
Phone layouts preserve complete amount labels, 44-pixel controls and a visible sheet footer.

Before views mount the current React components against an in-memory router and isolated
synthetic GET responses. Review storage is in memory. Realtime and analytics are omitted
from this harness. The proposal is separate HTML and CSS; it does not change ledger behavior.
The calculator result uses the shipped $48 example. Other views use the same two-person,
$120 dinner scenario as the application’s capture workflow.

Build the current CSS and then the self-contained comparison from the repository root:

```sh
node packages/web/node_modules/vite/bin/vite.js build packages/web --config packages/web/vite.config.ts --outDir ../../test-results/modernization/build
node art/ui-mocks/modernization/build.mjs
```

Open `test-results/modernization/owewell-review.html` in the system default browser.
Generated output remains ignored. Desktop uses 1440 × 900; phone uses 390 × 780.
Light and dark themes give forty matching comparisons across ten screens.
