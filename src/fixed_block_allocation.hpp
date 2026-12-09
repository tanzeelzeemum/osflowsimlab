#pragma once

#include "osflow/first_fit.hpp"

#include <limits>
#include <stdexcept>
#include <string_view>
#include <unordered_set>

namespace osflow::detail {

inline void validate_id(const std::string& id, std::unordered_set<std::string_view>& ids,
                        std::string_view kind)
{
    if (id.find_first_not_of(" \t\n\r\f\v") == std::string::npos) {
        throw std::invalid_argument("Blank " + std::string(kind) + " ID");
    }
    if (!ids.insert(id).second) {
        throw std::invalid_argument("Duplicate " + std::string(kind) + " ID: " + id);
    }
}

inline MemorySize checked_total_capacity(const std::vector<MemoryBlock>& blocks)
{
    std::unordered_set<std::string_view> block_ids;
    block_ids.reserve(blocks.size());

    MemorySize total_capacity = 0;
    for (const auto& block : blocks) {
        validate_id(block.id, block_ids, "block");
        if (block.capacity <= 0) {
            throw std::invalid_argument("Memory block capacity must be positive for block " + block.id);
        }
        if (block.capacity > std::numeric_limits<MemorySize>::max() - total_capacity) {
            throw std::overflow_error("Total memory capacity is out of range");
        }
        total_capacity += block.capacity;
    }
    return total_capacity;
}

inline void validate_requests(const std::vector<MemoryRequest>& requests)
{
    std::unordered_set<std::string_view> process_ids;
    process_ids.reserve(requests.size());

    for (const auto& request : requests) {
        validate_id(request.process_id, process_ids, "process");
        if (request.requested_size <= 0) {
            throw std::invalid_argument("The requested memory must be positive for process " +
                                        request.process_id);
        }
    }
}

inline bool can_allocate(const MemoryBlockState& state, MemorySize requested_size)
{
    return !state.process_id && state.block.capacity >= requested_size;
}

template <typename SelectBlock>
FirstFitResult simulate_fixed_blocks(const std::vector<MemoryBlock>& blocks,
                                     const std::vector<MemoryRequest>& requests,
                                     SelectBlock select_block)
{
    FirstFitResult result;
    result.total_memory_capacity = checked_total_capacity(blocks);
    validate_requests(requests);

    result.final_blocks.reserve(blocks.size());
    for (const auto& block : blocks) {
        result.final_blocks.push_back({block, std::nullopt});
    }

    result.trace.reserve(requests.size());
    for (const auto& request : requests) {
        const auto selected = select_block(result.final_blocks.begin(), result.final_blocks.end(),
                                           request.requested_size);
        if (selected == result.final_blocks.end()) {
            result.trace.push_back({request, std::nullopt, 0});
            continue;
        }

        selected->process_id = request.process_id;
        const auto& block = selected->block;
        result.trace.push_back({request, block, block.capacity - request.requested_size});
        ++result.allocated_block_count;
        result.total_allocated_capacity += block.capacity;
        result.total_placed_memory += request.requested_size;
    }

    result.free_block_count = blocks.size() - result.allocated_block_count;
    result.total_internal_fragmentation = result.total_allocated_capacity - result.total_placed_memory;
    result.total_free_capacity = result.total_memory_capacity - result.total_allocated_capacity;
    result.successful_request_count = result.allocated_block_count;
    result.failed_request_count = requests.size() - result.successful_request_count;
    return result;
}

} // namespace osflow::detail
