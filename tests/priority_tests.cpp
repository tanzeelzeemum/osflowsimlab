#include "osflow/priority.hpp"

#include <cmath>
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

void expect_near(double actual, double expected, const std::string& description)
{
    constexpr double tolerance = 1e-12;
    expect(std::abs(actual - expected) <= tolerance,
           description + ": expected " + std::to_string(expected) +
               ", got " + std::to_string(actual));
}

void expect_timeline(const std::vector<osflow::ExecutionInterval>& actual,
                     const std::vector<osflow::ExecutionInterval>& expected,
                     const std::string& scenario)
{
    expect(actual.size() == expected.size(), scenario + ": wrong number of intervals");
    for (std::size_t i = 0; i < expected.size(); ++i) {
        const auto& interval = expected[i];
        const auto label = scenario + ", interval " + std::to_string(i) +
                           " (" + interval.pid.value_or("idle") + ")";
        expect(actual[i].pid == interval.pid, label + ": incorrect PID");
        expect(actual[i].start_time == interval.start_time, label + ": incorrect start time");
        expect(actual[i].end_time == interval.end_time, label + ": incorrect end time");
    }
}

void expect_metrics(const osflow::ProcessMetrics& actual, const osflow::Process& process,
                    osflow::Time completion, osflow::Time turnaround,
                    osflow::Time waiting, osflow::Time response)
{
    const auto& pid = process.pid;
    expect(actual.process.pid == pid, pid + ": incorrect metrics PID");
    expect(actual.process.arrival_time == process.arrival_time, pid + ": incorrect arrival time");
    expect(actual.process.burst_time == process.burst_time, pid + ": incorrect burst time");
    expect(actual.process.priority == process.priority, pid + ": incorrect priority");
    expect(actual.completion_time == completion, pid + ": incorrect completion time");
    expect(actual.turnaround_time == turnaround, pid + ": incorrect turnaround time");
    expect(actual.waiting_time == waiting, pid + ": incorrect waiting time");
    expect(actual.response_time == response, pid + ": incorrect response time");
}

template <typename Exception>
void expect_error(const std::vector<osflow::Process>& processes, const std::string& message)
{
    try {
        osflow::simulate_priority(processes);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_example()
{
    const std::vector<osflow::Process> processes{
        {"P1", 1, 4, 3}, {"P2", 2, 2, 1}, {"P3", 3, 1, 2}};
    const auto result = osflow::simulate_priority(processes);

    expect_timeline(result.timeline,
                    {{std::nullopt, 0, 1}, {"P1", 1, 5}, {"P2", 5, 7}, {"P3", 7, 8}},
                    "Acceptance example");
    expect(result.process_metrics.size() == 3, "Acceptance example: expected three metrics records");
    expect_metrics(result.process_metrics[0], processes[0], 5, 4, 0, 0);
    expect_metrics(result.process_metrics[1], processes[1], 7, 5, 3, 3);
    expect_metrics(result.process_metrics[2], processes[2], 8, 5, 4, 4);
    expect_near(result.average_waiting_time, 7.0 / 3.0, "Average waiting time");
    expect_near(result.average_turnaround_time, 14.0 / 3.0, "Average turnaround time");
    expect_near(result.throughput, 3.0 / 8.0, "Throughput");
    expect_near(result.cpu_utilization, 87.5, "CPU utilization");
}

void test_simultaneous_arrivals_with_distinct_priorities()
{
    const auto result = osflow::simulate_priority(
        {{"Regular", 0, 1, 4}, {"Zero", 0, 2, 0},
         {"Highest", 0, 3, std::numeric_limits<int>::min()},
         {"Lowest", 0, 1, std::numeric_limits<int>::max()}, {"Negative", 0, 2, -1}});

    expect_timeline(result.timeline,
                    {{"Highest", 0, 3}, {"Negative", 3, 5}, {"Zero", 5, 7},
                     {"Regular", 7, 8}, {"Lowest", 8, 9}},
                    "Simultaneous arrivals with distinct priorities");
    expect_near(result.cpu_utilization, 100.0, "CPU utilization without idle time");
}

void test_equal_priorities_with_unsorted_input()
{
    const auto result = osflow::simulate_priority(
        {{"Later", 3, 1, 1}, {"Z", 1, 2, 1}, {"A", 1, 1, 1}, {"Runner", 0, 5, 5}});

    expect_timeline(result.timeline,
                    {{"Runner", 0, 5}, {"Z", 5, 7}, {"A", 7, 8}, {"Later", 8, 9}},
                    "Equal priorities use arrival time and original input order");
}

void test_non_preemption_and_arrival_at_dispatch()
{
    const auto result = osflow::simulate_priority(
        {{"Runner", 0, 5, 7}, {"Queued", 1, 1, 4},
         {"Higher", 2, 3, 1}, {"AtCompletion", 5, 2, 0}});

    expect_timeline(result.timeline,
                    {{"Runner", 0, 5}, {"AtCompletion", 5, 7}, {"Higher", 7, 10},
                     {"Queued", 10, 11}},
                    "Non-preemption and arrival at dispatch");
}

void test_idle_between_processes()
{
    const auto result = osflow::simulate_priority(
        {{"Last", 9, 1, -2}, {"First", 1, 2, 8}, {"Middle", 5, 3, 0}});

    expect_timeline(result.timeline,
                    {{std::nullopt, 0, 1}, {"First", 1, 3}, {std::nullopt, 3, 5},
                     {"Middle", 5, 8}, {std::nullopt, 8, 9}, {"Last", 9, 10}},
                    "Initial and internal idle intervals");
    expect_near(result.average_waiting_time, 0.0, "Average waiting time with idle gaps");
    expect_near(result.average_turnaround_time, 2.0, "Average turnaround time with idle gaps");
    expect_near(result.throughput, 3.0 / 10.0, "Throughput with idle gaps");
    expect_near(result.cpu_utilization, 60.0, "CPU utilization with idle gaps");
}

void test_invalid_input()
{
    expect_error<std::invalid_argument>({{"P1", 0, 1, 0}, {"P1", 2, 1, -1}}, "Duplicate PID");
    expect_error<std::invalid_argument>({{"", 0, 1, 0}}, "PID must not be blank");
    expect_error<std::invalid_argument>({{" \t", 0, 1, 0}}, "PID must not be blank");
    expect_error<std::invalid_argument>({{"P1", -1, 1, 0}}, "Arrival time");
    expect_error<std::invalid_argument>({{"P1", 0, 0, 0}}, "Burst time");
    expect_error<std::invalid_argument>({{"P1", 0, -1, 0}}, "Burst time");
}

void test_empty_input()
{
    const auto result = osflow::simulate_priority({});

    expect(result.timeline.empty(), "Empty input: expected an empty timeline");
    expect(result.process_metrics.empty(), "Empty input: expected no process metrics");
    expect_near(result.average_waiting_time, 0.0, "Average waiting time for empty input");
    expect_near(result.average_turnaround_time, 0.0, "Average turnaround time for empty input");
    expect_near(result.throughput, 0.0, "Throughput for empty input");
    expect_near(result.cpu_utilization, 0.0, "CPU utilization for empty input");
}

void test_completion_limit()
{
    constexpr auto max_time = std::numeric_limits<osflow::Time>::max();
    const auto result = osflow::simulate_priority({{"P1", max_time - 1, 1, 0}});

    expect_timeline(result.timeline,
                    {{std::nullopt, 0, max_time - 1}, {"P1", max_time - 1, max_time}},
                    "Largest representable completion time");
    expect_error<std::overflow_error>({{"P1", max_time, 1, 0}}, "Completion time");
    expect_error<std::overflow_error>({{"P1", 0, max_time, 0}, {"P2", 0, 1, 0}}, "Completion time");
}

} // namespace

int main()
{
    try {
        test_acceptance_example();
        test_simultaneous_arrivals_with_distinct_priorities();
        test_equal_priorities_with_unsorted_input();
        test_non_preemption_and_arrival_at_dispatch();
        test_idle_between_processes();
        test_invalid_input();
        test_empty_input();
        test_completion_limit();
    } catch (const std::exception& error) {
        std::cerr << "Priority test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
