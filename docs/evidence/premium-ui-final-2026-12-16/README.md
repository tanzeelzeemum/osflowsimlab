# OSFlow SimLab premium dashboard · 2026-12-16

These are local Edge captures of the owner-approved interface before publication.
The revision in the records identifies the base of the working tree. The Git
commit containing this folder includes the UI changes exercised here.

## Reading the evidence

- [Nine full-page screenshots](review-for-chatgpt/) cover the overview, three
  simulations, three comparisons, tablet and phone. The desktop viewport was
  1440 × 900, tablet 768 × 1024 and phone 390 × 844 CSS pixels. Full-page PNGs
  include scrolled content and can exclude the 15 px scrollbar.
- [Six report figures](academic/) pair each module's comparison table and
  charts at 2× scale. Each image is 2300 pixels wide.
- [Measurements](measurements.csv) compare 98 matched states across
  1920 × 1080, 1440 × 900, 1366 × 768, 1024 × 768, 768 × 1024, 390 × 844
  and 360 × 800. Heights are CSS pixels. Region overflow is local to a panel.
- [Regression record](regression.txt) and [engineering review](REVIEW.md)
  document the original local run. Paths under build/ in the review are
  temporary local references. This folder preserves the selected results.

## Reproduce the examples

Open each module with the example inputs, run to completion and compare
algorithms. See [the acceptance contract](../../../PROJECT_PLAN.md) §17.

- CPU uses P1 arriving at 1 with burst 4 and P2 arriving at 2 with burst 2.
  FCFS averages 1.5 waiting units. Round Robin with quantum 2 gives waits 2 and 1.
- Memory uses blocks [100, 60] and requests [55, 90]. Best Fit places both.
  First Fit and Worst Fit each fail once. Compare reserved and user-data utilization.
- Paging uses two frames and [1, 2, 1, 3, 1]. FIFO faults on 80% of references.
  LRU and Optimal each fault on 60%.

## Limits

These examples illustrate correctness and layout. They are not a production
benchmark. Browser assertions completed, but the scripts exited 1 during
profile cleanup (TEST-001). Physical devices, screen readers, projection
and direct Figma parity remain unverified. Visual scores are subjective.
