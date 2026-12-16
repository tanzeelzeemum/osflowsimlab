# Step 7A | Controlled simulation results

16 December 2026 · OSFlow SimLab · `7688112e4a3b2fd0e47d52b3a896c51f8103a2e9`

**The preferred CPU policy changed with the objective.** On High, SJF minimized average waiting (10) while RR minimized first response (5). Best Fit placed the most requests on every preset. Optimal achieved the fewest faults or tied for first on every sequence. High FIFO incurred one extra fault with four frames.

These are deterministic results from the local C++ API. Tables round to four decimal places where needed. The five CSVs include unrounded API numbers, per-job records and event sequences. A–D mean Low, Moderate, High and Mixed.

## 1. Workloads

Read CPU tuples as (arrival, burst, priority) in P1 onward order. Capacities follow B1 onward and requests follow P1 onward. The source is `frontend/assets/presets.js`. The file `workloads.json` retains every identifier.

| Set | CPU tuples | RR q | Capacities | Requests | Frames | Page accesses |
|---|---|---|---|---|---|---|
| A | (0,4,2) (1,2,1) | 2 | 100 60 | 55 90 | 2 | 1 2 1 3 1 |
| B | (0,7,2) (2,4,1) (4,1,3) | 2 | 90 50 100 40 | 45 70 35 55 | 3 | 7 0 1 2 0 3 0 4 |
| C | (0,7,3) (0,4,1) (0,9,4) (0,5,2) (0,2,1) (0,6,3) | 2 | 120 80 60 150 100 | 75 110 55 130 95 70 | 3 | 1 2 3 4 1 2 5 1 2 3 4 5 |
| D | (1,5,3) (2,1,1) (6,7,2) (8,2,1) | 3 | 100 60 200 75 120 | 65 50 115 190 70 | 3 | 1 2 1 3 4 2 5 1 2 3 |

A is short enough to trace by hand. Its arrivals 0 and 1 differ from the §17 acceptance example's 1 and 2. B makes later short jobs compete with a longer first job. C isolates queue order with simultaneous arrivals, creates six requests for five partitions and stresses three frames with five distinct pages. D combines staggered arrivals, an initial idle interval, varied sizes and repeated accesses. The three modules use separate input sets.

## 2. CPU scheduling · 16 core runs

Wait, turnaround and response are arithmetic means in simulated time units. Max wait is the largest individual waiting time. Jobs/unit is throughput. SJF and Priority are non-preemptive. Smaller priority numbers rank first.

| Set | Policy | Wait | Turnaround | Response | Busy | Idle | Elapsed | Util. % | Jobs/unit | Max wait |
|---|---|---|---|---|---|---|---|---|---|---|
| A | FCFS | 1.5 | 4.5 | 1.5 | 6 | 0 | 6 | 100 | 0.3333 | 3 |
| A | SJF | 1.5 | 4.5 | 1.5 | 6 | 0 | 6 | 100 | 0.3333 | 3 |
| A | RR | 1.5 | 4.5 | 0.5 | 6 | 0 | 6 | 100 | 0.3333 | 2 |
| A | Priority | 1.5 | 4.5 | 1.5 | 6 | 0 | 6 | 100 | 0.3333 | 3 |
| B | FCFS | 4 | 8 | 4 | 12 | 0 | 12 | 100 | 0.25 | 7 |
| B | SJF | 3 | 7 | 3 | 12 | 0 | 12 | 100 | 0.25 | 6 |
| B | RR | 3.3333 | 7.3333 | 0.6667 | 12 | 0 | 12 | 100 | 0.25 | 5 |
| B | Priority | 4 | 8 | 4 | 12 | 0 | 12 | 100 | 0.25 | 7 |
| C | FCFS | 15 | 20.5 | 15 | 33 | 0 | 33 | 100 | 0.1818 | 27 |
| C | SJF | 10 | 15.5 | 10 | 33 | 0 | 33 | 100 | 0.1818 | 24 |
| C | RR | 18.6667 | 24.1667 | 5 | 33 | 0 | 33 | 100 | 0.1818 | 24 |
| C | Priority | 10.5 | 16 | 10.5 | 33 | 0 | 33 | 100 | 0.1818 | 24 |
| D | FCFS | 2.75 | 6.5 | 2.75 | 15 | 1 | 16 | 93.75 | 0.25 | 6 |
| D | SJF | 2.75 | 6.5 | 2.75 | 15 | 1 | 16 | 93.75 | 0.25 | 6 |
| D | RR | 2 | 5.75 | 1.25 | 15 | 1 | 16 | 93.75 | 0.25 | 3 |
| D | Priority | 2.75 | 6.5 | 2.75 | 15 | 1 | 16 | 93.75 | 0.25 | 6 |

- **A.** All policies tie on wait and turnaround. RR cuts P2's initial delay from 3 to 1 but adds 2 waiting units to P1.
- **B.** SJF minimizes mean wait and turnaround. RR responds fastest and reduces maximum wait to 5. FCFS and Priority tie. SJF lets P3 finish sooner at the cost of one extra waiting unit for P2 compared with FCFS.
- **C.** SJF improves mean wait over FCFS by 5. Priority gives P2 immediate service, but P3 waits 24 under both SJF and Priority. RR starts every job by time 10, yet P1 waits 23 units across later turns. Early response and low total waiting are distinct objectives.
- **D.** RR has the lowest three timing means and lowers maximum wait from 6 to 3. The other policies tie on the summary. P3 still waits 3 under RR versus 1 otherwise.
- Within each set all four policies tie on utilization, throughput, busy, idle and elapsed time. The simulator runs available work without switch penalties. D begins with one idle unit before P1 arrives. No physical CPU usage was measured.

## 3. Fixed-partition memory · 12 core runs

OK and Fail count requests. Used and Free count partitions. Capacity, Reserved, Available, Placed, Waste and Mean waste are memory units. Assignments follow request order. SIZE means no free block was large enough. FULL means no free partition remained.

| Set | Fit | OK | Fail | Used | Free | Capacity | Reserved | Available | Placed | Waste | Mean waste | Data % | Reserved % | Assignments |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| A | First | 1 | 1 | 1 | 1 | 160 | 100 | 60 | 55 | 45 | 45 | 34.375 | 62.5 | B1 SIZE |
| A | Best | 2 | 0 | 2 | 0 | 160 | 160 | 0 | 145 | 15 | 7.5 | 90.625 | 100 | B2 B1 |
| A | Worst | 1 | 1 | 1 | 1 | 160 | 100 | 60 | 55 | 45 | 45 | 34.375 | 62.5 | B1 SIZE |
| B | First | 3 | 1 | 3 | 1 | 280 | 240 | 40 | 150 | 90 | 30 | 53.5714 | 85.7143 | B1 B3 B2 SIZE |
| B | Best | 4 | 0 | 4 | 0 | 280 | 280 | 0 | 205 | 75 | 18.75 | 73.2143 | 100 | B2 B1 B4 B3 |
| B | Worst | 3 | 1 | 3 | 1 | 280 | 240 | 40 | 150 | 90 | 30 | 53.5714 | 85.7143 | B3 B1 B2 SIZE |
| C | First | 4 | 2 | 4 | 1 | 510 | 450 | 60 | 335 | 115 | 28.75 | 65.6863 | 88.2353 | B1 B4 B2 SIZE B5 SIZE |
| C | Best | 5 | 1 | 5 | 0 | 510 | 510 | 0 | 465 | 45 | 9 | 91.1765 | 100 | B2 B1 B3 B4 B5 FULL |
| C | Worst | 4 | 2 | 4 | 1 | 510 | 450 | 60 | 310 | 140 | 35 | 60.7843 | 88.2353 | B4 B1 B5 SIZE SIZE B2 |
| D | First | 4 | 1 | 4 | 1 | 555 | 435 | 120 | 300 | 135 | 33.75 | 54.0541 | 78.3784 | B1 B2 B3 SIZE B4 |
| D | Best | 5 | 0 | 5 | 0 | 555 | 555 | 0 | 490 | 65 | 13 | 88.2883 | 100 | B4 B2 B5 B3 B1 |
| D | Worst | 3 | 2 | 3 | 2 | 555 | 420 | 135 | 185 | 235 | 78.3333 | 33.3333 | 75.6757 | B3 B5 SIZE SIZE B1 |

Best Fit reduced both failures and total internal waste on each of these four inputs. A and B show First and Worst Fit tying on the summaries even when assignments differ in B. In A the 45 unused units in B1 cannot combine with free B2 to satisfy 90. In C, even Best Fit cannot fit six requests into five fixed partitions. First and Worst both reserved 450 units there, but placed 335 and 310 respectively. Reserved utilization alone hides this difference. In D, Worst Fit reserves the only 200-unit block for 65, later rejecting both 115 and 190. No successful allocation is released during a run.

## 4. Page replacement · 12 core runs

| Set | Policy | Frames | Accesses | Faults | Hits | Fault % | Hit % | Final slots |
|---|---|---|---|---|---|---|---|---|
| A | FIFO | 2 | 5 | 4 | 1 | 80 | 20 | 3, 1 |
| A | LRU | 2 | 5 | 3 | 2 | 60 | 40 | 1, 3 |
| A | Optimal | 2 | 5 | 3 | 2 | 60 | 40 | 1, 3 |
| B | FIFO | 3 | 8 | 7 | 1 | 87.5 | 12.5 | 4, 3, 0 |
| B | LRU | 3 | 8 | 6 | 2 | 75 | 25 | 4, 0, 3 |
| B | Optimal | 3 | 8 | 6 | 2 | 75 | 25 | 4, 0, 1 |
| C | FIFO | 3 | 12 | 9 | 3 | 75 | 25 | 5, 3, 4 |
| C | LRU | 3 | 12 | 10 | 2 | 83.3333 | 16.6667 | 3, 4, 5 |
| C | Optimal | 3 | 12 | 7 | 5 | 58.3333 | 41.6667 | 4, 2, 5 |
| D | FIFO | 3 | 10 | 8 | 2 | 80 | 20 | 2, 3, 1 |
| D | LRU | 3 | 10 | 8 | 2 | 80 | 20 | 2, 1, 3 |
| D | Optimal | 3 | 10 | 6 | 4 | 60 | 40 | 3, 2, 5 |

LRU and Optimal tie on faults and hits in A and B, even though B ends with different frame contents. In C, FIFO beats LRU by one fault and Optimal beats FIFO by two. D gives FIFO and LRU equal counts while Optimal avoids two faults. Faults and hits complement each other for fixed sequence length. Optimal relies on future knowledge, so its value here is as an offline benchmark.

## 5. Round Robin quantum · High

The q=2 row reuses C_scheduling_rr. Six simultaneous arrivals remove arrival timing as a confounder. q=1 tests finer rotation, q=4 allows some jobs to finish on their first turn and q=9 covers the longest burst. Only q varies. The first four measurement columns show value / signed change / relative change from q=2.

| q | Wait | Turnaround | Response | Intervals | P1–P6 waits | P1–P6 responses |
|---|---|---|---|---|---|---|
| 2 | 18.6667 / 0 / 0% | 24.1667 / 0 / 0% | 5 / 0 / 0% | 18 / 0 / 0% | 23, 12, 24, 22, 8, 23 | 0, 2, 4, 6, 8, 10 |
| 1 | 19 / 0.3333 / 1.7857% | 24.5 / 0.3333 / 1.3793% | 2.5 / -2.5 / -50% | 33 / 15 / 83.3333% | 23, 15, 24, 20, 9, 23 | 0, 1, 2, 3, 4, 5 |
| 4 | 18.8333 / 0.1667 / 0.8929% | 24.3333 / 0.1667 / 0.6897% | 9.6667 / 4.6667 / 93.3333% | 11 / -7 / -38.8889% | 18, 4, 24, 25, 16, 26 | 0, 4, 8, 12, 16, 18 |
| 9 | 15 / -3.6667 / -19.6429% | 20.5 / -3.6667 / -15.1724% | 15 / 10 / 200% | 6 / -12 / -66.6667% | 0, 7, 11, 20, 25, 27 | 0, 7, 11, 20, 25, 27 |

All settings used 33 busy units, zero idle units, 100% simulated utilization and 6/33 processes per unit. The time and throughput changes are zero for those shared totals. Intervals count recorded slices. No measured switching cost is implied.

For first response, q=1 halves the mean and gets P6 started by time 5 instead of 10, with a 0.3333 rise in mean wait. For average wait, q=9 gives the lowest tested value and reproduces FCFS order. P5 then waits 25 instead of 8. q=4 reduces intervals but raises both mean wait and response versus q=2. This is configuration tuning over four choices. The source and preset remain unchanged.

## 6. FIFO and Belady’s anomaly · High

C_paging_fifo supplies the three-frame baseline. One new four-frame case uses exactly the same references. Load means a fault into an empty slot. Evict means a fault replacing the indicated page. Frames are shown in slot order after each access.

| Step | Page | 3 frames | Event | 4 frames | Event |
|---|---|---|---|---|---|
| 1 | 1 | 1 – – | Load | 1 – – – | Load |
| 2 | 2 | 1 2 – | Load | 1 2 – – | Load |
| 3 | 3 | 1 2 3 | Load | 1 2 3 – | Load |
| 4 | 4 | 4 2 3 | Evict 1 | 1 2 3 4 | Load |
| 5 | 1 | 4 1 3 | Evict 2 | 1 2 3 4 | Hit |
| 6 | 2 | 4 1 2 | Evict 3 | 1 2 3 4 | Hit |
| 7 | 5 | 5 1 2 | Evict 4 | 5 2 3 4 | Evict 1 |
| 8 | 1 | 5 1 2 | Hit | 5 1 3 4 | Evict 2 |
| 9 | 2 | 5 1 2 | Hit | 5 1 2 4 | Evict 3 |
| 10 | 3 | 5 3 2 | Evict 1 | 5 1 2 3 | Evict 4 |
| 11 | 4 | 5 3 4 | Evict 2 | 4 1 2 3 | Evict 5 |
| 12 | 5 | 5 3 4 | Hit | 4 5 2 3 | Evict 1 |

Three frames gave **9 faults, 3 hits (75%, 25%)**. Four gave **10 faults, 2 hits (83.3333%, 16.6667%)**. That is +1 fault, +11.1111% relative, or +8.3333 percentage points in fault ratio. Four frames saved faults at steps 5 and 6 but lost hits at 8, 9 and 12. This sequence demonstrates Belady’s anomaly for FIFO. It does not predict the effect of more frames on every sequence.

## 7. Interpretation boundaries

| Category | Evidence or implication |
|---|---|
| Observed | Finite queue delays, fixed-block exhaustion, wasted reserved capacity and repeated page replacement constrained the simulated jobs. |
| Theoretical | Long or low-priority jobs can be postponed in an open system. Every submitted job finished here. No starvation duration, physical I/O or system scalability was measured. |
| Implemented safeguards | The API checks identifiers, numerical bounds, workload and trace limits. The collection checks input identity, raw hashes and mathematical consistency. These controls do not establish general security or performance guarantees. |
| Future work | If separately approved, vary one factor at a time across more distributions and compare tail waits. Aging, adaptive scheduling and switching penalties were outside this experiment. |

The sample comprises four purpose-built presets, one deterministic observation per distinct input and no randomized trials. Comparisons apply within a set. No significance test, hardware benchmark or universal ranking follows from these data.
