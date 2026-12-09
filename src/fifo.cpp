#include "osflow/fifo.hpp"

#include "page_replacement_internal.hpp"

#include <algorithm>

namespace osflow {

PageReplacementResult simulate_fifo(const std::vector<PageId>& references,
                                    std::int64_t frame_count)
{
    auto result = detail::prepare_page_replacement(references.size(), frame_count, "FIFO");

    // Insertion walks the frame slots in a ring. Once full, the next slot always
    // contains the oldest page because only insertions advance the cursor.
    std::size_t next_frame = 0;
    auto& frames = result.final_frames;
    for (const PageId page : references) {
        const bool hit = std::find(frames.cbegin(), frames.cend(), page) != frames.cend();
        std::optional<PageId> evicted_page;
        std::optional<std::size_t> affected_frame;
        if (!hit) {
            affected_frame = next_frame;
            evicted_page = frames[next_frame];
            frames[next_frame] = page;
            if (++next_frame == frames.size()) {
                next_frame = 0;
            }
        }

        detail::record_page_reference(result, page, evicted_page, affected_frame);
    }

    detail::calculate_page_ratios(result);
    return result;
}

} // namespace osflow
