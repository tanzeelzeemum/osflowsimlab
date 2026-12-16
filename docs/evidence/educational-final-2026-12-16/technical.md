# Technical accuracy checks

Paths are relative to the repository. Line references describe the reviewed tree.

- CPU ordering follows src/fcfs.cpp:45–48, src/sjf.cpp:49–59 and
  src/priority.cpp:49–59. Equal arrivals with equal keys retained P1 first.
  src/round_robin.cpp:81–84,100–105,130–146 admits arrivals through the
  cutoff before requeueing. With P1 at 0, burst 4, P2 at 2 and quantum 2,
  P2 ran second. No preemption for SJF or Priority. No aging or switch costs.
- CPU arithmetic follows src/fcfs.cpp:57–83 and src/api_simulations.cpp:107–152.
  Default FCFS timeline idle 0–1, P1 1–5, P2 5–7. Completion minus arrival
  gives 4 and 5. Subtract bursts for waits 0 and 3. First starts minus arrival
  give responses 0 and 3. Busy 6 divided by elapsed 7 gives 85.7143%.
  Throughput is 2/7 displayed as 0.28571. RR q=2 ran P1, P2, P1 after
  initial idle with waits 2 and 1. Both means were 1.5.
- Allocation follows src/fixed_block_allocation.hpp:58–94, src/first_fit.cpp:10–17,
  src/best_fit.cpp:13–16 and src/worst_fit.cpp:15–18,39–50. Both equal
  partitions eligible gave B1 first for all policies. The original requests
  55 and 90 with blocks 100 and 60 produced placements 100 then failure
  for First/Worst Fit and 60 then 100 for Best Fit. No splitting or reuse.
  src/api_simulations.cpp:236–291 distinguishes failure reasons. 100 − 55
  gives 45 internal waste. The denominator is successful placements, with
  zero confirmed for no successes. Data and reserved percentages divide by
  total capacity 160, giving 34.375% and 62.5%.
- src/fifo.cpp:15–34 only advances on insertion. src/lru.cpp:23–35
  refreshes hits. src/optimal.cpp:38–55 selects the first maximum next use.
  With two slots and 1,2,3, Optimal replaced slot 0. With 1,2,1,3,1 the
  fourth access evicted 1 under FIFO and 2 under LRU and Optimal. Faults/hits
  were 4/1 and 3/2 respectively. src/page_replacement_internal.hpp:56–62
  divides by reference count. API inputs require nonempty sequences.
- src/api_simulations.cpp:28–35 and src/api_validation.hpp:49–57 define limits.
  frontend/assets/app.js:58–132,381–415 validates and checks revisions.
  frontend/assets/views.js:663 onward uses only the submitted snapshot and
  returned trace. Recorded completion identifies unfinished RR turns.
  LRU looks backward and Optimal forward only for the recorded victim.
  No complete candidate list or hidden queue is inferred. The current reason
  is plain text outside live regions. Input edits and offline failure removed
  previous explanations. Formatting retained 3E-6%, 2E-8 and 9,007,199,254,740,993.
- frontend/assets/presets.js:9–90 supplies all four presets. The High FIFO
  exercise asks a question. No Belady experiment result is claimed.
