#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <vector>

namespace osflow {

using PageId = std::int64_t;
// A missing value represents an empty frame. Page IDs may be zero or negative.
using PageFrames = std::vector<std::optional<PageId>>;

struct PageReplacementStep {
    std::size_t step_number = 0;
    PageId requested_page = 0;
    bool hit = false;
    PageFrames frames;
    std::optional<PageId> evicted_page;
    // Zero-based position of the frame written by this step. Hits leave it empty.
    std::optional<std::size_t> affected_frame;
    std::size_t cumulative_hits = 0;
    std::size_t cumulative_faults = 0;
};

struct PageReplacementResult {
    std::vector<PageReplacementStep> trace;
    std::size_t total_references = 0;
    std::size_t total_hits = 0;
    std::size_t total_faults = 0;
    double hit_ratio = 0.0;
    double fault_ratio = 0.0;
    PageFrames final_frames;
};

} // namespace osflow
