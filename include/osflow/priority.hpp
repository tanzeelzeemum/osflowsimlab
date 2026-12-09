#pragma once

#include "osflow/scheduling.hpp"

#include <vector>

namespace osflow {

struct PriorityResult {
    std::vector<ExecutionInterval> timeline;
    std::vector<ProcessMetrics> process_metrics;
    double average_waiting_time = 0.0;
    double average_turnaround_time = 0.0;
    double throughput = 0.0;
    double cpu_utilization = 0.0;
};

// Dispatches the lowest numerical priority among ready processes, breaking ties
// by arrival time and then input order. Each selected process runs to completion.
// The timeline includes idle intervals, and metrics are returned in execution order.
// Throughput and utilization (percent) use elapsed time from zero to final completion.
// An empty workload returns empty vectors and zero aggregate metrics.
// Throws std::invalid_argument for invalid processes and std::overflow_error if a
// completion time exceeds the range of Time.
PriorityResult simulate_priority(const std::vector<Process>& processes);

} // namespace osflow
