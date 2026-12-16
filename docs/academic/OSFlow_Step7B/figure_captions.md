# Figure captions — suggested numbering

Figures generated from verified Step 7A CSV values. PNG: 300 dpi; SVG: vector. Select the figures appropriate for the final report rather than inserting all automatically.

**Figure 1.** Average waiting time under four workloads. SJF leads in Moderate and High; RR leads in Mixed; Low is tied.

File: `figures/01_cpu_waiting.png` (also `.svg`).

**Figure 2.** Average turnaround time. Since mean burst is fixed within each workload, rankings match waiting-time rankings.

File: `figures/02_cpu_turnaround.png` (also `.svg`).

**Figure 3.** RR has the lowest average response time in all four tested workloads.

File: `figures/03_cpu_response.png` (also `.svg`).

**Figure 4.** All four policies have the same utilization per workload. Mixed includes one initial idle unit.

File: `figures/04_cpu_utilization.png` (also `.svg`).

**Figure 5.** Throughput is identical across policies within each workload; context-switch cost is excluded.

File: `figures/05_cpu_throughput.png` (also `.svg`).

**Figure 6.** Best Fit accepts the most requests for all four presets. Total request counts differ by workload: 2, 4, 6 and 5.

File: `figures/06_memory_success.png` (also `.svg`).

**Figure 7.** Best Fit has the lowest total internal fragmentation for each preset; compare with success counts to avoid interpreting failed allocations as efficiency.

File: `figures/07_memory_fragmentation.png` (also `.svg`).

**Figure 8.** High workload capacity is 510 units. First Fit and Worst Fit both reserve 450 units but place 335 and 310 units respectively.

File: `figures/08_memory_capacity.png` (also `.svg`).

**Figure 9.** Optimal leads or ties in every preset. FIFO beats LRU by one fault in High.

File: `figures/09_paging_faults.png` (also `.svg`).

**Figure 10.** Quantum 1 minimizes mean response among tested settings; quantum 9 minimizes mean waiting and turnaround. Lines guide the eye; untested quanta are not measured.

File: `figures/10_rr_quantum.png` (also `.svg`).

**Figure 11.** Same 12-reference sequence; FIFO records 9 faults with three frames and 10 with four. The extra frame increases faults by 11.11%.

File: `figures/11_belady_anomaly.png` (also `.svg`).