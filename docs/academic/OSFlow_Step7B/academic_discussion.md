# Academic discussion and report evidence mapping

## Section 9 — Experimental setup

The archived environment records Windows 11 Home Single Language, Ryzen 5 4600H (6 cores/12 logical processors), 8 GiB RAM, 512.11 GB NVMe SSD, MSYS2 UCRT64, GCC 16.2.0, C++17, CMake 4.5.1 and Ninja 1.13.2. The collection used an existing Release executable on loopback with a recorded SHA-256 fingerprint. These are the reported environment properties, not independently measured by this review. The host runs the solver; its hardware is not the simulated resource budget.

Four deterministic presets represent Low, Moderate, High and Mixed. There are 16 CPU, 12 memory, and 12 paging core cases. Four additional configurations yield 44 unique cases in total. RR q=2 and FIFO three frames are reused baseline observations. Each comparison uses the same ordered input within a workload; the supplementary experiment changes one parameter. Each unique case was recorded once. No repeated statistical trials, random sampling, or runtime benchmark was conducted. The Low CPU preset begins at arrival times 0 and 1; do not substitute the separate hand-worked acceptance case beginning at 1 and 2.

## Section 10 — Results and analysis

**CPU:** RR achieves minimum mean response in all four tested scenarios. SJF minimizes mean waiting and turnaround in Moderate and High, RR in Mixed; all policies tie on these two means in Low. For High, SJF decreases mean waiting from FCFS 15 to 10 (33.33%); RR decreases mean response from 15 to 5 (66.67%), yet its mean waiting is 18.6667, higher than SJF. In Mixed, RR reduces maximum individual waiting from 6 to 3 units compared with each other policy. Maximum waiting is one fairness-related indicator, not proof of overall fairness. All four policies tie in utilization and throughput within each workload; the model excludes context-switch cost. High has 33 busy units for six processes, and Mixed has 15 busy units and one initial idle unit. The lower throughput in High is influenced by burst distribution; do not attribute it solely to process count or congestion.

**Memory:** Best Fit accepts 16 of 17 requests, First Fit 12 and Worst Fit 11. The combined success fractions are 94.12%, 70.59% and 64.71%, respectively. Best Fit reduces aggregate waste by 48.05% relative to First Fit (385 to 200 units) and by 60.78% relative to Worst Fit (510 to 200 units). Interpret total waste alongside success and placed data because only successful allocations contribute to fragmentation. High demonstrates the difference between reserved capacity and useful data: First Fit and Worst Fit both reserve 450 of 510 units, but place 335 and 310 respectively. Fixed partitions are not split or reused while occupied. Best Fit's advantage is limited to these tested sequences.

**Paging:** Optimal leads or ties in all four scenarios, yielding 22 faults across 35 references compared with FIFO 28 and LRU 27. This is a 21.43% reduction in faults relative to FIFO for the pooled reference count. The combined ratio is reference-weighted (total faults divided by 35), not an unweighted mean of per-scenario percentages. In High, FIFO (9 faults) outperforms LRU (10), illustrating workload dependence. Optimal requires future references and is an offline benchmark. Equal fault counts need not imply identical final frame states.

## Section 11 — Risk and security analysis

| Category | Evidence or limitation | Treatment |
|---|---|---|
| Long waits / starvation | High FCFS maximum wait 27 units; SJF and Priority may delay long or lower-priority jobs. | Observed finite delays are not starvation; ongoing-arrival starvation is theoretical. Aging not implemented. |
| Memory pressure | Failed requests and internal fragmentation observed. | Fixed partitions, valid failure reasons and bounded inputs; no dynamic quotas claimed. |
| Page replacement pressure | High LRU has 10 faults; FIFO anomaly observed. | Compare policies and frame counts; no claim about measured disk I/O or thrashing. |
| Excessive input / scheduler overload | Source audit reports bounded processes, slices, partitions, references, and safe numeric validation. | Existing validation and resource bounds; no measured scalability or load-test results. |
| Deadlock | Simulator does not model locks or resource dependency cycles. | Discuss as out-of-scope theoretical risk, not observed or mitigated by OSFlow. |
| Application security | Earlier audit reports safe text rendering and validation. | These safeguards are not penetration testing, authentication, or comprehensive security certification. |

## Section 12 — Optimization and improvement

Use original High RR q=2 as the baseline. q=1 improves mean response by 50% (5 to 2.5) while increasing mean waiting by 1.79% and interval count from 18 to 33. q=9 reduces mean wait by 19.64% and turnaround by 15.17%, but response increases 200% (5 to 15); it reproduces FCFS order for this workload. q=4 increases mean waiting and response while reducing intervals. State the objective before selecting a configuration. No setting dominates all measured objectives. Interval counts are simulated slices, not measured overhead. The evaluation changes a configuration, not source code or scheduling policy; the teacher's sample mentions modifying scheduling policies, so confirm whether parameter optimization satisfies that specific requirement before submission rather than claim a source modification.

Belady's anomaly is a separate controlled sensitivity experiment: FIFO with the same 12-reference sequence produces 9 faults at three frames and 10 faults at four (11.11% more; +8.33 percentage points fault ratio). This reproduces a known phenomenon; not a novel discovery or universal FIFO behavior.

## Section 13 — CEP attainment mapping (proposed)

| Teacher template characteristic | OSFlow evidence | Scope boundary |
|---|---|---|
| Open-ended problem | Policy and quantum selection depend on workload and objective. | No claim of a universal optimal scheduler. |
| Conflicting constraints | RR response versus SJF waiting; useful memory versus reservation; faults versus available frames. | Throughput does not vary by policy in these traces. |
| Diverse resources | Simulated CPU, fixed memory partitions, page frames. | No storage or I/O simulation. |
| Engineering judgment | Interpret multiple metrics, preserve fair comparisons, select objective-specific parameters. | Not automatic adaptation. |
| Investigation | 40 core and four supplemental deterministic observations; archive and independent cross-check. | No statistical generalizability. |
| Innovation | Integrated interactive visualization, algorithm comparison and trace-linked learning guidance. | Project-level design contribution, not a novel algorithm or adaptive scheduler. |

## Report limitations and decisions

The teacher's example template calls for adaptive resource management, MLFQ, dynamic priority adjustment and other mechanisms not implemented here. Retain its 15-section structure but describe OSFlow truthfully. Do not claim adaptive scheduling, deadlock detection, quotas, physical CPU/memory benchmarking, scalability testing, or improved learning outcomes. Actual beginner participants, physical-device and screen-reader tests remain outstanding; TEST-001 remains a deferred historical browser cleanup issue. No new experiments are required for the current evidence scope. The exact raw archive and Step 7B outputs should be preserved before final report writing. The teacher may need to confirm whether configuration-only optimization and the project's CEP scope meet course requirements.
