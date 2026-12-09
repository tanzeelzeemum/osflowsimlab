#include "osflow/best_fit.hpp"

#include "fixed_block_allocation.hpp"

namespace osflow {

BestFitResult simulate_best_fit(const std::vector<MemoryBlock>& blocks,
                                const std::vector<MemoryRequest>& requests)
{
    return detail::simulate_fixed_blocks(blocks, requests,
        [](auto first, auto last, MemorySize requested_size) {
            auto best = last;
            for (auto candidate = first; candidate != last; ++candidate) {
                if (detail::can_allocate(*candidate, requested_size) &&
                    (best == last || candidate->block.capacity < best->block.capacity)) {
                    best = candidate;
                }
            }
            return best;
        });
}

} // namespace osflow
