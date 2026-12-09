#include "osflow/lru.hpp"

#include "page_replacement_internal.hpp"

#include <algorithm>

namespace osflow {

PageReplacementResult simulate_lru(const std::vector<PageId>& references,
                                   std::int64_t frame_count)
{
    auto result = detail::prepare_page_replacement(references.size(), frame_count, "LRU");
    auto& frames = result.final_frames;
    // Slots fill in order. The vector stores the last access of each occupied slot.
    std::vector<std::size_t> last_used;
    last_used.reserve(std::min(frames.size(), references.size()));

    for (const PageId page : references) {
        const auto access_time = result.trace.size();
        const auto resident = std::find(frames.cbegin(), frames.cend(), page);
        if (resident != frames.cend()) {
            const auto slot = static_cast<std::size_t>(resident - frames.cbegin());
            last_used[slot] = access_time;
            detail::record_page_reference(result, page, std::nullopt, std::nullopt);
            continue;
        }

        // The first untracked slot is empty. Once full, choose the oldest access.
        std::size_t slot = last_used.size();
        if (slot < frames.size()) {
            last_used.push_back(access_time);
        } else {
            const auto oldest = std::min_element(last_used.begin(), last_used.end());
            slot = static_cast<std::size_t>(oldest - last_used.begin());
            *oldest = access_time;
        }

        const auto evicted_page = frames[slot];
        frames[slot] = page;
        detail::record_page_reference(result, page, evicted_page, slot);
    }

    detail::calculate_page_ratios(result);
    return result;
}

} // namespace osflow
