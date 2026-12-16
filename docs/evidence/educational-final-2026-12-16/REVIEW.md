# OSFlow educational review · 2026-12-16

Local working tree based on 12951d626ee9d6e69089a577e15301aea0909d17.
The owner’s approved visual direction remains in use. The nine focused PNGs
in review-for-chatgpt/ show the real local dashboard. See preview.png for
a contact sheet. The final phone example uses a 390 px viewport.

## Beginner walkthrough

This is an expert inspection of available guidance and behavior. No student
participants or learning scores were involved.

| Learning objective | Evidence and assessment |
|---|---|
| Identify the modules | The three cards introduce CPU time, fixed blocks and page slots. Low is the suggested entry point. |
| Understand ten rules | All ten selections showed distinct guides with a rule, trade-off and exercise. |
| Prepare valid inputs | Input help covers field meanings, ranges and examples. Negative page validation still works. |
| Run and replay | Run, Play, Pause, Step and Reset remain available. Stepping and resetting updated the decision text. |
| Distinguish final and current | Final cards remain populated at zero. The note and no-decision message explain why. |
| Recalculate results | The fixed FCFS, Worst Fit and Optimal examples supply the arithmetic. These examples do not track edits. |
| Explain placement | Worst Fit showed B1, 45 unused and failure of the next request. |
| Explain page events | The first fault uses an empty slot. Step three is a hit. The fourth access distinguishes FIFO from LRU and Optimal. |
| Interpret comparisons | A fair-test prompt complements the existing ranked and tied findings. |
| Recognize limitations | The guides qualify finite scheduling, absent switch costs, whole blocks and future knowledge. |

## Verification record

Run from repository root with the UCRT64 binaries on the process PATH.
The build command was cmake --build build/recovery-final --parallel 4.
Only assets copied. SHA-256 matched all ten source/build pairs.
The preset test (node tests/presets_tests.cjs) passed four presets, exit 0.

Start build/recovery-final/osflow_server.exe --port 57347 on loopback.
Run each browser script with node and argument http://127.0.0.1:57347.

| Script | Evidence | Result |
|---|---|---|
| tests/dashboard_smoke.cjs | dashboard.txt | Functional assertions passed for ten policies, controls, validation and console. Exit 1 during cleanup. |
| tests/comparison_smoke.cjs | comparison.txt | Functional assertions passed for 12 batches, 40 successful responses, ties, stale responses, HTTP 400 and disconnection recovery. Exit 1 during cleanup. |
| build/educational-final-6d/walkthrough.cjs | walkthrough.txt | Final focused assertions passed, including all four §17 checks. Exit 1 during cleanup. |

The first two suites preceded final text and heading spacing adjustments.
The focused harness reuses local dashboard smoke helpers. Its final run
includes the adjusted copy and CSS. An initial keyboard probe lacked Enter
text and another capture lost its browser connection. The final run completed
all assertions before the known EPERM cleanup issue. TEST-001 remains deferred.

Layout rows record width, document overflow, offending sampled elements,
minimum sampled font size and module action count. At 1440, 1024, 768,
390 and 360 px, all 40 closed/expanded page states had zero page overflow
and no flagged help or control widths. Each module retained six actions.
Enter opened the CPU guide, Space closed it and the focused outline was solid.
The guides use 15 px body text. Long open guides add vertical scrolling.
No physical device, screen reader, production or student testing was performed.

Review coverage.csv and technical.md before release. The backup/ directory
mirrors the ten frontend files and two docs. Verify backup-sha256.txt before
restoring any selected path. Preserve later work. This is a local backup.
