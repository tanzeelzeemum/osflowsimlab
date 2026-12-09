#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <string>
#include <vector>

namespace osflow {

using MemorySize = std::int64_t;

struct MemoryBlock {
    std::string id;
    MemorySize capacity = 0;
};

struct MemoryRequest {
    std::string process_id;
    MemorySize requested_size = 0;
};

struct AllocationStep {
    MemoryRequest request;
    std::optional<MemoryBlock> assigned_block;
    MemorySize internal_fragmentation = 0;

    bool succeeded() const noexcept { return assigned_block.has_value(); }
};

struct MemoryBlockState {
    MemoryBlock block;
    std::optional<std::string> process_id;
};

struct FirstFitResult {
    std::vector<AllocationStep> trace;
    std::vector<MemoryBlockState> final_blocks;
    MemorySize total_memory_capacity = 0;
    std::size_t allocated_block_count = 0;
    std::size_t free_block_count = 0;
    MemorySize total_allocated_capacity = 0;
    MemorySize total_placed_memory = 0;
    MemorySize total_internal_fragmentation = 0;
    MemorySize total_free_capacity = 0;
    std::size_t successful_request_count = 0;
    std::size_t failed_request_count = 0;
};

// Starts with all blocks free. Each successful request reserves the first fitting
// free block in full. Failed requests leave the block state unchanged.
// The trace and final block state follow the original request and block orders.
// Throws std::invalid_argument for blank or duplicate IDs within either list or
// non-positive sizes, or std::overflow_error if total capacity exceeds MemorySize.
FirstFitResult simulate_first_fit(const std::vector<MemoryBlock>& blocks,
                                  const std::vector<MemoryRequest>& requests);

} // namespace osflow
