# OSFlow SimLab educational release · 2026-12-16

These local Edge captures show how students can explore algorithms, enter
inputs, read formulas and explain individual decisions. They were captured
on the educational working tree based on 12951d6, before deployment.

| Screenshot | What to inspect |
|---|---|
| [01 Quick Start](01-quick-start.png) | Module choices, Low preset recommendation and simulated measurements |
| [02 CPU algorithm](02-cpu-algorithm.png) | Round Robin rules, trade-offs and quantum exercise |
| [03 CPU metrics](03-cpu-metrics.png) | Timing formulas and worked FCFS example |
| [04 Memory decision](04-memory-decision.png) | Why Worst Fit reserves 100 for 55 |
| [05 Memory metrics](05-memory-metrics.png) | Internal fragmentation and two utilization ratios sharing the same total capacity |
| [06 Paging decision](06-paging-decision.png) | Optimal eviction at the fourth reference |
| [07 Paging algorithm](07-paging-algorithm.png) | Future knowledge and offline benchmarking |
| [08 Workloads](08-workloads.png) | Preset differences and replacement behavior |
| [09 Mobile help](09-mobile-help.png) | Expanded guide at 390 CSS pixels |

Several images focus on a panel. The [expert review](REVIEW.md) describes
the local capture workflow. Its references to preview.png, the build folder,
backup and test harness describe local artifacts outside this archive.

## Verification and limits

The [coverage matrix](coverage.csv) maps EDU-001 through EDU-018 to source.
The [technical checks](technical.md) explain the rules and arithmetic.
The [walkthrough](walkthrough.txt) covered ten guides, four academic cases
and 40 layout states at 1440, 1024, 768, 390 and 360 px. No unintended
page-wide horizontal overflow was detected.

The [dashboard](dashboard.txt), [comparison](comparison.txt) and walkthrough
scripts completed their functional assertions and exited 1 during temporary
profile cleanup (TEST-001). The original log exports already omitted local
paths. The archive retains those redactions and the error outcomes. No
profiles, machine-specific build output or extra captures are included.

The owner reported an independent subjective assessment of 9.4/10 across
the nine screenshots. The expert review found support for all ten learning
objectives. Student comprehension and physical-device behavior remain unmeasured.
