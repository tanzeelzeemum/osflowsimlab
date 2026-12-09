#include "osflow/first_fit.hpp"

#include "fixed_block_allocation.hpp"

#include <algorithm>

namespace osflow {

FirstFitResult simulate_first_fit(const std::vector<MemoryBlock>& blocks,
                                  const std::vector<MemoryRequest>& requests)
{
    return detail::simulate_fixed_blocks(blocks, requests,
        [](auto first, auto last, MemorySize requested_size) {
            return std::find_if(first, last, [requested_size](const MemoryBlockState& state) {
                return detail::can_allocate(state, requested_size);
            });
        });
}

} // namespace osflow
