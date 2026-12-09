#pragma once

#include "osflow/first_fit.hpp"

namespace osflow {

enum class AllocationFailureReason {
    no_free_partitions,
    insufficient_partition_capacity
};

struct WorstFitResult : FirstFitResult {
    // One entry per trace step. A successful placement has no failure reason.
    std::vector<std::optional<AllocationFailureReason>> failure_reasons;
    // Mean over successful allocations, or zero when none succeeded.
    double average_internal_fragmentation = 0.0;
    // Fractions of total capacity. Both are zero when there are no partitions.
    double user_data_utilization = 0.0;
    double reserved_partition_utilization = 0.0;
};

// Reserves the largest free partition that can fit each request. Ties use
// original block order. Trace, final block states, and validation follow First Fit.
WorstFitResult simulate_worst_fit(const std::vector<MemoryBlock>& blocks,
                                  const std::vector<MemoryRequest>& requests);

} // namespace osflow
