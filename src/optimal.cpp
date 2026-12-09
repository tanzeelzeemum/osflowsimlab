#include "osflow/optimal.hpp"

#include "page_replacement_internal.hpp"

#include <algorithm>
#include <unordered_map>

namespace osflow {
namespace {

std::vector<std::size_t> find_next_references(const std::vector<PageId>& references)
{
    // references.size() is beyond every real index and represents no future use.
    std::vector<std::size_t> next_reference(references.size(), references.size());
    std::unordered_map<PageId, std::size_t> nearest;
    for (std::size_t remaining = references.size(); remaining > 0; --remaining) {
        const auto index = remaining - 1;
        const auto [entry, inserted] = nearest.try_emplace(references[index], index);
        if (!inserted) {
            next_reference[index] = entry->second;
            entry->second = index;
        }
    }
    return next_reference;
}

} // namespace

PageReplacementResult simulate_optimal(const std::vector<PageId>& references,
                                       std::int64_t frame_count)
{
    auto result = detail::prepare_page_replacement(references.size(), frame_count, "Optimal");
    auto& frames = result.final_frames;
    const auto next_reference = find_next_references(references);
    std::vector<std::size_t> next_use;
    next_use.reserve(std::min(frames.size(), references.size()));

    for (std::size_t index = 0; index < references.size(); ++index) {
        const PageId page = references[index];
        const auto resident = std::find(frames.cbegin(), frames.cend(), page);
        if (resident != frames.cend()) {
            const auto slot = static_cast<std::size_t>(resident - frames.cbegin());
            next_use[slot] = next_reference[index];
            detail::record_page_reference(result, page, std::nullopt, std::nullopt);
            continue;
        }

        // Slots fill in order. When full, max_element keeps the first slot on ties.
        std::size_t slot = next_use.size();
        if (slot < frames.size()) {
            next_use.push_back(next_reference[index]);
        } else {
            const auto farthest = std::max_element(next_use.begin(), next_use.end());
            slot = static_cast<std::size_t>(farthest - next_use.begin());
            *farthest = next_reference[index];
        }

        const auto evicted_page = frames[slot];
        frames[slot] = page;
        detail::record_page_reference(result, page, evicted_page, slot);
    }

    detail::calculate_page_ratios(result);
    return result;
}

} // namespace osflow
