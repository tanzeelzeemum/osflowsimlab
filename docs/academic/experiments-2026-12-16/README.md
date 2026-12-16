# OSFlow SimLab | Step 7A experiment archive

Baseline `7688112e4a3b2fd0e47d52b3a896c51f8103a2e9` · 16 December 2026 · local C++ Release backend

Read [findings and tables](experiment_summary.md), [environment](environment.md), [integrity checks](integrity.md) and [exact inputs](workloads.json). The script imports workloadPresets from frontend/assets/presets.js. It converts tuples to named API fields without reordering. All four workloads use all ten policies. Within a scenario, algorithms receive identical ordered inputs for their module. Only RR receives a quantum. Each distinct request is sent once, sequentially. No production calls are needed.

## Counts and data

- [CPU](cpu_results.csv), [memory](memory_results.csv) and [paging](paging_results.csv) contain 16, 12 and 12 unique core observations.
- [Quantum comparison](optimization_results.csv) uses C_scheduling_rr plus three new observations. [FIFO comparison](belady_results.csv) uses C_paging_fifo plus one new observation. Filter source=supplement to count only the four new observations. Do not add the two shared baselines twice.
- raw/core and raw/supplement hold exact UTF-8 HTTP bodies as ID.request.json and ID.response.json. [run.json](run.json) records status, hashes, time, revision and health. There are 44 request/response pairs. HTTP headers are excluded.
- The [Node script](experiment.mjs) uses built-in modules. Health uses GET /api/health. Simulation uses POST /api/scheduling/run, /api/memory/run and /api/paging/run with application/json. See [API.md](../../../API.md).

## Reproduce

Use Node 24, Git and PowerShell from the repository root. Keep the archive in its current relative position. On a separate checkout of the recorded revision, copy this evidence directory there first if needed. The verifier checks source differences against the baseline. A fresh build, if needed, uses the following configuration. The original collection reused the verified local build.

```powershell
$env:Path = 'C:\msys64\ucrt64\bin;' + $env:Path
cmake -S . -B build/recovery-final -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release
cmake --build build/recovery-final --parallel 4
```

For offline checking, run the following. No build is required.

```powershell
$d = 'docs/academic/experiments-2026-12-16'
node "$d/experiment.mjs" verify $d
```

The original collection used the following commands. The archived raw folder now exists, so **use a new output path** such as `$out = 'build/7a-reproduction-01'` in place of `$out = $d` for another run. Use the temporary UCRT64 PATH above. The server binds to loopback by default.

```powershell
$d = 'docs/academic/experiments-2026-12-16'
$out = $d
if ([Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains 57348) { throw 'Port occupied' }
$p = Start-Process -FilePath "$pwd/build/recovery-final/osflow_server.exe" -ArgumentList '--port','57348' -WindowStyle Hidden -PassThru
try {
    Start-Sleep -Milliseconds 500
    if ($p.HasExited) { throw 'Server startup failed' }
    node "$d/experiment.mjs" collect $out
    if ($LASTEXITCODE) { throw 'Collection failed' }
} finally {
    if (!$p.HasExited) { $p.Kill() }
}
node "$d/experiment.mjs" verify $out
```

During preparation, `node "$d/experiment.mjs" export $d` regenerated the two derived paging tables after an export omission. Export can replace differing CSV files. Use verify for a read-only review. Compare recorded response hashes rather than run timestamps between runs.

## Column dictionary

CSV files use UTF-8, a header row and commas. Parse quoted JSON cells with a CSV reader followed by JSON parsing. The raw responses retain the original number tokens. CSV numbers use round-trip decimal representation. The summary document rounds only for display.

### Shared

- id is the unique case key and raw file stem. scenario is A Low, B Moderate, C High or D Mixed. algorithm is the API policy identifier. source distinguishes reused core rows from new supplement rows.
- *_delta is the signed difference in the measurement's original units, alternative minus baseline. *_change_pct is 100 × delta / baseline. For a zero baseline, relative change is undefined and left blank or represented by JSON null. CPU utilization deltas are percentage points. Interval deltas are counts.
- Averages use the arithmetic mean. All resource measurements are simulated. A fraction of 0.75 is displayed as 75%. CPU utilization already uses a 0–100 scale.

### CPU and quantum tables

- quantum is the RR slice limit in time units, blank for other algorithms. interval_count counts all recorded timeline entries, including idle entries. High has no idle intervals.
- processes contains pid, arrival, burst, priority, completion_time, turnaround_time, waiting_time and response_time. Priority is a unitless rank. Other numeric job fields are time units. Completion is the final end time, turnaround = completion − arrival, waiting = turnaround − burst, response = first start − arrival.
- average_waiting_time, average_turnaround_time and average_response_time average the named job values over every job.
- timeline contains pid, start_time, end_time and idle. Intervals include the start and exclude the end. A null pid indicates idle time.
- cpu_busy_time and cpu_idle_time sum those interval durations. total_elapsed_time is their sum from time zero. cpu_utilization = 100 × busy / elapsed. throughput = completed jobs / elapsed in jobs per time unit.
- process_changes in the optimization table pairs each pid with signed and relative changes for completion, turnaround, waiting and response, matched by ID to q=2.

### Memory table

- successful_request_count and failed_request_count count placed and rejected requests. allocated_block_count and free_block_count count occupied and unused partitions.
- total_memory_capacity sums all block sizes. total_allocated_capacity sums occupied capacities. total_free_capacity is the difference. total_placed_memory sums successful request sizes.
- total_internal_fragmentation = allocated capacity − placed memory. average_internal_fragmentation divides this by successful request count, or returns 0 with no successes. Sizes and waste use memory units.
- user_data_utilization and reserved_partition_utilization are fractions of total capacity with placed memory and allocated capacity as the respective numerators.
- final_blocks records id, size and occupant pid (null if free). trace lists step_number, pid, requested_size, success, assigned_block, failure_reason, internal_fragmentation and blocks after that decision. Failure reasons distinguish exhausted partitions from insufficient available block size.

### Paging and FIFO tables

- frame_count is the slot count. references is the complete ordered page ID list. total_references counts accesses. total_hits counts resident accesses and total_faults counts misses. hit_ratio and fault_ratio divide those counts by total_references and are fractions.
- final_frames lists page IDs by zero-based slot, null if empty. trace lists step_number (one-based), requested_page, hit, evicted_page, affected_frame, frames, cumulative_hits and cumulative_faults. A null victim means no eviction. A null affected_frame denotes a hit. total_faults_delta and total_faults_change_pct compare against three frames.
