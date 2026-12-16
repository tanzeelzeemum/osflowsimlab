# Data integrity record · 2026-12-16

Baseline `7688112e4a3b2fd0e47d52b3a896c51f8103a2e9`. Local API health returned OSFlow, version 1.0, status ok. Evidence includes the raw message bodies and request/response digests in run.json.

| Verification | Result |
|---|---|
| Unique IDs and distinct request bodies | 44 of 44 |
| Core cases | 16 scheduling, 12 memory, 12 paging. Exactly 40, no duplicates or missing cases |
| Additional requests | Three RR alternatives and one FIFO alternative |
| HTTP 200, valid JSON and expected algorithm | 44 of 44, zero failed |
| Raw files | 80 core and 8 supplementary, 88 SHA-256 comparisons passed |
| Input identity | All matched the imported preset definitions with only policy-specific parameters and designated supplementary changes |
| Scheduling | 19 traces passed including 3 supplementary cases |
| Allocation | 12 traces passed |
| Paging | 13 traces passed including 1 supplementary case |
| Summary CSVs | 16 + 12 + 12 rows |
| Supplementary CSVs | 4 + 2 rows including two explicitly reused baselines |
| Independent CSV parse | 540 of 540 top-level response and flattened summary fields matched across 46 exported rows, including ordered JSON arrays |
| Final offline verifier | Exit 0. No unresolved integrity failures |

The initial export carried page order in workloads.json, requests and trace steps but lacked a separate references column in both paging tables. An independent PowerShell Import-Csv read and comparison with parsed raw JSON detected 14 missing field copies across 12 core and 2 supplementary rows. The exporter was updated to include and validate this array. Running export and verify against the original raw files resolved all 14 omissions. No request was repeated or response changed. The second independent parse matched every response field. Derived columns are additional to that field count.

## What the checks establish

- CPU intervals start at zero, are contiguous and positive, and agree with recorded busy and idle totals. The verifier matches every job to the input, burst duration, first start and last finish, then checks per-job and average timing identities, utilization and throughput.
- Memory snapshots replay the returned assignment into an eligible free block. Failure reasons agree with remaining eligibility. Counts, capacity balances, waste, successful-request denominator and utilization fractions match the final state.
- Every paging step checks the requested page, prior membership, eviction or empty-slot placement, written slot, post-state and cumulative counts. Final frames and ratios agree. These are consistency checks against the recorded decisions, not an independent reimplementation of all selection policies.
- Integers and identifiers must match exactly. Recomputed floating-point relationships allow absolute error at most 1e-12. CSV values preserve the round-trip numeric values. Raw JSON preserves the original spelling and precision.
- The four original academic acceptance cases were reviewed as prior evidence. They were not counted as formal observations.

Run `node docs/academic/experiments-2026-12-16/experiment.mjs verify docs/academic/experiments-2026-12-16` from the repository root. It reads the local files without starting a server or rewriting results.
