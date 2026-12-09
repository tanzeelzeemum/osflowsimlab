#include "osflow/fifo.hpp"
#include "osflow/lru.hpp"

#include <cmath>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <limits>
#include <optional>
#include <stdexcept>
#include <string>
#include <vector>

namespace {

using osflow::PageFrames;
using osflow::PageId;
using osflow::PageReplacementResult;
using osflow::PageReplacementStep;

void expect(bool condition, const std::string& message)
{
    if (!condition) {
        throw std::runtime_error(message);
    }
}

void expect_trace(const PageReplacementResult& result,
                  const std::vector<PageReplacementStep>& expected)
{
    expect(result.trace.size() == expected.size(), "Incorrect trace length");
    for (std::size_t i = 0; i < expected.size(); ++i) {
        const auto& actual = result.trace[i];
        const auto& step = expected[i];
        const auto label = "Step " + std::to_string(i + 1) + ": ";

        expect(actual.step_number == step.step_number, label + "incorrect step number");
        expect(actual.requested_page == step.requested_page, label + "incorrect requested page");
        expect(actual.hit == step.hit, label + "incorrect hit or fault decision");
        expect(actual.frames == step.frames, label + "incorrect frame contents");
        expect(actual.evicted_page == step.evicted_page, label + "incorrect evicted page");
        expect(actual.affected_frame == step.affected_frame, label + "incorrect affected frame");
        expect(actual.cumulative_hits == step.cumulative_hits, label + "incorrect cumulative hits");
        expect(actual.cumulative_faults == step.cumulative_faults, label + "incorrect cumulative faults");
        expect(actual.cumulative_hits + actual.cumulative_faults == i + 1,
               label + "cumulative counts do not match the processed references");
    }
}

void expect_totals(const PageReplacementResult& result, std::size_t references, std::size_t hits,
                   std::size_t faults, double hit_ratio, double fault_ratio,
                   const PageFrames& final_frames)
{
    constexpr double tolerance = 1e-12;

    expect(result.total_references == references, "Incorrect total references");
    expect(result.total_hits == hits, "Incorrect total hits");
    expect(result.total_faults == faults, "Incorrect total faults");
    expect(result.total_hits + result.total_faults == result.total_references,
           "Hits and faults do not add up to total references");
    expect(std::abs(result.hit_ratio - hit_ratio) <= tolerance, "Incorrect hit ratio");
    expect(std::abs(result.fault_ratio - fault_ratio) <= tolerance, "Incorrect fault ratio");
    expect(result.final_frames == final_frames, "Incorrect final frame contents");
}

template <typename Exception>
void expect_error(const std::vector<PageId>& references, std::int64_t frame_count,
                  const std::string& message)
{
    try {
        osflow::simulate_lru(references, frame_count);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_and_fifo_comparison()
{
    const std::vector<PageId> references{1, 2, 1, 3, 1};
    constexpr std::int64_t frame_count = 2;
    const auto lru = osflow::simulate_lru(references, frame_count);
    const auto fifo = osflow::simulate_fifo(references, frame_count);

    expect_trace(lru, {
        {1, 1, false, {1, std::nullopt}, std::nullopt, 0, 0, 1},
        {2, 2, false, {1, 2}, std::nullopt, 1, 0, 2},
        {3, 1, true, {1, 2}, std::nullopt, std::nullopt, 1, 2},
        {4, 3, false, {1, 3}, 2, 1, 1, 3},
        {5, 1, true, {1, 3}, std::nullopt, std::nullopt, 2, 3},
    });
    expect_totals(lru, 5, 2, 3, 0.4, 0.6, {1, 3});

    expect_trace(fifo, {
        {1, 1, false, {1, std::nullopt}, std::nullopt, 0, 0, 1},
        {2, 2, false, {1, 2}, std::nullopt, 1, 0, 2},
        {3, 1, true, {1, 2}, std::nullopt, std::nullopt, 1, 2},
        {4, 3, false, {3, 2}, 1, 0, 1, 3},
        {5, 1, false, {3, 1}, 2, 1, 1, 4},
    });
    expect_totals(fifo, 5, 1, 4, 0.2, 0.8, {3, 1});
}

void test_single_frame_and_signed_page_ids()
{
    constexpr auto lowest = std::numeric_limits<PageId>::min();
    constexpr auto highest = std::numeric_limits<PageId>::max();
    const auto result = osflow::simulate_lru({lowest, lowest, 0, highest, lowest}, 1);

    expect_trace(result, {
        {1, lowest, false, {lowest}, std::nullopt, 0, 0, 1},
        {2, lowest, true, {lowest}, std::nullopt, std::nullopt, 1, 1},
        {3, 0, false, {0}, lowest, 0, 1, 2},
        {4, highest, false, {highest}, 0, 0, 1, 3},
        {5, lowest, false, {lowest}, highest, 0, 1, 4},
    });
    expect_totals(result, 5, 1, 4, 0.2, 0.8, {lowest});
}

void test_unique_pages_with_spare_frames()
{
    const auto result = osflow::simulate_lru({0, -2, 7}, 4);

    expect_trace(result, {
        {1, 0, false, {0, std::nullopt, std::nullopt, std::nullopt}, std::nullopt, 0, 0, 1},
        {2, -2, false, {0, -2, std::nullopt, std::nullopt}, std::nullopt, 1, 0, 2},
        {3, 7, false, {0, -2, 7, std::nullopt}, std::nullopt, 2, 0, 3},
    });
    expect_totals(result, 3, 0, 3, 0.0, 1.0, {0, -2, 7, std::nullopt});
}

void test_recency_across_hits_and_consecutive_replacements()
{
    const auto result = osflow::simulate_lru({1, 2, 3, 1, 2, 4, 1, 5, 3, 4, 5}, 3);

    expect_trace(result, {
        {1, 1, false, {1, std::nullopt, std::nullopt}, std::nullopt, 0, 0, 1},
        {2, 2, false, {1, 2, std::nullopt}, std::nullopt, 1, 0, 2},
        {3, 3, false, {1, 2, 3}, std::nullopt, 2, 0, 3},
        {4, 1, true, {1, 2, 3}, std::nullopt, std::nullopt, 1, 3},
        {5, 2, true, {1, 2, 3}, std::nullopt, std::nullopt, 2, 3},
        {6, 4, false, {1, 2, 4}, 3, 2, 2, 4},
        {7, 1, true, {1, 2, 4}, std::nullopt, std::nullopt, 3, 4},
        {8, 5, false, {1, 5, 4}, 2, 1, 3, 5},
        {9, 3, false, {1, 5, 3}, 4, 2, 3, 6},
        {10, 4, false, {4, 5, 3}, 1, 0, 3, 7},
        {11, 5, true, {4, 5, 3}, std::nullopt, std::nullopt, 4, 7},
    });
    expect_totals(result, 11, 4, 7, 4.0 / 11.0, 7.0 / 11.0, {4, 5, 3});
}

void test_invalid_and_excessive_frame_counts()
{
    expect_error<std::invalid_argument>({}, 0, "Frame count");
    expect_error<std::invalid_argument>({1}, -1, "Frame count");
    expect_error<std::length_error>({}, std::numeric_limits<std::int64_t>::max(), "Frame count");
}

void test_excessive_snapshot_history()
{
    // Two per-reference snapshots plus the final frames overflow the storage bound.
    constexpr auto max_slots = std::numeric_limits<std::size_t>::max() /
                               sizeof(PageFrames::value_type);
    constexpr auto frame_count = static_cast<std::int64_t>(max_slots / 3 + 1);
    expect_error<std::length_error>({1, 2}, frame_count, "frame history");
}

void test_empty_reference_string()
{
    const auto result = osflow::simulate_lru({}, 3);

    expect_trace(result, {});
    expect_totals(result, 0, 0, 0, 0.0, 0.0, {std::nullopt, std::nullopt, std::nullopt});
}

} // namespace

int main()
{
    try {
        test_acceptance_and_fifo_comparison();
        test_single_frame_and_signed_page_ids();
        test_unique_pages_with_spare_frames();
        test_recency_across_hits_and_consecutive_replacements();
        test_invalid_and_excessive_frame_counts();
        test_excessive_snapshot_history();
        test_empty_reference_string();
    } catch (const std::exception& error) {
        std::cerr << "LRU test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
