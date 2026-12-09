#pragma once

#include "osflow/first_fit.hpp"

namespace osflow {

using BestFitResult = FirstFitResult;

// Reserves the smallest free block that can satisfy each request, preferring
// the earlier block in the input when capacities tie. Each assignment reserves
// the whole block. The trace, final block order, and validation follow First Fit.
BestFitResult simulate_best_fit(const std::vector<MemoryBlock>& blocks,
                                const std::vector<MemoryRequest>& requests);

} // namespace osflow
