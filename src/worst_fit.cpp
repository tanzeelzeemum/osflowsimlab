#include "osflow/worst_fit.hpp"

#include "fixed_block_allocation.hpp"

#include <utility>

namespace osflow {

WorstFitResult simulate_worst_fit(const std::vector<MemoryBlock>& blocks,
                                  const std::vector<MemoryRequest>& requests)
{
    auto allocation = detail::simulate_fixed_blocks(blocks, requests,
        [](auto first, auto last, MemorySize requested_size) {
            auto largest = last;
            for (auto candidate = first; candidate != last; ++candidate) {
                if (detail::can_allocate(*candidate, requested_size) &&
                    (largest == last || candidate->block.capacity > largest->block.capacity)) {
                    largest = candidate;
                }
            }
            return largest;
        });
    WorstFitResult result{std::move(allocation), {}};

    // A success consumes one partition. A failure with free partitions means
    // that each of those partitions was too small at that point in the trace.
    std::size_t remaining_free = blocks.size();
    result.failure_reasons.reserve(result.trace.size());
    for (const auto& step : result.trace) {
        if (step.succeeded()) {
            --remaining_free;
            result.failure_reasons.push_back(std::nullopt);
        } else {
            result.failure_reasons.push_back(remaining_free == 0
                ? AllocationFailureReason::no_free_partitions
                : AllocationFailureReason::insufficient_partition_capacity);
        }
    }

    if (result.successful_request_count > 0) {
        result.average_internal_fragmentation =
            static_cast<double>(result.total_internal_fragmentation) /
            static_cast<double>(result.successful_request_count);
    }
    if (result.total_memory_capacity > 0) {
        const auto total_capacity = static_cast<double>(result.total_memory_capacity);
        result.user_data_utilization = static_cast<double>(result.total_placed_memory) / total_capacity;
        result.reserved_partition_utilization =
            static_cast<double>(result.total_allocated_capacity) / total_capacity;
    }
    return result;
}

} // namespace osflow
