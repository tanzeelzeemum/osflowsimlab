#include "osflow/first_fit.hpp"

#include <cstddef>
#include <iostream>
#include <limits>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

void expect(bool condition, const std::string& description)
{
    if (!condition) {
        throw std::runtime_error(description);
    }
}

void expect_trace(const std::vector<osflow::AllocationStep>& actual,
                  const std::vector<osflow::AllocationStep>& expected)
{
    expect(actual.size() == expected.size(), "Trace has the wrong number of requests");
    for (std::size_t i = 0; i < expected.size(); ++i) {
        const auto& step = actual[i];
        const auto& expected_step = expected[i];
        const auto& pid = expected_step.request.process_id;
        const bool should_succeed = expected_step.assigned_block.has_value();

        expect(step.request.process_id == pid, pid + ": incorrect process ID or request order");
        expect(step.request.requested_size == expected_step.request.requested_size,
               pid + ": incorrect requested memory");
        expect(step.succeeded() == should_succeed, pid + ": incorrect allocation status");
        expect(step.assigned_block.has_value() == should_succeed, pid + ": incorrect block presence");
        if (should_succeed) {
            expect(step.assigned_block->id == expected_step.assigned_block->id,
                   pid + ": incorrect assigned block ID");
            expect(step.assigned_block->capacity == expected_step.assigned_block->capacity,
                   pid + ": incorrect assigned block capacity");
        }
        expect(step.internal_fragmentation == expected_step.internal_fragmentation,
               pid + ": incorrect internal fragmentation");
    }
}

void expect_blocks(const std::vector<osflow::MemoryBlockState>& actual,
                   const std::vector<osflow::MemoryBlockState>& expected)
{
    expect(actual.size() == expected.size(), "Final state has the wrong number of blocks");
    for (std::size_t i = 0; i < expected.size(); ++i) {
        const auto& id = expected[i].block.id;
        expect(actual[i].block.id == id, id + ": incorrect final block ID or order");
        expect(actual[i].block.capacity == expected[i].block.capacity,
               id + ": incorrect final block capacity");
        expect(actual[i].process_id == expected[i].process_id, id + ": incorrect final occupant");
    }
}

void expect_totals(const osflow::FirstFitResult& result,
                   osflow::MemorySize total_capacity, osflow::MemorySize allocated_capacity,
                   osflow::MemorySize placed, osflow::MemorySize fragmentation,
                   osflow::MemorySize free_capacity, std::size_t allocated_count,
                   std::size_t free_count, std::size_t failed_count)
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
void expect_error(const std::vector<osflow::MemoryBlock>& blocks,
                  const std::vector<osflow::MemoryRequest>& requests, const std::string& message)
{
    try {
        osflow::simulate_first_fit(blocks, requests);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_example()
{
    const auto result = osflow::simulate_first_fit({{"B1", 100}, {"B2", 60}},
                                                  {{"P1", 55}, {"P2", 90}});

    expect_trace(result.trace, {{{"P1", 55}, osflow::MemoryBlock{"B1", 100}, 45},
                                {{"P2", 90}, std::nullopt, 0}});
    expect_blocks(result.final_blocks, {{{"B1", 100}, "P1"}, {{"B2", 60}, std::nullopt}});
    expect_totals(result, 160, 100, 55, 45, 60, 1, 1, 1);
}

void test_block_order_and_exclusive_allocation()
{
    const auto result = osflow::simulate_first_fit(
        {{"Tiny", 12}, {"Z", 70}, {"A", 70}, {"Later", 30}},
        {{"P1", 50}, {"P2", 12}, {"P3", 60}, {"P4", 30}, {"P5", 1}});

    expect_trace(result.trace, {{{"P1", 50}, osflow::MemoryBlock{"Z", 70}, 20},
                                {{"P2", 12}, osflow::MemoryBlock{"Tiny", 12}, 0},
                                {{"P3", 60}, osflow::MemoryBlock{"A", 70}, 10},
                                {{"P4", 30}, osflow::MemoryBlock{"Later", 30}, 0},
                                {{"P5", 1}, std::nullopt, 0}});
    expect_blocks(result.final_blocks, {{{"Tiny", 12}, "P2"}, {{"Z", 70}, "P1"},
                                       {{"A", 70}, "P3"}, {{"Later", 30}, "P4"}});
    expect_totals(result, 182, 182, 152, 30, 0, 4, 0, 1);
}

void test_failed_requests_leave_blocks_available()
{
    const auto result = osflow::simulate_first_fit(
        {{"B1", 5}, {"B2", 10}}, {{"TooLarge", 11}, {"Small", 5},
                                 {"StillTooLarge", 11}, {"Fit", 10}});

    expect_trace(result.trace, {{{"TooLarge", 11}, std::nullopt, 0},
                                {{"Small", 5}, osflow::MemoryBlock{"B1", 5}, 0},
                                {{"StillTooLarge", 11}, std::nullopt, 0},
                                {{"Fit", 10}, osflow::MemoryBlock{"B2", 10}, 0}});
    expect_blocks(result.final_blocks, {{{"B1", 5}, "Small"}, {{"B2", 10}, "Fit"}});
    expect_totals(result, 15, 15, 15, 0, 0, 2, 0, 2);
}

void test_invalid_inputs()
{
    const std::vector<osflow::MemoryBlock> blocks{{"B1", 4}};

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
    const auto no_blocks = osflow::simulate_first_fit({}, {{"P1", 1}, {"P2", 2}});
    expect_trace(no_blocks.trace, {{{"P1", 1}, std::nullopt, 0}, {{"P2", 2}, std::nullopt, 0}});
    expect_blocks(no_blocks.final_blocks, {});
    expect_totals(no_blocks, 0, 0, 0, 0, 0, 0, 0, 2);

    const auto no_requests = osflow::simulate_first_fit({{"B1", 7}, {"B2", 8}}, {});
    expect_trace(no_requests.trace, {});
    expect_blocks(no_requests.final_blocks, {{{"B1", 7}, std::nullopt}, {{"B2", 8}, std::nullopt}});
    expect_totals(no_requests, 15, 0, 0, 0, 15, 0, 2, 0);

    const auto empty = osflow::simulate_first_fit({}, {});
    expect_trace(empty.trace, {});
    expect_blocks(empty.final_blocks, {});
    expect_totals(empty, 0, 0, 0, 0, 0, 0, 0, 0);
}

void test_large_values_and_overflow()
{
    constexpr auto max_size = std::numeric_limits<osflow::MemorySize>::max();
    const auto max_capacity = osflow::simulate_first_fit(
        {{"Large", max_size - 10}, {"Small", 10}}, {{"P1", max_size - 11}, {"P2", 9}});

    expect_trace(max_capacity.trace,
                 {{{"P1", max_size - 11}, osflow::MemoryBlock{"Large", max_size - 10}, 1},
                  {{"P2", 9}, osflow::MemoryBlock{"Small", 10}, 1}});
    expect_totals(max_capacity, max_size, max_size, max_size - 2, 2, 0, 2, 0, 0);

    const auto oversized_demand = osflow::simulate_first_fit(
        {{"B1", max_size}}, {{"P1", max_size}, {"P2", max_size}});
    expect_trace(oversized_demand.trace,
                 {{{"P1", max_size}, osflow::MemoryBlock{"B1", max_size}, 0},
                  {{"P2", max_size}, std::nullopt, 0}});
    expect_totals(oversized_demand, max_size, max_size, max_size, 0, 0, 1, 0, 1);

    expect_error<std::overflow_error>({{"B1", max_size}, {"B2", 1}}, {}, "Total memory capacity");
}

} // namespace

int main()
{
    try {
        test_acceptance_example();
        test_block_order_and_exclusive_allocation();
        test_failed_requests_leave_blocks_available();
        test_invalid_inputs();
        test_empty_inputs();
        test_large_values_and_overflow();
    } catch (const std::exception& error) {
        std::cerr << "First Fit test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
