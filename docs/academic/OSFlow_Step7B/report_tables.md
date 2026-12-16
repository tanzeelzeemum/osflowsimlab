# OSFlow SimLab — Step 7B report tables

Experimental baseline: `7688112e4a3b2fd0e47d52b3a896c51f8103a2e9`. Collection: 16 December 2026. Source: verified archive; values rounded only for presentation. SJF and Priority are non-preemptive. All times and capacities are simulated.

## Table 1. CPU scheduling timing metrics

| Workload | Algorithm | Mean wait | Mean turnaround | Mean response | Max individual wait |
| --- | --- | --- | --- | --- | --- |
| Low | FCFS | 1.5000 | 4.5000 | 1.5000 | 3 |
| Low | SJF | 1.5000 | 4.5000 | 1.5000 | 3 |
| Low | Round Robin | 1.5000 | 4.5000 | 0.5000 | 2 |
| Low | Priority | 1.5000 | 4.5000 | 1.5000 | 3 |
| Moderate | FCFS | 4.0000 | 8.0000 | 4.0000 | 7 |
| Moderate | SJF | 3.0000 | 7.0000 | 3.0000 | 6 |
| Moderate | Round Robin | 3.3333 | 7.3333 | 0.6667 | 5 |
| Moderate | Priority | 4.0000 | 8.0000 | 4.0000 | 7 |
| High | FCFS | 15.0000 | 20.5000 | 15.0000 | 27 |
| High | SJF | 10.0000 | 15.5000 | 10.0000 | 24 |
| High | Round Robin | 18.6667 | 24.1667 | 5.0000 | 24 |
| High | Priority | 10.5000 | 16.0000 | 10.5000 | 24 |
| Mixed | FCFS | 2.7500 | 6.5000 | 2.7500 | 6 |
| Mixed | SJF | 2.7500 | 6.5000 | 2.7500 | 6 |
| Mixed | Round Robin | 2.0000 | 5.7500 | 1.2500 | 3 |
| Mixed | Priority | 2.7500 | 6.5000 | 2.7500 | 6 |

## Table 2. CPU resource totals (identical for all four policies within each workload)

| Workload | Busy | Idle | Elapsed | Utilization (%) | Throughput (processes/time unit) |
| --- | --- | --- | --- | --- | --- |
| Low | 6 | 0 | 6 | 100.00 | 0.333333 |
| Moderate | 12 | 0 | 12 | 100.00 | 0.250000 |
| High | 33 | 0 | 33 | 100.00 | 0.181818 |
| Mixed | 15 | 1 | 16 | 93.75 | 0.250000 |

## Table 3. Allocation and fragmentation

| Workload | Algorithm | Success | Failure | Occupied | Free partitions | Total waste | Mean waste |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | First Fit | 1 | 1 | 1 | 1 | 45 | 45.00 |
| Low | Best Fit | 2 | 0 | 2 | 0 | 15 | 7.50 |
| Low | Worst Fit | 1 | 1 | 1 | 1 | 45 | 45.00 |
| Moderate | First Fit | 3 | 1 | 3 | 1 | 90 | 30.00 |
| Moderate | Best Fit | 4 | 0 | 4 | 0 | 75 | 18.75 |
| Moderate | Worst Fit | 3 | 1 | 3 | 1 | 90 | 30.00 |
| High | First Fit | 4 | 2 | 4 | 1 | 115 | 28.75 |
| High | Best Fit | 5 | 1 | 5 | 0 | 45 | 9.00 |
| High | Worst Fit | 4 | 2 | 4 | 1 | 140 | 35.00 |
| Mixed | First Fit | 4 | 1 | 4 | 1 | 135 | 33.75 |
| Mixed | Best Fit | 5 | 0 | 5 | 0 | 65 | 13.00 |
| Mixed | Worst Fit | 3 | 2 | 3 | 2 | 235 | 78.33 |

## Table 4. Memory capacity and utilization

| Workload | Algorithm | Capacity | Reserved | Free capacity | Placed | Data (%) | Reserved (%) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | First Fit | 160 | 100 | 60 | 55 | 34.375 | 62.500 |
| Low | Best Fit | 160 | 160 | 0 | 145 | 90.625 | 100.000 |
| Low | Worst Fit | 160 | 100 | 60 | 55 | 34.375 | 62.500 |
| Moderate | First Fit | 280 | 240 | 40 | 150 | 53.571 | 85.714 |
| Moderate | Best Fit | 280 | 280 | 0 | 205 | 73.214 | 100.000 |
| Moderate | Worst Fit | 280 | 240 | 40 | 150 | 53.571 | 85.714 |
| High | First Fit | 510 | 450 | 60 | 335 | 65.686 | 88.235 |
| High | Best Fit | 510 | 510 | 0 | 465 | 91.176 | 100.000 |
| High | Worst Fit | 510 | 450 | 60 | 310 | 60.784 | 88.235 |
| Mixed | First Fit | 555 | 435 | 120 | 300 | 54.054 | 78.378 |
| Mixed | Best Fit | 555 | 555 | 0 | 490 | 88.288 | 100.000 |
| Mixed | Worst Fit | 555 | 420 | 135 | 185 | 33.333 | 75.676 |

## Table 5. Page replacement

| Workload | Algorithm | Frames | References | Faults | Hits | Fault (%) | Hit (%) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Low | FIFO | 2 | 5 | 4 | 1 | 80.00 | 20.00 |
| Low | LRU | 2 | 5 | 3 | 2 | 60.00 | 40.00 |
| Low | Optimal | 2 | 5 | 3 | 2 | 60.00 | 40.00 |
| Moderate | FIFO | 3 | 8 | 7 | 1 | 87.50 | 12.50 |
| Moderate | LRU | 3 | 8 | 6 | 2 | 75.00 | 25.00 |
| Moderate | Optimal | 3 | 8 | 6 | 2 | 75.00 | 25.00 |
| High | FIFO | 3 | 12 | 9 | 3 | 75.00 | 25.00 |
| High | LRU | 3 | 12 | 10 | 2 | 83.33 | 16.67 |
| High | Optimal | 3 | 12 | 7 | 5 | 58.33 | 41.67 |
| Mixed | FIFO | 3 | 10 | 8 | 2 | 80.00 | 20.00 |
| Mixed | LRU | 3 | 10 | 8 | 2 | 80.00 | 20.00 |
| Mixed | Optimal | 3 | 10 | 6 | 4 | 60.00 | 40.00 |

## Table 6. RR quantum trade-offs (High workload)

| Quantum | Source | Mean wait | Mean turnaround | Mean response | Intervals |
| --- | --- | --- | --- | --- | --- |
| 1 | supplement | 19.0000 | 24.5000 | 2.5000 | 33 |
| 2 | core | 18.6667 | 24.1667 | 5.0000 | 18 |
| 4 | supplement | 18.8333 | 24.3333 | 9.6667 | 11 |
| 9 | supplement | 15.0000 | 20.5000 | 15.0000 | 6 |

Utilization is 100% and throughput is 6/33 = 0.181818 for each tested quantum.

## Table 7. FIFO Belady experiment (High reference sequence)

| Frames | Source | References | Faults | Hits | Fault (%) | Hit (%) |
| --- | --- | --- | --- | --- | --- | --- |
| 3 | core | 12 | 9 | 3 | 75.00 | 25.00 |
| 4 | supplement | 12 | 10 | 2 | 83.33 | 16.67 |
