#pragma once

#include "osflow/page_replacement.hpp"

namespace osflow {

// Processes references in input order. Each access updates recency. On a fault,
// LRU fills the first empty slot or evicts the page with the oldest access.
// The trace, ratio conventions, and frame-count validation match FIFO.
PageReplacementResult simulate_lru(const std::vector<PageId>& references,
                                   std::int64_t frame_count);

} // namespace osflow
