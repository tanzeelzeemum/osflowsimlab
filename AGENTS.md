# AGENTS.md

## 1. Project identity

Project name: OSFlow SimLab

Full description: Interactive Operating Systems Simulation Laboratory

Academic working title from the original course plan: OSFlow: An Interactive CPU Scheduling, Memory Allocation, and Page Replacement Simulator with Workload-Based Performance Analysis. Course: CSE-3631 Operating Systems Lab. Preserve the existing application name; confirm the final cover title/course code with the owner before submission.

Repository:
https://github.com/tanzeelzeemum/osflowsimlab.git

OSFlow SimLab is an educational operating systems simulator
that provides interactive algorithm execution, visualization,
workload experimentation and performance comparison.

The application consists of a native C++ simulation backend
and a browser-based frontend served by the same HTTP server.

Preserve this architecture throughout development unless the
project owner explicitly approves an architectural change.

This repository is an existing implementation with completed
features. Treat it as an established project. The 2026-12-16 Codex inspection reports all ten algorithms and the dashboard present; post-recovery runtime verification is pending. Do not treat the older Task 08 checkpoint as current. The repository is portable: never recreate D:\OS Project or nest another project root. PROJECT_PLAN.md preserves approved scope and acceptance requirements; PROGRESS.md records evidence, and actual source/tests establish implementation. Investigate conflicts rather than silently changing requirements.

## 2. Mandatory session startup procedure

Before beginning substantive development:

1. Read AGENTS.md completely.
2. Read PROJECT_PLAN.md.
3. Read PROGRESS.md, starting with the latest checkpoint.
4. Inspect the current Git branch and working tree.
5. Inspect the latest relevant commits.
6. Read the source files affected by the requested task.
7. Consult API.md, DASHBOARD.md and deployment documentation
   when relevant.
8. Compare documentation with the current implementation.
9. Identify existing functionality before proposing changes.
10. Preserve unrelated and uncommitted user work.

Useful read-only Git commands:

```powershell
git status --short --branch
git log -5 --oneline
git diff
git diff --cached
```

Do not depend on previous chat conversations for project state.

If documentation conflicts with the implementation, investigate
the discrepancy and report it. Use current source code, verified
test results and Git history as evidence.

Never claim that a feature is working solely because an older
document describes it.

## 3. Technology stack

### Backend

- C++17
- CMake 3.16 or compatible newer version
- Ninja for the documented Windows build workflow
- MinGW-w64 GCC for the documented Windows compiler workflow
- cpp-httplib
- nlohmann/json
- CTest

The HTTP and JSON dependencies are vendored in third_party/.

Preserve their accompanying license files.

### Frontend

- HTML
- CSS
- Vanilla JavaScript
- JavaScript ES modules
- Browser Fetch API
- Browser DOM APIs

The frontend uses same-origin HTTP requests to the backend.

No frontend framework or npm-based application build pipeline
is required by the current implementation.

### Testing

- Native C++ test executables
- CTest
- PowerShell integration tests
- Node.js test scripts
- Microsoft Edge browser smoke tests

### Deployment

- Docker
- Render Web Service configuration
- GitHub source repository

### Architectural restrictions

- Do not introduce Qt.
- Do not replace the browser dashboard with a desktop GUI.
- Do not migrate the project to another programming language.
- Do not replace the C++ simulation engine with JavaScript.
- Do not introduce a frontend framework or package management
  system without explicit approval.
- Do not introduce a database or external service without
  an approved requirement.

## 4. Repository structure

```text
.
├── AGENTS.md
├── PROJECT_PLAN.md
├── PROGRESS.md
├── API.md
├── DASHBOARD.md
├── CMakeLists.txt
├── Dockerfile
├── render.yaml
├── .gitignore
├── .dockerignore
├── frontend/
│   ├── index.html
│   └── assets/
│       ├── api.js
│       ├── app.js
│       ├── views.js
│       ├── playback.js
│       ├── presets.js
│       ├── comparison.js
│       ├── style.css
│       ├── visualizations.css
│       └── comparison.css
├── include/
│   └── osflow/
├── src/
├── tests/
├── third_party/
└── docs/
    └── deployment/
```

### Directory responsibilities

- include/osflow/ contains public C++ interfaces and data models.
- src/ contains simulation algorithms, validation, HTTP routes
  and server implementation.
- frontend/ contains the browser application.
- tests/ contains automated tests and integration checks.
- third_party/ contains vendored dependencies and licenses.
- docs/deployment/ contains publication and deployment guidance.
- build/ is used for generated local build output.

Keep generated build output separate from application source.

## 5. Backend architecture

The backend has three primary responsibilities.

### Simulation engine

The C++ algorithm implementations calculate simulation results.

CPU scheduling:

- FCFS
- Non-preemptive SJF
- Round Robin
- Non-preemptive Priority

Memory allocation:

- First Fit
- Best Fit
- Worst Fit

Page replacement:

- FIFO
- LRU
- Optimal

Preserve each algorithm's existing ordering, tie-breaking,
validation and result semantics.

### API layer

Primary implementation files:

- include/osflow/api.hpp
- src/api_routes.cpp
- src/api_simulations.cpp
- src/api_validation.hpp

The API validates requests, invokes the simulation engine and
serializes results into JSON.

Existing endpoints:

- GET /api/health
- POST /api/scheduling/run
- POST /api/memory/run
- POST /api/paging/run

API.md is the detailed API contract.

### Server layer

Primary implementation file:

- src/server_main.cpp

The server provides the API and static dashboard assets.

The default local address is 127.0.0.1:8080.

Preserve configurable port handling and explicit host selection.

## 6. Frontend architecture

Maintain the current separation of responsibilities.

- index.html defines the dashboard structure.
- app.js coordinates application state, forms and interactions.
- api.js handles communication with the backend.
- views.js renders simulation results and visualizations.
- playback.js manages simulation playback.
- presets.js defines deterministic example workloads.
- comparison.js manages algorithm comparison presentation.
- style.css defines core dashboard styling.
- visualizations.css defines simulation visualization styling.
- comparison.css defines comparison styling.

Keep simulation decisions in the C++ backend.

The frontend may format values, manage interaction state,
derive presentation information and render returned results.

Avoid duplicating algorithm implementations in JavaScript.

When adding frontend assets, review the asset-copy configuration
in CMakeLists.txt and the server's static-file handling.

## 7. Coding and development rules

### General rules

- Make focused changes appropriate to the requested task.
- Inspect existing implementation before editing.
- Reuse existing functions, models and utilities where practical.
- Follow surrounding code conventions.
- Use descriptive names.
- Preserve existing public behavior unless a change is requested.
- Avoid unnecessary abstraction.
- Avoid unrelated formatting changes.
- Keep changes reviewable.
- Use repository-relative paths whenever possible.

### C++ rules

- Maintain C++17 compatibility.
- Follow existing header and implementation separation.
- Preserve deterministic algorithm behavior.
- Validate external input.
- Handle integer overflow safely.
- Preserve documented algorithm tie-breaking rules.
- Keep algorithm logic independent of HTTP presentation concerns.
- Update associated tests when behavior changes.

### JavaScript rules

- Preserve the existing ES module architecture.
- Use safe DOM construction for user-controlled content.
- Preserve keyboard accessibility and visible focus behavior.
- Keep validation messages understandable and actionable.
- Preserve responsive layouts.
- Handle failed and outdated asynchronous requests safely.
- Avoid misleading rounding of simulation results.

### CSS and interface rules

- Preserve the established visual design unless redesign
  is explicitly requested.
- Reuse existing styles and responsive conventions.
- Verify desktop and narrow-screen behavior.
- Preserve accessible labels and navigation.
- Avoid layout changes unrelated to the current task.

## 8. Protection of completed work

Before implementing any feature, determine whether the feature
already exists.

Do not:

- Rewrite working algorithms unnecessarily.
- Rebuild the dashboard from scratch.
- Reimplement existing presets.
- Recreate existing comparison functionality.
- Remove working playback controls.
- Replace existing API contracts without approval.
- Delete existing tests to obtain passing results.
- Remove deployment configuration without authorization.
- Treat an outdated plan as an instruction to repeat completed work.

When an existing feature contains a defect, isolate the cause
and make the smallest maintainable correction.

Preserve completed functionality during recovery and maintenance.

## 9. Build instructions

Run commands from the repository root.

The following Windows workflow assumes that CMake, Ninja and
a compatible MinGW-w64 compiler are already available on PATH.

Check the environment before building:

```powershell
cmake --version
ninja --version
g++ --version
node --version
```

Do not automatically install missing tools.

### Release configuration

```powershell
cmake -S . -B build/dashboard -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release
cmake --build build/dashboard --parallel 4
```

### Debug configuration

```powershell
cmake -S . -B build/dashboard-debug -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Debug
cmake --build build/dashboard-debug --parallel 4
```

### Start the local server

```powershell
.\build\dashboard\osflow_server.exe --port 8080
```

Open the dashboard at:

http://127.0.0.1:8080/

Health endpoint:

http://127.0.0.1:8080/api/health

Keep the generated frontend directory beside the server
executable.

Rebuild the server target after frontend asset changes so
CMake refreshes the copied frontend files.

Consult API.md and DASHBOARD.md for additional instructions.

## 10. Testing requirements

Select tests appropriate to the files and behavior changed.

Run the full regression suite before declaring a major
development milestone complete when the environment permits.

### Native tests

```powershell
ctest --test-dir build/dashboard --output-on-failure
```

For the Debug build:

```powershell
ctest --test-dir build/dashboard-debug --output-on-failure
```

### Workload preset tests

```powershell
node tests/presets_tests.cjs
```

### Server startup tests

```powershell
node tests/server_startup.cjs .\build\dashboard\osflow_server.exe
```

### Static frontend hosting tests

```powershell
& .\tests\frontend_http.ps1 -ServerPath .\build\dashboard\osflow_server.exe
```

### Dashboard browser smoke tests

Start the dashboard server before running these checks.

```powershell
node tests/dashboard_smoke.cjs http://127.0.0.1:8080
node tests/comparison_smoke.cjs http://127.0.0.1:8080
```

The existing browser test workflow documents Node.js 24
and Microsoft Edge.

### Test reporting

Always distinguish between:

- Passed
- Failed
- Not run
- Blocked by environment

Report actual commands and observed results.

Never report a passing test that was not executed successfully.

A test file's existence does not establish a passing result.

If a test cannot run, record the specific blocker and continue
with other relevant checks where possible.

## 11. Security requirements

- Never commit passwords, API keys, access tokens or credentials.
- Never place sensitive values in documentation or test reports.
- Do not expose local environment secrets in command output.
- Preserve server-side input validation.
- Preserve request body, nesting and workload limits.
- Preserve overflow checks and safe error handling.
- Keep browser API requests same-origin.
- Avoid inserting untrusted input through unsafe HTML operations.
- Preserve the loopback default for local development.
- Use public network binding only in an intended deployment
  or explicitly authorized test environment.
- Do not expose arbitrary local files through the HTTP server.
- Do not change vendored dependencies without reviewing their
  source, version, compatibility and licenses.
- Do not install dependencies or execute unfamiliar downloaded
  binaries without appropriate authorization.

Keep deployment-specific values outside application source
whenever practical.

Post-malware recovery: the owner reports a full Windows refresh due to malware. Do not restore old executables, credentials, caches, scripts, or build directories from untrusted backups; do not disable Defender or security controls, add broad exclusions, or bypass execution policy to make tests pass. Inspect tool provenance and install only from trusted official sources with explicit approval. A PATH lookup failure is not proof that a tool is uninstalled. Diagnose Node.js 0xC0000005 using a minimal independent command and a trusted standalone installation if approved; do not modify application code on this evidence alone. Do not copy auth.json, .codex session data, tokens or private logs into Git. Existing deployment configuration is to be preserved, not automatically published.

## 12. Git workflow

Before editing, inspect the current branch and working tree.

Preserve unrelated work and existing user changes.

For future development branches, use the codex/ prefix unless
the project owner specifies another convention.

Do not automatically:

- Commit changes.
- Push changes.
- Merge branches.
- Force-push.
- Rewrite Git history.
- Reset the working tree.
- Delete branches.
- Remove untracked user files.
- Deploy the application.

Perform these actions only when authorized.

Before completing a development task, review:

```powershell
git status --short --branch
git diff --stat
git diff --check
```

When the owner requests a commit, keep it focused on the
approved task and its relevant documentation and tests.

## 13. Mandatory progress documentation

After every authorized development task, update PROGRESS.md
as part of the task.

This includes:

- New feature implementation.
- Bug fixes.
- Refactoring.
- Testing and verification milestones.
- Build configuration changes.
- Deployment configuration changes.
- Documentation changes.
- Recovery work.

Each entry must include:

1. Date.
2. Task description.
3. Implementation status.
4. Files changed.
5. Verification commands and actual results.
6. Remaining issues or limitations.
7. Recommended next task.
8. Relevant Git checkpoint when available.

Use YYYY-MM-DD dates.

Use Asia/Dhaka as the project reporting timezone unless
the project owner specifies a different convention.

Preserve useful historical entries.

Do not invent commit hashes for uncommitted changes.

Update PROJECT_PLAN.md when verified requirements,
architecture, scope or roadmap status changes.

Update API.md and DASHBOARD.md when their documented
behavior changes.

If the owner explicitly requests a read-only review or
prohibits documentation edits, respect that instruction
and provide a proposed progress entry in the response.

## 14. Recovery procedure

After a new clone, Windows reinstall or loss of chat history:

1. Read the three permanent project context files.
2. Verify the repository identity.
3. Inspect the current Git checkpoint.
4. Review any uncommitted changes.
5. Confirm the available development tools.
6. Check the vendored dependencies.
7. Configure a fresh build directory when authorized.
8. Build and execute native tests.
9. Verify server startup and health.
10. Verify static frontend hosting.
11. Execute the frontend tests.
12. Record the results in PROGRESS.md.
13. Resume development from the latest verified checkpoint.

Do not assume that a missing local build directory means
application functionality is missing.

Do not recreate completed features during environment recovery.

## 15. Approved scope and academic integrity

- Exactly ten core algorithms (4 CPU, 3 fixed-partition memory, 3 paging); no Qt, MLFQ, SRTF, Banker’s, deadlock detection, machine learning, real hardware monitoring, dynamic partitions or CSV export in the current core scope. Preserve existing Docker/Render configuration; live deployment is separate and needs authorization. Do not present the old local-only plan as a reason to delete recovered deployment assets.
- C++ is authoritative for algorithm decisions, traces and metrics; JS only renders/plays back returned results and handles presentation. No fabricated simulated or physical PC data.
- Follow the original acceptance cases and exact model assumptions recorded in PROJECT_PLAN.md. Preserve tested core behavior for empty paging input/negative page IDs where applicable; validate user-facing nonempty, nonnegative references at API/UI boundaries. Verify any discrepancies explicitly.
- The academic report must follow the teacher's 15 required sections, front matter and references in PROJECT_PLAN.md. The teacher's adaptive multi-user system is an illustrative example, not OSFlow scope. Do not invent test results, performance data or screenshots.
- Do not claim a successful release, test or feature completion without executed evidence. Capture exact commands, actual outputs, environment and commit. A documentation-only update must not be described as runtime verification.

## 16. Completion criteria

A development task is complete when:

- The requested behavior has been implemented.
- Existing relevant behavior has been preserved.
- Relevant tests have been executed where possible.
- Verification limitations have been disclosed.
- Documentation reflects the resulting project state.
- PROGRESS.md has been updated when authorized.
- No unrelated changes have been introduced.

The final response should summarize the changes, verification
results, remaining issues and recommended next action.
