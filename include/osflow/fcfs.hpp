#pragma once

#include "osflow/scheduling.hpp"

#include <vector>

namespace osflow {

struct FcfsResult {
    std::vector<ExecutionInterval> timeline;
    std::vector<ProcessMetrics> process_metrics;
    double average_waiting_time = 0.0;
    double average_turnaround_time = 0.0;
    double throughput = 0.0;
    double cpu_utilization = 0.0;
};

// Returns process metrics in execution order, breaking arrival ties by input order.
// Throughput and utilization (percent) use elapsed time from zero to final completion.
// An empty workload returns empty vectors and zero aggregate metrics.
// Throws std::invalid_argument for invalid processes and std::overflow_error if a
// completion time exceeds the range of Time.
FcfsResult simulate_fcfs(const std::vector<Process>& processes);

} // namespace osflow
