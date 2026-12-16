# Independent archive verification

- Archive: experiments-2026-12-16.zip
- Archive SHA-256: 7caaa0a7ee725ad96b749ca85cb3b2b9dcf50f0a45d9de04fa7a65de9f00ea1b
- Recorded baseline: 7688112e4a3b2fd0e47d52b3a896c51f8103a2e9
- Recorded collection completion: 2026-12-16T16:48:17.812Z
- Archive inventory: 100 files (12 metadata/derived/script files and 88 raw JSON files).
- Raw request/response SHA-256: 88/88 matched run.json.
- Recorded HTTP statuses: 44/44 are 200; no network requests made by this review.
- Unique IDs: 44 (40 core and 4 supplemental).
- Submitted input: 44/44 matched workload definitions after applying algorithm-specific quantum/frame differences.
- Independent reference implementation: 44/44 full response structures matched. CPU process records were compared by PID rather than list order. Timeline, memory snapshots, page trace, summaries, final frames and failure reasons matched; numeric tolerance 1e-12 absolute/relative.
- CSV verification: 46 rows across five tables (two reused baseline rows), 734 top-level cells matched expected raw-response/derived/metadata values; JSON cells were compared recursively, including per-process optimization deltas. This cell-count convention differs from Codex's 540 response-field count.
- No data or original archive modified.
- Not independently verified: actual Windows binary, fresh build, Git source revision or recorded HTTP execution. Hashes establish archive internal consistency, not independent authentication of origin. The bundled Node script was inspected but not executed.
- Numerical discrepancies: none found. No rerun recommended unless a source-provenance discrepancy emerges.
