# Step 5E browser evidence — 2026-12-16

Headless Edge 159 on Windows, local C++17 Release server at 127.0.0.1:8080,
baseline `5db6ca4`. These are the original Step 5E captures, before Step 5F-A.
All eight copies matched their source SHA-256 hashes. No private data was
visible during review.

| Screenshot | View |
|---|---|
| [osflow-desktop-overview.png](osflow-desktop-overview.png) | Module navigation and presets |
| [osflow-desktop-scheduling.png](osflow-desktop-scheduling.png) | FCFS timeline and timing metrics |
| [osflow-desktop-memory.png](osflow-desktop-memory.png) | Worst Fit allocation and failed request |
| [osflow-mobile-paging.png](osflow-mobile-paging.png) | Optimal frame history |
| [osflow-task13-desktop-scheduling-comparison.png](osflow-task13-desktop-scheduling-comparison.png) | Mixed workload CPU comparison |
| [osflow-task13-desktop-memory-comparison.png](osflow-task13-desktop-memory-comparison.png) | Mixed workload partition comparison |
| [osflow-task13-desktop-paging-comparison.png](osflow-task13-desktop-paging-comparison.png) | Mixed workload hit and fault comparison |
| [osflow-task13-mobile-paging-comparison.png](osflow-task13-mobile-paging-comparison.png) | Mixed workload paging on a narrow screen |

Mobile views emulate 390 CSS pixels. Wide tables may require scrolling.
These snapshots cover selected states only. Both original scripts completed
functional checks but exited 1 during profile cleanup. See [the progress log](../../../PROGRESS.md).
