#include "osflow/best_fit.hpp"
#include "osflow/first_fit.hpp"
#include "osflow/worst_fit.hpp"

#include <cmath>
#include <cstddef>
#include <iostream>
#include <limits>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

using osflow::AllocationFailureReason;
using osflow::AllocationStep;
using osflow::FirstFitResult;
using osflow::MemoryBlock;
using osflow::MemoryRequest;
using osflow::MemorySize;
using osflow::WorstFitResult;

void expect(bool condition, const std::string& message)
{
    if (!condition) {
        throw std::runtime_error(message);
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
               pid + ": incorrect requested size");
        expect(actual.succeeded() == step.succeeded(), pid + ": incorrect allocation status");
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

void expect_partitions(const FirstFitResult& result, const std::vector<MemoryBlock>& blocks,
                       const std::vector<std::optional<std::string>>& occupants)
{
    expect(result.final_blocks.size() == blocks.size(), "Incorrect number of final partitions");
    expect(blocks.size() == occupants.size(), "Incorrect expected partition count");

    for (std::size_t i = 0; i < blocks.size(); ++i) {
        const auto& actual = result.final_blocks[i];
        const auto& block = blocks[i];

        expect(actual.block.id == block.id, block.id + ": incorrect partition order or ID");
        expect(actual.block.capacity == block.capacity, block.id + ": incorrect capacity");
        expect(actual.process_id == occupants[i], block.id + ": incorrect occupant");
    }
}

void expect_totals(const FirstFitResult& result, MemorySize capacity,
                   MemorySize allocated_capacity, MemorySize placed, MemorySize fragmentation,
                   MemorySize free_capacity, std::size_t allocated_count, std::size_t free_count,
                   std::size_t failed_count)
{
    expect(result.total_memory_capacity == capacity, "Incorrect total memory capacity");
    expect(result.total_allocated_capacity == allocated_capacity, "Incorrect allocated capacity");
    expect(result.total_placed_memory == placed, "Incorrect successfully placed memory");
    expect(result.total_internal_fragmentation == fragmentation, "Incorrect total fragmentation");
    expect(result.total_free_capacity == free_capacity, "Incorrect free capacity");
    expect(result.allocated_block_count == allocated_count, "Incorrect allocated block count");
    expect(result.free_block_count == free_count, "Incorrect free block count");
    expect(result.successful_request_count == allocated_count, "Incorrect successful request count");
    expect(result.failed_request_count == failed_count, "Incorrect failed request count");
}

void expect_worst_fit_metrics(const WorstFitResult& result, double average_fragmentation,
                              double user_utilization, double reserved_utilization)
{
    constexpr double tolerance = 1e-12;
    expect(std::abs(result.average_internal_fragmentation - average_fragmentation) <= tolerance,
           "Incorrect average internal fragmentation");
    expect(std::abs(result.user_data_utilization - user_utilization) <= tolerance,
           "Incorrect user-data utilization");
    expect(std::abs(result.reserved_partition_utilization - reserved_utilization) <= tolerance,
           "Incorrect reserved-partition utilization");
}

template <typename Exception>
void expect_error(const std::vector<MemoryBlock>& blocks,
                  const std::vector<MemoryRequest>& requests, const std::string& message)
{
    try {
        osflow::simulate_worst_fit(blocks, requests);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_and_three_way_comparison()
{
    const std::vector<MemoryBlock> blocks{{"B1", 100}, {"B2", 60}};
    const std::vector<MemoryRequest> requests{{"P1", 55}, {"P2", 90}};
    const auto first = osflow::simulate_first_fit(blocks, requests);
    const auto best = osflow::simulate_best_fit(blocks, requests);
    const auto worst = osflow::simulate_worst_fit(blocks, requests);

    const std::vector<AllocationStep> expected_first_and_worst{
        {{"P1", 55}, MemoryBlock{"B1", 100}, 45},
        {{"P2", 90}, std::nullopt, 0},
    };
    expect_trace(first, expected_first_and_worst);
    expect_partitions(first, blocks, {"P1", std::nullopt});
    expect_totals(first, 160, 100, 55, 45, 60, 1, 1, 1);

    expect_trace(best, {{{"P1", 55}, MemoryBlock{"B2", 60}, 5},
                        {{"P2", 90}, MemoryBlock{"B1", 100}, 10}});
    expect_partitions(best, blocks, {"P2", "P1"});
    expect_totals(best, 160, 160, 145, 15, 0, 2, 0, 0);

    expect_trace(worst, expected_first_and_worst);
    expect_partitions(worst, blocks, {"P1", std::nullopt});
    expect_totals(worst, 160, 100, 55, 45, 60, 1, 1, 1);
    expect_worst_fit_metrics(worst, 45.0, 55.0 / 160.0, 100.0 / 160.0);
    const std::vector<std::optional<AllocationFailureReason>> reasons{
        std::nullopt, AllocationFailureReason::insufficient_partition_capacity};
    expect(worst.failure_reasons == reasons, "Incorrect acceptance failure reasons");
}

void test_ordered_allocations_ties_failures_and_occupancy()
{
    const std::vector<MemoryBlock> blocks{{"Small", 60}, {"Z", 100}, {"A", 100}, {"Exact", 70}};
    const std::vector<MemoryRequest> requests{
        {"P1", 55}, {"P2", 101}, {"P3", 100}, {"P4", 70},
        {"P5", 61}, {"P6", 60}, {"P7", 1},
    };
    const std::vector<AllocationStep> expected_trace{
        {{"P1", 55}, MemoryBlock{"Z", 100}, 45},
        {{"P2", 101}, std::nullopt, 0},
        {{"P3", 100}, MemoryBlock{"A", 100}, 0},
        {{"P4", 70}, MemoryBlock{"Exact", 70}, 0},
        {{"P5", 61}, std::nullopt, 0},
        {{"P6", 60}, MemoryBlock{"Small", 60}, 0},
        {{"P7", 1}, std::nullopt, 0},
    };
    const std::vector<std::optional<AllocationFailureReason>> reasons{
        std::nullopt, AllocationFailureReason::insufficient_partition_capacity,
        std::nullopt, std::nullopt, AllocationFailureReason::insufficient_partition_capacity,
        std::nullopt, AllocationFailureReason::no_free_partitions,
    };
    const std::vector<std::vector<std::optional<std::string>>> occupants_after_request{
        {std::nullopt, "P1", std::nullopt, std::nullopt},
        {std::nullopt, "P1", std::nullopt, std::nullopt},
        {std::nullopt, "P1", "P3", std::nullopt},
        {std::nullopt, "P1", "P3", "P4"},
        {std::nullopt, "P1", "P3", "P4"},
        {"P6", "P1", "P3", "P4"},
        {"P6", "P1", "P3", "P4"},
    };

    const auto result = osflow::simulate_worst_fit(blocks, requests);
    expect_trace(result, expected_trace);
    expect_totals(result, 330, 330, 285, 45, 0, 4, 0, 3);
    expect_worst_fit_metrics(result, 45.0 / 4.0, 285.0 / 330.0, 1.0);
    expect(result.failure_reasons == reasons, "Incorrect ordered failure reasons");

    std::vector<MemoryRequest> prefix;
    for (std::size_t i = 0; i < requests.size(); ++i) {
        prefix.push_back(requests[i]);
        const auto partial = osflow::simulate_worst_fit(blocks, prefix);
        expect_partitions(partial, blocks, occupants_after_request[i]);
        expect(partial.trace.size() == prefix.size(), "Incorrect trace length for request prefix");
        expect(partial.failure_reasons.size() == prefix.size(),
               "Incorrect failure-reason count for request prefix");
        expect(partial.failure_reasons.back() == reasons[i], "Incorrect failure reason at request");
    }
}

void test_invalid_inputs_and_capacity_overflow()
{
    const std::vector<MemoryBlock> blocks{{"B1", 4}};

    expect_error<std::invalid_argument>({{"B1", 0}}, {}, "block capacity");
    expect_error<std::invalid_argument>({{"B1", -1}}, {}, "block capacity");
    expect_error<std::invalid_argument>({{" \t", 4}}, {}, "Blank block ID");
    expect_error<std::invalid_argument>({{"B1", 4}, {"B1", 6}}, {}, "Duplicate block ID");
    expect_error<std::invalid_argument>(blocks, {{"P1", 0}}, "requested memory");
    expect_error<std::invalid_argument>(blocks, {{"P1", -1}}, "requested memory");
    expect_error<std::invalid_argument>(blocks, {{" \t", 4}}, "Blank process ID");
    expect_error<std::invalid_argument>(blocks, {{"P1", 4}, {"P1", 5}}, "Duplicate process ID");

    constexpr auto max_capacity = std::numeric_limits<MemorySize>::max();
    expect_error<std::overflow_error>({{"B1", max_capacity}, {"B2", 1}}, {},
                                      "Total memory capacity");
}

void test_empty_inputs_and_zero_metrics()
{
    const auto no_blocks = osflow::simulate_worst_fit({}, {{"P1", 1}});
    expect_trace(no_blocks, {{{"P1", 1}, std::nullopt, 0}});
    expect_partitions(no_blocks, {}, {});
    expect_totals(no_blocks, 0, 0, 0, 0, 0, 0, 0, 1);
    expect_worst_fit_metrics(no_blocks, 0.0, 0.0, 0.0);
    const std::vector<std::optional<AllocationFailureReason>> no_free_block{
        AllocationFailureReason::no_free_partitions};
    expect(no_blocks.failure_reasons == no_free_block, "Incorrect failure reason without blocks");

    const std::vector<MemoryBlock> blocks{{"B1", 4}};
    const auto no_requests = osflow::simulate_worst_fit(blocks, {});
    expect_trace(no_requests, {});
    expect_partitions(no_requests, blocks, {std::nullopt});
    expect_totals(no_requests, 4, 0, 0, 0, 4, 0, 1, 0);
    expect_worst_fit_metrics(no_requests, 0.0, 0.0, 0.0);
    expect(no_requests.failure_reasons.empty(), "Expected no failure reasons without requests");
}

} // namespace

int main()
{
    try {
        test_acceptance_and_three_way_comparison();
        test_ordered_allocations_ties_failures_and_occupancy();
        test_invalid_inputs_and_capacity_overflow();
        test_empty_inputs_and_zero_metrics();
    } catch (const std::exception& error) {
        std::cerr << "Worst Fit test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
