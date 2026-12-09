#pragma once

#include "osflow/scheduling.hpp"

#include <vector>

namespace osflow {

struct SjfResult {
    std::vector<ExecutionInterval> timeline;
    std::vector<ProcessMetrics> process_metrics;
    double average_waiting_time = 0.0;
    double average_turnaround_time = 0.0;
    double throughput = 0.0;
    double cpu_utilization = 0.0;
};

// Runs each selected process to completion and returns its metrics in execution order.
// Selects by shortest burst among ready processes, then arrival time, then input order.
// Throughput and utilization (percent) use elapsed time from zero to final completion.
// An empty workload returns empty vectors and zero aggregate metrics.
// Throws std::invalid_argument for invalid processes and std::overflow_error if a
// completion time exceeds the range of Time.
SjfResult simulate_sjf(const std::vector<Process>& processes);

} // namespace osflow
