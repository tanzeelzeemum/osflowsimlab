# PROJECT_PLAN.md

# OSFlow SimLab

Interactive Operating Systems Simulation Laboratory

Repository:
https://github.com/tanzeelzeemum/osflowsimlab.git

Baseline review date: 2026-12-16

Baseline commit: 27c5fbf

Academic course: CSE-3631 Operating Systems Lab.

Original academic working title: OSFlow: An Interactive CPU Scheduling, Memory Allocation, and Page Replacement Simulator with Workload-Based Performance Analysis. OSFlow SimLab remains the recovered application name. Confirm the final cover details with the owner.

Evidence basis: Codex read-only recovery proposal dated 2026-12-16, the original OSFlow plan dated 2026-12-03, and the teacher’s report structure. This document records source-level findings reported by Codex, not an independent build or remote check. The former Task 08 checkpoint and D:\OS Project location are historical only; the current repository root is the working directory. Preserve existing deployment files while retaining the originally approved core simulator scope.

Document purpose:

Maintain the permanent project scope, implementation inventory,
architecture, development roadmap and acceptance requirements.

Use PROGRESS.md for chronological development records and
actual verification results.

## 1. Project overview

OSFlow SimLab is an interactive educational application for
exploring fundamental operating systems algorithms.

The application allows users to configure workloads, execute
algorithms, inspect simulation steps and compare measurable
results through a browser dashboard.

The simulation engine is implemented in C++17.

The frontend communicates with the engine through a JSON
HTTP API served by the same application.

## 2. Project objectives

- Demonstrate operating systems algorithms interactively.
- Make algorithm decisions understandable through visual traces.
- Allow editable and repeatable workload experimentation.
- Support consistent algorithm comparisons.
- Present performance metrics with clear units and definitions.
- Preserve deterministic simulation behavior.
- Maintain a portable build and deployment workflow.
- Support browser-based access without a desktop GUI dependency.
- Maintain automated regression testing.
- Preserve development knowledge independently of chat history.

## 3. Requirement status definitions

Implemented:
Source code for the feature exists in the repository.

Verified:
The feature has been tested successfully under a recorded
environment and checkpoint.

Partially complete:
Some required work or verification remains.

Pending:
The task has not been completed.

Proposed:
An optional future improvement awaiting owner approval.

Blocked:
A specific dependency or environment issue prevents completion.

Implementation status and runtime verification status must
be tracked separately.

## 4. Current architecture

```text
Browser dashboard
        |
        | Same-origin HTTP and JSON
        v
C++ HTTP server
        |
        v
API routing and validation
        |
        v
C++ simulation algorithms
        |
        v
Simulation results and summaries
        |
        v
Browser visualization and comparison
```

### Technology inventory

| Component | Technology |
|---|---|
| Simulation engine | C++17 |
| Build system | CMake |
| Documented Windows generator | Ninja |
| Documented Windows compiler | MinGW-w64 GCC |
| HTTP server library | cpp-httplib |
| JSON library | nlohmann/json |
| Frontend | HTML, CSS, Vanilla JavaScript |
| Native testing | CTest |
| Frontend testing | Node.js, PowerShell, Microsoft Edge |
| Containerization | Docker |
| Deployment configuration | Render |
| Version control | Git and GitHub |

The application does not require Qt.

## 5. Implemented operating systems algorithms

The repository contains ten simulation algorithms across
three modules.

### 5.1 CPU scheduling

| Algorithm | API identifier | Status |
|---|---|---|
| First Come First Served | fcfs | Implemented |
| Shortest Job First | sjf | Implemented |
| Round Robin | rr | Implemented |
| Priority Scheduling | priority | Implemented |

#### First Come First Served

Processes execute according to arrival and existing
deterministic ordering rules.

#### Shortest Job First

Non-preemptive scheduling.

Selects the shortest available burst among ready processes.

Ties follow arrival time and original input order.

#### Round Robin

Preemptive time-quantum scheduling.

The user supplies a positive quantum.

The simulation records execution slices and process metrics.

#### Priority Scheduling

Non-preemptive priority scheduling.

Lower numerical priority values take precedence.

Ties follow arrival time and original input order.

#### Scheduling input

- Process identifier
- Arrival time
- Burst time
- Priority
- Round Robin quantum when applicable

#### Scheduling results

- Execution timeline
- Idle intervals
- Completion time
- Turnaround time
- Waiting time
- Response time
- Average waiting time
- Average turnaround time
- Average response time
- CPU utilization
- Throughput
- CPU busy time
- CPU idle time
- Total elapsed time

#### Scheduling model

- Single CPU.
- Simulation time units.
- No context-switch overhead.
- Existing deterministic tie-breaking rules.

### 5.2 Memory allocation

| Algorithm | API identifier | Status |
|---|---|---|
| First Fit | first_fit | Implemented |
| Best Fit | best_fit | Implemented |
| Worst Fit | worst_fit | Implemented |

#### First Fit

Selects the first available partition with enough capacity.

#### Best Fit

Selects the smallest available partition capable of satisfying
the request.

#### Worst Fit

Selects the largest available partition capable of satisfying
the request.

#### Memory input

- Ordered memory block identifiers and sizes
- Ordered process identifiers and requested sizes

#### Memory results

- Allocation trace
- Assigned blocks
- Failed allocation requests
- Allocation failure reasons
- Block state after each request
- Final block state
- Total memory capacity
- Allocated and free block counts
- Allocated capacity
- Placed data size
- Internal fragmentation
- Average internal fragmentation
- Successful and failed request counts
- User-data utilization
- Reserved-partition utilization

#### Memory model

- Fixed-size partitions.
- A successful request reserves an entire partition.
- Allocations remain reserved throughout a simulation.
- Failed allocations are valid simulation outcomes.

### 5.3 Page replacement

| Algorithm | API identifier | Status |
|---|---|---|
| First In First Out | fifo | Implemented |
| Least Recently Used | lru | Implemented |
| Optimal Page Replacement | optimal | Implemented |

#### FIFO

Replaces the oldest resident page when replacement is needed.

#### LRU

Replaces the least recently used resident page.

#### Optimal

Uses the known future reference sequence to select a page
for replacement.

Provides an offline benchmark for comparison.

#### Paging input

- Frame count
- Ordered page reference sequence

#### Paging results

- Reference-by-reference trace
- Frame contents
- Page hits
- Page faults
- Replacement information
- Hit ratio
- Fault ratio
- Final frame state

## 6. Backend requirements

### 6.1 Simulation engine

Status: Implemented

The engine provides separate C++ simulation algorithms with
public interfaces under include/osflow/.

Preserve:

- Deterministic results.
- Stable event ordering.
- Algorithm-specific behavior.
- Input validation.
- Overflow safeguards.
- Separation from dashboard rendering.

### 6.2 HTTP API

Status: Implemented

API version: 1.0

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /api/health | Service health |
| POST | /api/scheduling/run | CPU simulation |
| POST | /api/memory/run | Memory simulation |
| POST | /api/paging/run | Paging simulation |

The backend receives JSON requests and returns structured
simulation results.

Consult API.md for exact request and response schemas.

### 6.3 Validation and workload limits

Status: Implemented

Current limits identified in backend source:

| Resource | Limit |
|---|---:|
| HTTP request body | 1 MiB |
| JSON nesting | 64 |
| Scheduling processes | 1,000 |
| Round Robin execution slices | 50,000 |
| Memory blocks | 128 |
| Memory requests | 512 |
| Paging frames | 128 |
| Page references | 5,000 |
| Paging trace slots | 250,000 |

Preserve the combined paging trace limit when modifying input
validation or rendering behavior.

The API handles malformed JSON, invalid inputs, unsupported
content types, oversized requests and unexpected errors.

### 6.4 Server and hosting

Status: Implemented

The native server:

- Hosts the dashboard.
- Hosts the simulation API.
- Supports configurable ports.
- Defaults to loopback networking.
- Supports explicit public binding for deployment.
- Exposes a health endpoint.

The default local URL is:

http://127.0.0.1:8080/

## 7. Frontend requirements

### 7.1 Dashboard

Status: Implemented

Existing capabilities include:

- Module navigation.
- Algorithm selection.
- Editable simulation workloads.
- Input validation.
- Simulation execution.
- Result summaries.
- Interactive visualization.
- Playback controls.
- Workload presets.
- Algorithm comparison.
- Responsive presentation.
- Accessible navigation and validation behavior.

### 7.2 Workload input

Status: Implemented

The dashboard supports:

- Editable scheduling processes.
- Editable memory partitions.
- Editable allocation requests.
- Editable frame count.
- Editable page references.
- Round Robin quantum configuration.
- Adding and removing applicable input rows.
- Preserving inputs during module navigation.

Input edits invalidate affected simulation results to prevent
displaying stale results.

### 7.3 Workload presets

Status: Implemented

Preset definitions are maintained in:

frontend/assets/presets.js

| Preset | Status |
|---|---|
| Low | Implemented |
| Moderate | Implemented |
| High | Implemented |
| Mixed | Implemented |

Preset behavior:

- A preset supplies inputs for all three modules.
- Algorithm selections remain in place.
- Preset workloads include a Round Robin quantum.
- Loaded workloads remain editable.
- Edited workloads can be identified as custom workloads.
- Restore reloads the selected preset.
- Loading or restoring a preset clears affected results.

The initial editable examples are identified as a custom
workload.

Preset data is deterministic and educational.

The workloads do not represent measurements of the user's
physical computer.

See tests/presets_tests.cjs for expected preset definitions.

## 8. Visualization requirements

### 8.1 CPU visualization

Status: Implemented

- Execution timeline.
- Process execution intervals.
- Idle intervals.
- Active playback position.
- Process performance metrics.
- Summary performance indicators.
- Horizontal timeline navigation for extended workloads.

### 8.2 Memory visualization

Status: Implemented

- Ordered partition visualization.
- Allocation state.
- Per-request state changes.
- Successful and failed allocations.
- Internal fragmentation information.
- Allocation summary metrics.

### 8.3 Paging visualization

Status: Implemented

- Page reference sequence.
- Frame slot visualization.
- Step-by-step frame changes.
- Hit and fault information.
- Final frame contents.
- Paging performance metrics.

### 8.4 Playback controls

Status: Implemented

Existing controls include:

- Run
- Pause
- Step
- Reset

Playback operates on returned simulation traces.

Reset is reported to rewind the current trace while retaining the workload. The original acceptance requirement also says to clear stale metrics for the active run on reset; verify actual behavior and intended UX during regression checks. Do not change behavior during documentation-only recovery.

Navigation pauses playback when leaving a module.

## 9. Algorithm comparison requirements

Status: Implemented

Each module supports Compare all.

Comparisons use the same ordered workload snapshot for the
algorithms in that module.

The dashboard makes individual API requests for the relevant
algorithms and presents the returned results.

### CPU comparison

Compare:

- FCFS
- SJF
- Round Robin
- Priority

Metrics include:

- Average waiting time
- Average turnaround time
- Average response time
- CPU utilization
- Throughput
- Busy time
- Idle time
- Elapsed time

### Memory comparison

Compare:

- First Fit
- Best Fit
- Worst Fit

Metrics include:

- Successful allocations
- Failed allocations
- Remaining free blocks
- Internal fragmentation
- Average internal fragmentation
- User-data utilization
- Reserved-partition utilization

### Paging comparison

Compare:

- FIFO
- LRU
- Optimal

Metrics include:

- Page hits
- Page faults
- Hit ratio
- Fault ratio
- Final frame state

The comparison identifies policies with the fewest faults
and accommodates ties.

### Comparison behavior

Preserve:

- Consistent workload snapshots.
- Comparison tables.
- Visual metric bars.
- Clear measurement units.
- Partial results when individual requests fail.
- Identification of failed algorithm requests.
- Comparison restart behavior.

## 10. Existing testing infrastructure

### Native CTest suite

The CMake configuration currently registers eleven tests.

| Test | Purpose |
|---|---|
| fcfs | FCFS simulation |
| sjf | SJF simulation |
| round_robin | Round Robin simulation |
| priority | Priority simulation |
| first_fit | First Fit simulation |
| best_fit | Best Fit simulation |
| worst_fit | Worst Fit simulation |
| fifo | FIFO simulation |
| lru | LRU simulation |
| optimal | Optimal simulation |
| api | API behavior and integration |

### Additional integration tests

| File | Purpose |
|---|---|
| tests/presets_tests.cjs | Preset definitions and immutability |
| tests/server_startup.cjs | Server startup configuration |
| tests/frontend_http.ps1 | Static frontend hosting |
| tests/dashboard_smoke.cjs | Dashboard browser interactions |
| tests/comparison_smoke.cjs | Algorithm comparison interactions |

The presence of these tests is verified.

Passing status must be established through actual execution
and recorded in PROGRESS.md.

## 11. Deployment

### Existing deployment assets

Status: Implemented configuration

- Dockerfile
- .dockerignore
- render.yaml
- docs/deployment/RENDER_DEPLOYMENT.md
- docs/deployment/PUBLICATION_FILES.txt

The Render configuration defines a Docker-based web service
with the API health endpoint.

Automatic deployment is disabled in the recovered render.yaml.

Current live deployment status requires separate verification.

Do not change deployment settings or initiate deployment
without authorization.

## 12. Current requirements inventory

| Requirement | Implementation status |
|---|---|
| C++ simulation engine | Implemented |
| Four CPU scheduling algorithms | Implemented |
| Three memory allocation algorithms | Implemented |
| Three page replacement algorithms | Implemented |
| JSON HTTP API | Implemented |
| Health endpoint | Implemented |
| Browser dashboard | Implemented |
| Editable workloads | Implemented |
| Four workload presets | Implemented |
| CPU visualization | Implemented |
| Memory visualization | Implemented |
| Paging visualization | Implemented |
| Playback controls | Implemented |
| Algorithm comparisons | Implemented |
| Input and workload validation | Implemented |
| Automated native tests | Implemented |
| Frontend integration tests | Implemented |
| Docker configuration | Implemented |
| Render configuration | Implemented |
| Post-recovery build verification | Pending |
| Post-recovery regression verification | Pending |
| Current public deployment verification | Pending |

## 13. Development roadmap

### Phase 1 — Core simulation engine

Status: Implemented in recovered source

- CPU scheduling.
- Fixed-partition memory allocation.
- Page replacement.
- Simulation metrics.
- Native algorithm tests.

### Phase 2 — API and server

Status: Implemented in recovered source

- HTTP server.
- JSON API.
- Input validation.
- Structured responses.
- API tests.
- Static dashboard hosting.

### Phase 3 — Interactive dashboard

Status: Implemented in recovered source

- Browser interface.
- Workload configuration.
- Simulation visualization.
- Interactive playback.
- Responsive layout.

### Phase 4 — Workload presets and comparison

Status: Implemented in recovered source

- Four deterministic presets.
- Editable custom workloads.
- Comparison across all three modules.
- Comparison tables and charts.
- Integration test scripts.

### Phase 5 — Deployment preparation

Status: Configuration implemented

- Docker packaging.
- Render service configuration.
- Deployment instructions.
- Publication file inventory.

Live service availability remains to be confirmed.

### Phase 6 — Recovery and baseline verification

Status: Current recovery priority

- Establish permanent project context documents.
- Verify development tool availability.
- Establish a functional Windows build environment.
- Configure a fresh Release build.
- Execute native tests.
- Verify server startup.
- Verify API health.
- Execute frontend integration tests.
- Verify the latest frontend fixes.
- Record a reproducible development checkpoint.

### Phase 7 — Stabilization

Status: Proposed after baseline verification

- Address confirmed regression failures.
- Add regression coverage for previously fixed issues.
- Review accessibility and responsive behavior.
- Review workload-boundary behavior.
- Correct obsolete environment-specific documentation.
- Consider a root README.md.
- Review deployment consistency.

### Phase 8 — Academic evidence and final report

Status: Pending confirmation; no completed report or measured results established in the recovery audit.

- Record Windows/compiler/tool versions, Release and Debug build/test logs, API results, browser screenshots and actual same-input workload comparisons for all modules.
- Prepare architecture and module flowcharts, acceptance cases, evidence-backed trade-offs and a reproducible demo.
- Write the teacher-required 15-section report with title, abstract, keywords, references and student details. Use actual measured results and verified citations; do not copy the teacher's illustrative adaptive system results.
- Document a genuine measured improvement and CEP attainment evidence. See the academic mapping below.

### Phase 9 — Future enhancements

Status: Awaiting owner-defined requirements

New major algorithms, modules, architectural changes and
additional product features require owner-approved scope.

Do not assume that additional operating systems algorithms
are mandatory project requirements.

## 14. Testing and acceptance requirements

Before declaring a stable recovery baseline:

- Configure successfully from the recovered repository.
- Compile the native server.
- Execute all eleven registered native tests.
- Verify workload preset definitions.
- Verify server startup configuration.
- Verify static frontend hosting.
- Verify the health endpoint.
- Execute dashboard smoke tests.
- Execute comparison smoke tests.
- Check representative desktop and narrow-screen behavior.
- Record the actual results.

For algorithm changes, include relevant normal cases,
boundary cases, invalid inputs and deterministic ordering.

For frontend changes, check interactions, stale result
handling, validation, error states and layout.

For API changes, check existing clients and documented
response compatibility.

Record failures and blockers explicitly.

## 15. Known limitations

### Simulation model limitations

- CPU scheduling models a single processor.
- Context-switch overhead is excluded.
- SJF and Priority scheduling are non-preemptive.
- Memory allocation uses fixed partitions.
- Allocated memory is retained throughout each run.
- Optimal page replacement requires future references.
- Workloads are educational simulations.
- Backend workload limits restrict simulation sizes.

These are existing model boundaries.

### Development and verification limitations

- The refreshed development environment has not completed
  a successful native build during the recovery audit.
- Historical passing test reports were not found in the
  recovered repository.
- Some existing documentation uses machine-specific paths.
- Exact large-integer browser presentation depends on browser
  support for lossless JSON handling.
- Current public deployment availability is unconfirmed.

## 16. Documentation maintenance

Maintain the following division of responsibility:

- AGENTS.md governs development procedures.
- PROJECT_PLAN.md defines scope, architecture and roadmap.
- PROGRESS.md records completed work and verification.
- API.md defines detailed API contracts.
- DASHBOARD.md defines dashboard usage and demonstrations.
- Deployment documentation defines publication procedures.

Update this plan when verified implementation or approved
requirements change.

Preserve historical checkpoints in PROGRESS.md.

## 17. Original acceptance contract — preserve and verify

These are original specification requirements and hand-calculated expectations, not newly executed results. Reconcile with recovered source/tests before modifying anything.

- CPU: FCFS sorts by arrival then input order; SJF selects the shortest ready burst, ties by arrival/input order; Priority selects the smallest numeric priority, ties by arrival/input order; RR queues newly arrived processes at a slice boundary before re-queuing the unfinished current process. Include idle intervals from t=0. TAT=CT−AT; WT=TAT−BT; RT=first start−AT; utilization=busy time/elapsed time ×100%; throughput=completed processes/elapsed time. Single CPU, no switching overhead; equal throughput/utilization on identical workloads may be correct.
- Memory: fixed ordered partitions, one entire block per successful request; no splitting, sharing, deallocation or compaction. First Fit chooses first suitable free partition, Best Fit smallest, Worst Fit largest; ties in original block order. Internal fragmentation is unused space inside occupied partitions, not external fragmentation. Distinguish user-data utilization and reserved-partition utilization.
- Paging: FIFO hits do not change insertion order; LRU hits update recency; OPT evicts farthest future use or never used again, with deterministic stable slot tie-breaking. Report all frame slots, victim, cumulative hits/faults and ratios. API/UI contract: nonempty references, nonnegative page IDs and positive frame count. Preserve tested core support for empty references or negative IDs where present; document boundary differences.
- Validate unique identifiers, appropriate positive sizes/bursts/quantum, nonnegative arrivals, deterministic ties and bounded workload limits. Test invalid JSON, stale async results, idle intervals, failures and navigation/playback.

| Module | Original input | Expected result (hand calculated) |
|---|---|---|
| CPU FCFS | P1 arrival=1 burst=4; P2 arrival=2 burst=2 | Idle[0,1], P1[1,5], P2[5,7]; waits 0 and 3; average 1.5 |
| CPU RR | Same workload; q=2 | Idle[0,1], P1[1,3], P2[3,5], P1[5,7]; waits P1=2, P2=1 |
| Memory | Blocks [100,60]; requests [55,90] | First Fit and Worst Fit: 55→100, 90 fails; Best Fit: 55→60, 90→100 |
| Paging | 2 frames; [1,2,1,3,1] | FIFO 4 faults/1 hit; LRU and OPT 3 faults/2 hits; fourth reference FIFO evicts 1, LRU/OPT evict 2 |

The original four workload definitions below are reference fixtures, not claims about the recovered presets. Check presets.js and its tests for differences, and record them rather than silently replacing working presets.

| Preset | CPU processes `(PID,arrival,burst,priority)` / RR quantum | Fixed memory blocks; requests | Paging frames; reference string |
|---|---|---|---|
| Low | `(P1,0,4,2),(P2,1,2,1)` / q=2 | `[100,60]`; `[55,90]` | 2; `[1,2,1,3,1]` |
| Moderate | `(P1,0,7,2),(P2,2,4,1),(P3,4,1,3)` / q=2 | `[90,50,100,40]`; `[45,70,35,55]` | 3; `[7,0,1,2,0,3,0,4]` |
| High | `(P1,0,7,3),(P2,0,4,1),(P3,0,9,4),(P4,0,5,2),(P5,0,2,1),(P6,0,6,3)` / q=2 | `[120,80,60,150,100]`; `[75,110,55,130,95,70]` | 3; `[1,2,3,4,1,2,5,1,2,3,4,5]` |
| Mixed | `(P1,1,5,3),(P2,2,1,1),(P3,6,7,2),(P4,8,2,1)` / q=3 | `[100,60,200,75,120]`; `[65,50,115,190,70]` | 3; `[1,2,1,3,4,2,5,1,2,3]` |


## 18. Full mapping to teacher's report structure

**Front matter (before section 1):** Project Title, Abstract (actual project and scope; no unsupported results), Keywords, student/group information, and optionally Contents/List of Figures.

| Required report part | OSFlow-specific content and proof to prepare |
|---|---|
| 1. Introduction | Why students need transparent CPU scheduling, fixed-partition allocation and paging visualizations; browser/C++ simulator scope |
| 2. Problem Statement | Hand-calculation difficulty, opaque algorithm differences, fair same-input comparisons, difficulty observing step-by-step decisions; **not** a claim of real university lab resource optimization |
| 3. Complex Engineering Problem Identification | Conflicting metrics (waiting/response/fairness, page faults, internal fragmentation), heterogeneous constraints (CPU jobs, partitions, frames), policy trade-offs, deterministic validation and design judgments; substantiate with experiment outputs |
| 4. Project Objectives | 10 correct algorithms; C++ engine + browser UI; interactive traces; four workloads; comparison, validation, documentation |
| 5. Literature Review | Explain textbook/academic foundations of FCFS/SJF/RR/Priority, First/Best/Worst Fit, FIFO/LRU/Optimal; compare OS simulators; cite verified publications and textbooks in IEEE/ACM style |
| 6. System Requirements | Functional: process/block/page inputs, algorithm execution, playback, validation, comparisons, presets, reports. Non-functional: deterministic correctness, responsiveness, reliability, maintainability, local-only access, bounded inputs |
| 7. System Design | Architecture diagram Browser ↔ HTTP/JSON ↔ C++ engine; module/component diagram; CPU, memory, paging flowcharts; data schemas, UI wireframes; explain trace design |
| 8. Methodology | Requirement analysis → pure C++ algorithms → deterministic tests → API → interface → workload evaluation → corrective improvements |
| 9. Experimental Setup | Actual PC CPU/RAM/OS/compiler, CMake/MinGW versions; Low/Moderate/High/Mixed preset definitions, assumptions, all parameters, repeatability |
| 10. Results and Analysis | **Actual** Gantt/metrics table for 4 schedulers, allocation/fragmentation outcomes for 3 methods, paging fault/hit tables for 3 methods; screenshots; workload comparison graphs; explain ties and trade-offs; no invented results |
| 11. Risk and Security Analysis | Invalid input/malformed JSON, oversized simulation inputs, frontend/backend mismatch, starving long/low-priority jobs (analytical), loss of state, same-origin local server and constrained endpoint scope; mitigation and known limits. Deadlock is **not modeled** |
| 12. Optimization and Improvement | Document a measured before/after improvement (e.g., validation fixes, better display or faster algorithm implementation). Never claim an adaptive scheduler unless implemented |
| 13. CEP Attainment Mapping | Table mapping open-ended choices, conflicting objectives, diverse CPU/memory/paging limits, engineering decisions, deterministic investigation, and visualization/analysis novelty to explicit screens/tests/plots |
| 14. Conclusion | What was actually built, observed algorithm differences, pedagogical value, known shortcomings, supported by verified evidence |
| 15. Future Work | MLFQ/SRTF, Banker's/deadlock detection, adaptive recommendations, CSV export, deallocation and dynamic partitions, real system monitoring if later designed—**not implemented in this version** |
| References | Verified OS textbooks, research papers and official library/tool documentation in IEEE/ACM style; all in-text citations must match the list |

**Report integrity rule:** The teacher's sample describes an *adaptive multi-user resource management system*. OSFlow is an educational, deterministic *simulator*. Keep the sections and engineering evidence, but do not copy claims about dynamic real resource allocation, MLFQ, live monitoring, actual fairness optimization, experimental numbers or successful build unless they are genuinely true of the implemented OSFlow.

## 19. Suggested evidence checklist

- [ ] Build command/toolchain/Windows version recorded
- [ ] All 10 algorithms build and pass tests
- [ ] Validation/error examples recorded
- [ ] All four checks across the three hand-calculated module examples pass (CPU FCFS, CPU Round Robin, memory allocation comparison, and page replacement comparison)
- [ ] Screenshots for Overview, CPU Gantt/metrics, memory allocations, paging frames, comparison graphs, each preset selector
- [ ] Low/Moderate/High/Mixed experimental data and returned numbers saved
- [ ] At least one evidence-backed trade-off discussed per module
- [ ] Architecture diagram + three algorithm/module flowcharts
- [ ] 15 report sections + front matter + references complete
- [ ] Source/report claims independently verified before submission


## 20. Scope boundaries and recovery decisions

The approved core is exactly ten algorithms. MLFQ, SRTF, preemptive Priority, Banker's, deadlock detection, disk scheduling, dynamic memory, CSV export, adaptive/ML scheduling, real hardware monitoring, accounts and databases are future possibilities only. The original plan excluded external deployment from the core; Docker/Render configuration is now reported present in the recovered repository. Preserve it, but do not deploy or claim a live service without separate verification and authorization.

The current priority is documentation and post-recovery environment verification, not reimplementation of Tasks 01–10. The report and deployment must not be marked complete on the basis of this plan.
