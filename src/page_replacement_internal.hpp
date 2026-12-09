#pragma once

#include "osflow/page_replacement.hpp"

#include <limits>
#include <stdexcept>
#include <string>

namespace osflow::detail {

inline PageReplacementResult prepare_page_replacement(std::size_t reference_count,
                                                       std::int64_t frame_count,
                                                       const char* algorithm_name)
{
    if (frame_count <= 0) {
        throw std::invalid_argument("Frame count must be positive");
    }

    PageReplacementResult result;
    if (static_cast<std::uintmax_t>(frame_count) > result.final_frames.max_size()) {
        throw std::length_error("Frame count exceeds the maximum supported size");
    }

    const auto frame_size = static_cast<std::size_t>(frame_count);
    const auto max_frame_slots = std::numeric_limits<std::size_t>::max() /
                                 sizeof(PageFrames::value_type);
    // The history keeps a full snapshot per reference and one final frame vector.
    if (reference_count > result.trace.max_size() ||
        reference_count >= max_frame_slots / frame_size) {
        throw std::length_error(std::string(algorithm_name) +
                                " frame history exceeds the maximum supported size");
    }

    result.total_references = reference_count;
    result.final_frames.resize(frame_size);
    result.trace.reserve(reference_count);
    return result;
}

inline void record_page_reference(PageReplacementResult& result, PageId page,
                                  std::optional<PageId> evicted_page,
                                  std::optional<std::size_t> affected_frame)
{
    const bool hit = !affected_frame.has_value();
    if (hit) {
        ++result.total_hits;
    } else {
        ++result.total_faults;
    }

    result.trace.push_back({result.trace.size() + 1, page, hit, result.final_frames,
                            evicted_page, affected_frame, result.total_hits,
                            result.total_faults});
}

inline void calculate_page_ratios(PageReplacementResult& result)
{
    if (result.total_references > 0) {
        const auto reference_count = static_cast<double>(result.total_references);
        result.hit_ratio = static_cast<double>(result.total_hits) / reference_count;
        result.fault_ratio = static_cast<double>(result.total_faults) / reference_count;
    }
}

} // namespace osflow::detail
