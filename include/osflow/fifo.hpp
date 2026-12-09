#pragma once

#include "osflow/page_replacement.hpp"

namespace osflow {

// Processes references in input order with FIFO eviction. Each step is numbered
// starting at 1 and records the frame contents after that reference.
// Ratios are fractions. An empty reference list leaves all frames empty and returns
// zero ratios.
// Throws std::invalid_argument for a non-positive frame count, or std::length_error
// if the frame count or full history exceeds representable storage sizes.
PageReplacementResult simulate_fifo(const std::vector<PageId>& references,
                                    std::int64_t frame_count);

} // namespace osflow
