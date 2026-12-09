#include "osflow/best_fit.hpp"
#include "osflow/first_fit.hpp"

#include <cstddef>
#include <iostream>
#include <limits>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

using osflow::AllocationStep;
using osflow::FirstFitResult;
using osflow::MemoryBlock;
using osflow::MemoryBlockState;
using osflow::MemoryRequest;
using osflow::MemorySize;

void expect(bool condition, const std::string& description)
{
    if (!condition) {
        throw std::runtime_error(description);
    }
}

void expect_trace(const FirstFitResult& result, const std::vector<AllocationStep>& expected)
{
    expect(result.trace.size() == expected.size(), "Incorrect number of allocation steps");
    for (std::size_t i = 0; i < expected.size(); ++i) {
        const auto& actual = result.trace[i];
        const auto& step = expected[i];
        const auto& pid = step.request.process_id;

        expect(actual.request.process_id == pid, pid + ": incorrect request order or process ID");
        expect(actual.request.requested_size == step.request.requested_size,
               pid + ": incorrect requested memory");
        expect(actual.succeeded() == step.succeeded(), pid + ": incorrect success status");
        expect(actual.assigned_block.has_value() == step.assigned_block.has_value(),
               pid + ": incorrect assigned block presence");
        if (step.assigned_block) {
            expect(actual.assigned_block->id == step.assigned_block->id,
                   pid + ": incorrect assigned block ID");
            expect(actual.assigned_block->capacity == step.assigned_block->capacity,
                   pid + ": incorrect assigned block capacity");
        }
        expect(actual.internal_fragmentation == step.internal_fragmentation,
               pid + ": incorrect internal fragmentation");
    }
}

void expect_blocks(const FirstFitResult& result, const std::vector<MemoryBlockState>& expected)
{
    expect(result.final_blocks.size() == expected.size(), "Incorrect number of final blocks");
    for (std::size_t i = 0; i < expected.size(); ++i) {
        const auto& actual = result.final_blocks[i];
        const auto& state = expected[i];
        const auto& id = state.block.id;

        expect(actual.block.id == id, id + ": incorrect block order or ID");
        expect(actual.block.capacity == state.block.capacity, id + ": incorrect capacity");
        expect(actual.process_id == state.process_id, id + ": incorrect final occupant");
    }
}

void expect_totals(const FirstFitResult& result, MemorySize total_capacity,
                   MemorySize allocated_capacity, MemorySize placed, MemorySize fragmentation,
                   MemorySize free_capacity, std::size_t allocated_count, std::size_t free_count,
                   std::size_t failed_count)
{
    expect(result.total_memory_capacity == total_capacity, "Incorrect total memory capacity");
    expect(result.total_allocated_capacity == allocated_capacity, "Incorrect allocated capacity");
    expect(result.total_placed_memory == placed, "Incorrect successfully placed memory");
    expect(result.total_internal_fragmentation == fragmentation, "Incorrect total fragmentation");
    expect(result.total_free_capacity == free_capacity, "Incorrect free capacity");
    expect(result.allocated_block_count == allocated_count, "Incorrect allocated block count");
    expect(result.free_block_count == free_count, "Incorrect free block count");
    expect(result.successful_request_count == allocated_count, "Incorrect successful request count");
    expect(result.failed_request_count == failed_count, "Incorrect failed request count");
}

template <typename Exception>
void expect_error(const std::vector<MemoryBlock>& blocks,
                  const std::vector<MemoryRequest>& requests, const std::string& message)
{
    try {
        osflow::simulate_best_fit(blocks, requests);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_and_first_fit_comparison()
{
    const std::vector<MemoryBlock> blocks{{"B1", 100}, {"B2", 60}};
    const std::vector<MemoryRequest> requests{{"P1", 55}, {"P2", 90}};
    const auto first = osflow::simulate_first_fit(blocks, requests);
    const auto best = osflow::simulate_best_fit(blocks, requests);

    expect_trace(first, {{{"P1", 55}, MemoryBlock{"B1", 100}, 45},
                         {{"P2", 90}, std::nullopt, 0}});
    expect_blocks(first, {{{"B1", 100}, "P1"}, {{"B2", 60}, std::nullopt}});
    expect_totals(first, 160, 100, 55, 45, 60, 1, 1, 1);

    expect_trace(best, {{{"P1", 55}, MemoryBlock{"B2", 60}, 5},
                        {{"P2", 90}, MemoryBlock{"B1", 100}, 10}});
    expect_blocks(best, {{{"B1", 100}, "P2"}, {{"B2", 60}, "P1"}});
    expect_totals(best, 160, 160, 145, 15, 0, 2, 0, 0);
}

void test_exact_fits_equal_capacities_and_exclusive_blocks()
{
    const auto result = osflow::simulate_best_fit(
        {{"Big", 100}, {"Z", 45}, {"A", 45}, {"Tiny", 20}, {"Mid", 60}},
        {{"P1", 42}, {"P2", 20}, {"P3", 45}, {"P4", 50}, {"P5", 90}, {"P6", 1}});

    expect_trace(result, {{{"P1", 42}, MemoryBlock{"Z", 45}, 3},
                          {{"P2", 20}, MemoryBlock{"Tiny", 20}, 0},
                          {{"P3", 45}, MemoryBlock{"A", 45}, 0},
                          {{"P4", 50}, MemoryBlock{"Mid", 60}, 10},
                          {{"P5", 90}, MemoryBlock{"Big", 100}, 10},
                          {{"P6", 1}, std::nullopt, 0}});
    expect_blocks(result, {{{"Big", 100}, "P5"}, {{"Z", 45}, "P1"}, {{"A", 45}, "P3"},
                           {{"Tiny", 20}, "P2"}, {{"Mid", 60}, "P4"}});
    expect_totals(result, 270, 270, 247, 23, 0, 5, 0, 1);
}

void test_failures_leave_blocks_available_for_later_requests()
{
    const auto result = osflow::simulate_best_fit(
        {{"Large", 10}, {"Small", 6}}, {{"P1", 11}, {"P2", 6}, {"P3", 12}, {"P4", 8}});

    expect_trace(result, {{{"P1", 11}, std::nullopt, 0},
                          {{"P2", 6}, MemoryBlock{"Small", 6}, 0},
                          {{"P3", 12}, std::nullopt, 0},
                          {{"P4", 8}, MemoryBlock{"Large", 10}, 2}});
    expect_blocks(result, {{{"Large", 10}, "P4"}, {{"Small", 6}, "P2"}});
    expect_totals(result, 16, 16, 14, 2, 0, 2, 0, 2);
}

void test_invalid_inputs()
{
    const std::vector<MemoryBlock> blocks{{"B1", 4}};

    expect_error<std::invalid_argument>({{"B1", 0}}, {}, "block capacity");
    expect_error<std::invalid_argument>({{"B1", -1}}, {}, "block capacity");
    expect_error<std::invalid_argument>({{"", 4}}, {}, "Blank block ID");
    expect_error<std::invalid_argument>({{" \t", 4}}, {}, "Blank block ID");
    expect_error<std::invalid_argument>({{"B1", 4}, {"B1", 6}}, {}, "Duplicate block ID");
    expect_error<std::invalid_argument>(blocks, {{"P1", 0}}, "requested memory");
    expect_error<std::invalid_argument>(blocks, {{"P1", -1}}, "requested memory");
    expect_error<std::invalid_argument>(blocks, {{"", 4}}, "Blank process ID");
    expect_error<std::invalid_argument>(blocks, {{" \t", 4}}, "Blank process ID");
    expect_error<std::invalid_argument>(blocks, {{"P1", 4}, {"P1", 5}}, "Duplicate process ID");
}

void test_empty_inputs()
{
    const auto no_blocks = osflow::simulate_best_fit({}, {{"P1", 1}, {"P2", 2}});
    expect_trace(no_blocks, {{{"P1", 1}, std::nullopt, 0}, {{"P2", 2}, std::nullopt, 0}});
    expect_blocks(no_blocks, {});
    expect_totals(no_blocks, 0, 0, 0, 0, 0, 0, 0, 2);

    const auto no_requests = osflow::simulate_best_fit({{"B1", 7}, {"B2", 8}}, {});
    expect_trace(no_requests, {});
    expect_blocks(no_requests, {{{"B1", 7}, std::nullopt}, {{"B2", 8}, std::nullopt}});
    expect_totals(no_requests, 15, 0, 0, 0, 15, 0, 2, 0);

    const auto empty = osflow::simulate_best_fit({}, {});
    expect_trace(empty, {});
    expect_blocks(empty, {});
    expect_totals(empty, 0, 0, 0, 0, 0, 0, 0, 0);
}

void test_large_values_and_overflow()
{
    constexpr auto max_size = std::numeric_limits<MemorySize>::max();
    const auto result = osflow::simulate_best_fit(
        {{"Large", max_size - 4}, {"Small", 4}},
        {{"P1", max_size - 5}, {"P2", 3}, {"P3", max_size}});

    expect_trace(result, {{{"P1", max_size - 5}, MemoryBlock{"Large", max_size - 4}, 1},
                          {{"P2", 3}, MemoryBlock{"Small", 4}, 1},
                          {{"P3", max_size}, std::nullopt, 0}});
    expect_blocks(result, {{{"Large", max_size - 4}, "P1"}, {{"Small", 4}, "P2"}});
    expect_totals(result, max_size, max_size, max_size - 2, 2, 0, 2, 0, 1);

    expect_error<std::overflow_error>({{"B1", max_size}, {"B2", 1}}, {},
                                      "Total memory capacity");
}

} // namespace

int main()
{
    try {
        test_acceptance_and_first_fit_comparison();
        test_exact_fits_equal_capacities_and_exclusive_blocks();
        test_failures_leave_blocks_available_for_later_requests();
        test_invalid_inputs();
        test_empty_inputs();
        test_large_values_and_overflow();
    } catch (const std::exception& error) {
        std::cerr << "Best Fit test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
