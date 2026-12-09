#pragma once

#include "osflow/scheduling.hpp"

#include <vector>

namespace osflow {

struct RoundRobinResult {
    std::vector<ExecutionInterval> timeline;
    std::vector<ProcessMetrics> process_metrics;
    double average_waiting_time = 0.0;
    double average_turnaround_time = 0.0;
    double throughput = 0.0;
    double cpu_utilization = 0.0;
};

// Preserves each execution slice and reports process metrics in completion order.
// Enqueues arrivals in arrival and input order before requeuing the current process.
// Throughput and utilization (percent) use elapsed time from zero to final completion.
// An empty workload with a positive quantum returns empty vectors and zero metrics.
// Throws std::invalid_argument for invalid processes or a non-positive quantum,
// std::overflow_error if completion exceeds Time, or std::length_error if the trace
// has more intervals than the timeline can represent.
RoundRobinResult simulate_round_robin(const std::vector<Process>& processes, Time quantum);

} // namespace osflow
