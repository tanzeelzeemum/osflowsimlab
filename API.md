# OSFlow SimLab HTTP API v1.0

The server uses `127.0.0.1:8080` by default. Set a different port with `--port <1-65535>` or the `PORT` environment variable. The command-line value takes precedence. Set `OSFLOW_HOST=0.0.0.0` explicitly to listen on all IPv4 interfaces. The dashboard uses same-origin relative `/api/...` URLs. [Render deployment guide](docs/deployment/RENDER_DEPLOYMENT.md)

## Build and run on Windows

Open PowerShell at `D:\OS Project`. The first line selects the MinGW-w64 toolchain used by this project. Use the installed equivalent if your toolchain is elsewhere.

```powershell
$env:Path = 'C:\Program Files\CodeBlocks\MinGW\bin;' + $env:Path
cmake -S . -B build/api-release -G Ninja -DCMAKE_CXX_COMPILER=g++ -DCMAKE_BUILD_TYPE=Release
cmake --build build/api-release
ctest --test-dir build/api-release --output-on-failure
.\build\api-release\osflow_server.exe --port 8080
```

Use `-B build/api-debug -DCMAKE_BUILD_TYPE=Debug` for a separate Debug build. The executable is `osflow_server.exe` in the chosen build directory. Press Ctrl+C in its terminal to stop it.

### Dependencies

The build uses pinned single headers and accompanying licenses in `third_party`, so native configuration and builds run offline with the toolchain installed. The server speaks HTTP. On Render, the platform terminates public HTTPS.

- cpp-httplib v0.69.0, header SHA-256 `f2505ecaf6e3148a4dea8be7e4edb5caf47ddfc02cc9edd7c75adca91476d05e`. [Upstream release](https://github.com/yhirose/cpp-httplib/releases/tag/v0.69.0)
- nlohmann/json v3.12.0, header SHA-256 `aaf127c04cb31c406e5b04a63f1ae89369fccde6d8fa7cdda1ed4f32dfc5de63`. [Upstream release](https://github.com/nlohmann/json/releases/tag/v3.12.0)

## Request and response conventions

POST bodies are UTF-8 JSON objects with `Content-Type: application/json`. JSON property names and algorithm IDs are case-sensitive. Integer fields have no fractional part or exponent. Priorities are signed 32-bit integers. Times, memory sizes, and page IDs are signed 64-bit integers with the endpoint-specific ranges below. Counts and indices are nonnegative integers. Ratios are JSON numbers from 0 to 1, and CPU utilization is a percentage from 0 to 100. Clients that need exact integers above `2^53 - 1` should use a lossless JSON reader.

The order of simulation events and block and frame slots is stable. Optional fields are explicitly `null` when absent. The server uses the current C++ results for all algorithm decisions. Summary values absent from the core are derived from returned measurements, and per-request memory snapshots replay the returned assignments.

## GET /api/health

Returns `{"status":"ok","application":"OSFlow","api_version":"1.0"}`.

## POST /api/scheduling/run

The required `algorithm` is `fcfs`, `sjf`, `rr`, or `priority`. Every object in `processes` requires a unique `pid`, `arrival` ≥ 0, `burst` > 0, and a signed integer `priority`. `rr` also requires `quantum` > 0. The limit is 1,000 processes and 50,000 Round Robin execution slices.

The response contains `algorithm`, `timeline`, `processes`, and `summary`.

- Each timeline event contains `pid`, `start_time`, `end_time`, and `idle`. An idle event has `pid: null` and `idle: true`.
- Each process record contains `pid`, `arrival`, `burst`, `priority`, `completion_time`, `turnaround_time`, `waiting_time`, and `response_time`. Records follow the core's output order.
- `summary` contains `average_waiting_time`, `average_turnaround_time`, `average_response_time`, `cpu_utilization`, `throughput`, `cpu_busy_time`, `cpu_idle_time`, and `total_elapsed_time`. Throughput measures processes per unit of elapsed time, including idle time.

## POST /api/memory/run

The required `algorithm` is `first_fit`, `best_fit`, or `worst_fit`. `blocks` requires 1–128 `{ "id": string, "size": integer }` entries. `requests` requires 1–512 `{ "pid": string, "size": integer }` entries. Sizes must be positive. Block IDs and request PIDs are unique within their respective lists.

The response contains `algorithm`, `trace`, `final_blocks`, and `summary`.

- Each trace entry contains 1-based `step_number`, `pid`, `requested_size`, `success`, `assigned_block` (`{id, size}` or `null`), `failure_reason`, `internal_fragmentation`, and `blocks` (the complete state after this request).
- `failure_reason` is `null` on success, `no_free_partitions` when all blocks are occupied, or `insufficient_partition_capacity` when there are free blocks but none fit. Allocation failures are simulation results returned with HTTP 200.
- `blocks` and `final_blocks` contain `{id, size, pid}` in original block order. A free block has `pid: null`.
- `summary` contains `total_memory_capacity`, `allocated_block_count`, `free_block_count`, `total_allocated_capacity`, `total_placed_memory`, `total_internal_fragmentation`, `total_free_capacity`, `successful_request_count`, `failed_request_count`, `average_internal_fragmentation`, `user_data_utilization`, and `reserved_partition_utilization`. The fragmentation average is over successes and is zero if none succeeded. Utilization divides placed memory or reserved capacity by total capacity, respectively.

## POST /api/paging/run

The required `algorithm` is `fifo`, `lru`, or `optimal`. `frame_count` is 1–128. `references` contains 1–5,000 nonnegative integer page IDs. The frame count multiplied by the number of references cannot exceed 250,000.

The response contains `algorithm`, `frame_count`, `references`, `trace`, `summary`, and `final_frames`.

- Each trace entry contains 1-based `step_number`, `requested_page`, `hit`, `frames`, `evicted_page`, `affected_frame`, `cumulative_hits`, and `cumulative_faults`. `affected_frame` is a zero-based slot index or `null` on a hit. Empty frame slots use `null`.
- `summary` contains `total_references`, `total_hits`, `total_faults`, `hit_ratio`, and `fault_ratio`.

## Errors and limits

IDs are nonblank strings of at most 64 UTF-8 bytes. A body can be at most 1 MiB and JSON nesting is limited to 64 levels. Validation errors identify a field path such as `processes[1].burst`.

| HTTP status | Error code | Meaning |
|---|---|---|
| 400 | `INVALID_JSON` | The body has malformed JSON syntax |
| 400 | `INVALID_INPUT` | Invalid field, range, workload size, or HTTP request |
| 404 | `NOT_FOUND` | There is no matching endpoint |
| 405 | `METHOD_NOT_ALLOWED` | The endpoint requires a different method, listed in `Allow` |
| 413 | `PAYLOAD_TOO_LARGE` | The body exceeds 1 MiB |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | The POST requires `application/json` |
| 500 | `INTERNAL_ERROR` | An unexpected server error occurred |

Errors return `application/json` with an `error` object containing `code`, `message`, and `details`. `details` is an array of `{field, message}` entries and may be empty.

## Manual endpoint checks

```powershell
$api = 'http://127.0.0.1:8080/api'
Invoke-RestMethod "$api/health"
Invoke-RestMethod "$api/scheduling/run" -Method Post -ContentType application/json -Body '{"algorithm":"fcfs","processes":[{"pid":"P1","arrival":1,"burst":4,"priority":2},{"pid":"P2","arrival":2,"burst":2,"priority":1}]}'
Invoke-RestMethod "$api/memory/run" -Method Post -ContentType application/json -Body '{"algorithm":"worst_fit","blocks":[{"id":"B1","size":100},{"id":"B2","size":60}],"requests":[{"pid":"P1","size":55},{"pid":"P2","size":90}]}'
Invoke-RestMethod "$api/paging/run" -Method Post -ContentType application/json -Body '{"algorithm":"optimal","frame_count":2,"references":[1,2,1,3,1]}'
```
