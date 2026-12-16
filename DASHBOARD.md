# OSFlow SimLab dashboard

**Interactive Operating Systems Simulation Laboratory**

## Learning with OSFlow (Steps 6D.1–6D.3)

Start with **Low** for a short trace. For the FCFS worked example, keep the
original example arrivals 1 and 2 instead. Low uses 0 and 1. The overview
includes a glossary. Open **Which workload should I choose?** before
replacing custom data. The preset applies to all three modules.

- Choose a policy and open **About this algorithm**. The rule, trade-offs
  and exercise follow the selection. **Input help** lists field meanings,
  ranges and examples. CPU comparisons include Round Robin and need a quantum.
- **Understanding these metrics** explains the formulas, trace columns and a
  fixed worked example. The example stays fixed when you change the inputs.
- Summary cards describe the entire run, even at Step 0. Open **Why this
  decision?** and use **Step** to read the explanation at your own pace.
  **Reset** rewinds this trace. Editing the run removes its decision text.
  **Playback help** describes all playback controls.
- Compare the same inputs and choose a metric before interpreting a ranking.
  For memory, consider both successful placements and internal fragmentation.
  For paging, a fault only evicts a page if the frames were already full.

Use Tab to focus a disclosure and Enter or Space to toggle it. Long guides
expand in place. All time and memory measurements are simulated.

The guides live in `frontend/index.html` (overview, presets and comparison),
`frontend/assets/app.js` (module setup) and `frontend/assets/views.js`
(guides and trace explanations). The explanation uses the submitted input
and C++ result. It does not expose a full ready queue or hidden engine state.
Local review artifacts are under `build/educational-final-6d/`.

The C++ server serves both the dashboard and its API. The browser uses same-origin requests on local HTTP and on Render HTTPS. [API contract](API.md) · [Render deployment guide](docs/deployment/RENDER_DEPLOYMENT.md)

## Build and open on Windows

```powershell
Set-Location 'D:\OS Project'
$env:Path = 'C:\Program Files\CodeBlocks\MinGW\bin;' + $env:Path
cmake -S . -B build/dashboard -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release
cmake --build build/dashboard --parallel 4
ctest --test-dir build/dashboard --output-on-failure
.\build\dashboard\osflow_server.exe --port 8080
```

In another PowerShell window, run `Start-Process 'http://127.0.0.1:8080/'`. Press Ctrl+C in the server terminal to stop it. For Debug, use `build/dashboard-debug` and `-DCMAKE_BUILD_TYPE=Debug`. Keep the generated `frontend` folder beside `osflow_server.exe` if you move the built server.

## Demonstrate the simulator

Select a module card on the overview or focus it with Tab and press Enter.
Before the first run, the results panel describes what the selected module
will show. **Compare all** also works without a prior simulation. If a
row is invalid, focus moves to the field and the message below the table
identifies the row to correct.

- Open **CPU Scheduling**, keep FCFS and the two example processes, and select **Run simulation**. The timeline shows idle 0–1, P1 1–5, and P2 5–7. The average waiting time is 1.5.
- Open **Memory Allocation**, keep Worst Fit and its examples, and run the simulation. Step through the two requests. P1 holds B1, P2 fails, B2 stays free, and internal fragmentation is 45.
- Open **Page Replacement**, keep Optimal, two frames, and `1, 2, 1, 3, 1`. Run the simulation and step through the trace. There are two hits, three faults, and final frames `[1, 3]`.
- Use **Run simulation** to generate results. In the results panel, **Play** starts or resumes playback, **Pause** stops it temporarily and **Step** advances one interval, allocation or page reference. Reset returns to the start of the loaded trace. Edits invalidate that trace. Navigation preserves each module's current inputs and pauses playback when leaving its page.

The status below the input controls shows **Ready to play**, **Playing**,
**Paused**, **Playback complete** or **Playback reset**, along with the
number of CPU intervals, allocation decisions or page references. After
the last step, use **Reset** and then **Play** to replay the same results.
CPU throughput shows the number separately from its unit, **Processes / time unit**.

On tablets, the module links appear above the workspace. When a table or
timeline is wider than its panel, focus the scrollable region and use the
arrow keys, or swipe horizontally on a touch screen.

The dashboard accepts safe whole-number inputs for browser entry. The API continues to define backend validation and supported integer ranges. Browsers that support the JSON reviver's source context preserve larger integer results from the backend exactly.

## Load and edit workloads

Use **Workload presets** on any page to load **Low**, **Moderate**, **High**, or **Mixed** into all three simulator forms. Each preset supplies the ordered inputs and a Round Robin quantum. The algorithm selections stay in place. The dashboard starts with the original editable examples labeled **Custom workload**.

Edit any field or add or remove rows after loading a preset. The workload label changes to **Custom** and identifies its source preset. Navigation keeps your edits. **Restore preset** reloads the selected preset into all three modules. Selecting or restoring a preset clears results across the dashboard. Editing an input clears results for its module. Playback **Reset** rewinds the current trace and leaves the inputs in place.

These workloads are deterministic educational samples. Their sizes and timing use simulation units and represent no measurements of your computer. Scheduling models a single CPU with no context-switch overhead. Memory allocation uses fixed partitions and keeps allocations for the duration of a run. Paging uses a fixed frame count and the reference sequence you provide.

## Compare algorithms

In a module, select **Compare all**. Every algorithm in the module receives one snapshot of the ordered inputs. The CPU form always shows the Round Robin quantum so it can be configured for comparisons while any single algorithm is selected. Comparison tables and bars use the returned C++ summary fields. Select **Compare all** again to restart a comparison. A failed request is listed by algorithm, and partial results include only the measurements that arrived successfully.

### CPU scheduling

- Average waiting time measures time spent ready but off the CPU. Average turnaround measures time from arrival to completion. Average response measures the time from arrival until the first execution. The three charts use simulation time units, with lower values indicating shorter delays.
- Busy time is time the CPU spent executing, idle time is time without a ready process, and elapsed time runs from zero to the final completion. Utilization is the busy percentage of elapsed time. Throughput is completed processes per unit of elapsed time. These policies are work-conserving, so without context-switch overhead CPU utilization and throughput can tie while the delay metrics differ.

### Fixed-partition memory allocation

- Successful and failed allocation counts show how many requests fit and how many could not be placed. Remaining free blocks counts partitions that were never reserved. Per-request details identify each assigned block or failure.
- Total internal fragmentation is unused capacity inside the reserved partitions. Its average is over successful requests. User-data utilization measures the fraction of total capacity occupied by request data. Reserved-partition utilization measures the fraction of total capacity reserved in whole blocks. More successful allocations and less unused reserved space are separate objectives.

### Page replacement

- A hit means the requested page was resident. A fault means it had to be loaded. Hit and fault ratios divide those counts by the number of references and display them as percentages. The final frame state lists slots in frame order.
- FIFO replaces the oldest resident page and LRU replaces the least recently used page. Optimal uses the known future reference sequence as an offline benchmark. The comparison states which policies had the fewest faults on your sequence and identifies ties.

## Focused integration checks

With MinGW on `PATH`, run the static-hosting smoke test. It starts and stops its own local server.

```powershell
& .\tests\frontend_http.ps1 -ServerPath .\build\dashboard\osflow_server.exe
```

With the dashboard server running, Node 24 and a local installation of Microsoft Edge can run the browser smoke test. The optional third argument is a screenshot output directory.

```powershell
node .\tests\dashboard_smoke.cjs http://127.0.0.1:8080
```

The preset test checks all four definitions. The comparison smoke test reads the real requests and responses in Edge and checks the tables, charts, and interaction state on desktop and at 390 px. It accepts an optional screenshot output directory after the URL.

```powershell
node .\tests\presets_tests.cjs
node .\tests\comparison_smoke.cjs http://127.0.0.1:8080
```
