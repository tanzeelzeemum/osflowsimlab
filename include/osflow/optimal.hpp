#pragma once

#include "osflow/page_replacement.hpp"

namespace osflow {

// Simulates offline Optimal page replacement. A full-frame fault evicts the
// page whose next use is farthest away, treating no future use as farthest.
// When next uses tie, the lowest frame index wins. Core input validation and
// trace and ratio conventions match FIFO and LRU.
PageReplacementResult simulate_optimal(const std::vector<PageId>& references,
                                       std::int64_t frame_count);

} // namespace osflow
