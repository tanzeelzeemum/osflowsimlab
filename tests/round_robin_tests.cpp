#include "osflow/round_robin.hpp"

#include <cmath>
#include <cstddef>
#include <initializer_list>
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
                     std::initializer_list<osflow::ExecutionInterval> expected,
                     const std::string& description)
{
    expect(actual.size() == expected.size(), description + ": incorrect interval count");
    std::size_t index = 0;
    for (const auto& interval : expected) {
        const auto& actual_interval = actual[index];
        const auto label = description + ", interval " + std::to_string(index) +
                           " (" + interval.pid.value_or("idle") + " " +
                           std::to_string(interval.start_time) + "-" +
                           std::to_string(interval.end_time) + ")";
        expect(actual_interval.pid == interval.pid, label + ": incorrect PID");
        expect(actual_interval.start_time == interval.start_time, label + ": incorrect start time");
        expect(actual_interval.end_time == interval.end_time, label + ": incorrect end time");
        ++index;
    }
}

void expect_metrics(const osflow::ProcessMetrics& metrics, const osflow::Process& process,
                    osflow::Time completion, osflow::Time turnaround,
                    osflow::Time waiting, osflow::Time response)
{
    const auto& pid = process.pid;
    expect(metrics.process.pid == pid, pid + ": incorrect metrics PID");
    expect(metrics.process.arrival_time == process.arrival_time, pid + ": incorrect arrival time");
    expect(metrics.process.burst_time == process.burst_time, pid + ": incorrect burst time");
    expect(metrics.process.priority == process.priority, pid + ": incorrect priority");
    expect(metrics.completion_time == completion, pid + ": incorrect completion time");
    expect(metrics.turnaround_time == turnaround, pid + ": incorrect turnaround time");
    expect(metrics.waiting_time == waiting, pid + ": incorrect waiting time");
    expect(metrics.response_time == response, pid + ": incorrect response time");
}

template <typename Exception>
void expect_error(const std::vector<osflow::Process>& processes, osflow::Time quantum,
                  const std::string& message)
{
    try {
        osflow::simulate_round_robin(processes, quantum);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_example()
{
    const std::vector<osflow::Process> processes{{"P1", 1, 4, 8}, {"P2", 2, 2, -5}};
    const auto result = osflow::simulate_round_robin(processes, 2);

    expect_timeline(result.timeline,
                    {{std::nullopt, 0, 1}, {"P1", 1, 3}, {"P2", 3, 5}, {"P1", 5, 7}},
                    "Acceptance example");
    expect(result.process_metrics.size() == 2, "Acceptance example: expected two metrics records");
    expect_metrics(result.process_metrics[0], processes[1], 5, 3, 1, 1);
    expect_metrics(result.process_metrics[1], processes[0], 7, 6, 2, 0);
    expect_near(result.average_waiting_time, 1.5, "Average waiting time");
    expect_near(result.average_turnaround_time, 4.5, "Average turnaround time");
    expect_near(result.throughput, 2.0 / 7.0, "Throughput");
    expect_near(result.cpu_utilization, 100.0 * 6.0 / 7.0, "CPU utilization");
}

void test_simultaneous_arrivals()
{
    const std::vector<osflow::Process> processes{
        {"Z", 0, 4, 90}, {"A", 0, 3, -90}, {"M", 0, 1, 0}};
    const auto result = osflow::simulate_round_robin(processes, 2);

    expect_timeline(result.timeline,
                    {{"Z", 0, 2}, {"A", 2, 4}, {"M", 4, 5}, {"Z", 5, 7}, {"A", 7, 8}},
                    "Simultaneous arrivals");
    expect(result.process_metrics.size() == 3, "Simultaneous arrivals: expected three metrics records");
    expect_metrics(result.process_metrics[0], processes[2], 5, 5, 4, 4);
    expect_metrics(result.process_metrics[1], processes[0], 7, 7, 3, 0);
    expect_metrics(result.process_metrics[2], processes[1], 8, 8, 5, 2);
    expect_near(result.cpu_utilization, 100.0, "CPU utilization without idle time");
}

void test_arrivals_during_slice()
{
    const auto result = osflow::simulate_round_robin(
        {{"Runner", 0, 8, 0}, {"Late", 3, 1, 0}, {"Queued", 0, 1, 0},
         {"Z", 1, 1, 50}, {"A", 1, 1, -50}}, 4);

    expect_timeline(result.timeline,
                    {{"Runner", 0, 4}, {"Queued", 4, 5}, {"Z", 5, 6}, {"A", 6, 7},
                     {"Late", 7, 8}, {"Runner", 8, 12}},
                    "Arrivals during a slice");
}

void test_arrival_at_quantum_boundary()
{
    const auto result = osflow::simulate_round_robin(
        {{"Boundary", 2, 1, 0}, {"Runner", 0, 5, 0}, {"Queued", 0, 2, 0}}, 2);

    expect_timeline(result.timeline,
                    {{"Runner", 0, 2}, {"Queued", 2, 4}, {"Boundary", 4, 5},
                     {"Runner", 5, 7}, {"Runner", 7, 8}},
                    "Arrival at the quantum boundary");
}

void test_single_process_with_multiple_slices()
{
    const osflow::Process process{"P1", 0, 7, 42};
    const auto result = osflow::simulate_round_robin({process}, 3);

    expect_timeline(result.timeline, {{"P1", 0, 3}, {"P1", 3, 6}, {"P1", 6, 7}},
                    "One process with multiple slices");
    expect(result.process_metrics.size() == 1, "Single process: expected one metrics record");
    expect_metrics(result.process_metrics[0], process, 7, 7, 0, 0);
}

void test_quantum_larger_than_every_burst()
{
    const auto result = osflow::simulate_round_robin(
        {{"Later", 4, 2, -5}, {"First", 0, 5, 5}, {"Second", 2, 3, 10}}, 8);

    expect_timeline(result.timeline, {{"First", 0, 5}, {"Second", 5, 8}, {"Later", 8, 10}},
                    "Quantum larger than every burst");
}

void test_unit_quantum()
{
    const auto result = osflow::simulate_round_robin({{"P1", 0, 3, 0}, {"P2", 1, 2, 0}}, 1);

    expect_timeline(result.timeline,
                    {{"P1", 0, 1}, {"P2", 1, 2}, {"P1", 2, 3}, {"P2", 3, 4}, {"P1", 4, 5}},
                    "Unit quantum");
}

void test_idle_between_processes()
{
    const auto result = osflow::simulate_round_robin(
        {{"Last", 9, 1, 0}, {"First", 0, 1, 0}, {"Middle", 4, 4, 0}}, 3);

    expect_timeline(result.timeline,
                    {{"First", 0, 1}, {std::nullopt, 1, 4}, {"Middle", 4, 7},
                     {"Middle", 7, 8}, {std::nullopt, 8, 9}, {"Last", 9, 10}},
                    "Idle intervals between arrivals");
    expect_near(result.average_waiting_time, 0.0, "Average waiting time with internal gaps");
    expect_near(result.average_turnaround_time, 2.0, "Average turnaround time with internal gaps");
    expect_near(result.throughput, 3.0 / 10.0, "Throughput with internal gaps");
    expect_near(result.cpu_utilization, 60.0, "CPU utilization with internal gaps");
}

void test_invalid_input()
{
    expect_error<std::invalid_argument>({{"P1", 0, 1, 0}, {"P1", 2, 1, 0}}, 2, "Duplicate PID");
    expect_error<std::invalid_argument>({{"", 0, 1, 0}}, 2, "PID must not be blank");
    expect_error<std::invalid_argument>({{" \t", 0, 1, 0}}, 2, "PID must not be blank");
    expect_error<std::invalid_argument>({{"P1", -1, 1, 0}}, 2, "Arrival time");
    expect_error<std::invalid_argument>({{"P1", 0, 0, 0}}, 2, "Burst time");
    expect_error<std::invalid_argument>({{"P1", 0, -1, 0}}, 2, "Burst time");
    expect_error<std::invalid_argument>({{"P1", 0, 1, 0}}, 0, "Time quantum");
    expect_error<std::invalid_argument>({{"P1", 0, 1, 0}}, -1, "Time quantum");
    expect_error<std::invalid_argument>({}, 0, "Time quantum");
}

void test_empty_input()
{
    const auto result = osflow::simulate_round_robin({}, 2);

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
    const auto result = osflow::simulate_round_robin({{"P1", max_time - 2, 2, 0}}, 1);

    expect_timeline(result.timeline,
                    {{std::nullopt, 0, max_time - 2}, {"P1", max_time - 2, max_time - 1},
                     {"P1", max_time - 1, max_time}},
                    "Largest representable completion time");
    expect_error<std::overflow_error>({{"P1", max_time, 1, 0}}, 1, "Completion time");
    expect_error<std::overflow_error>({{"P1", max_time - 1, 2, 0}}, 1, "Completion time");
    expect_error<std::overflow_error>({{"P1", 0, max_time, 0}, {"P2", 0, 1, 0}}, max_time,
                                      "Completion time");
    expect_error<std::overflow_error>({{"P1", 0, max_time, 0}, {"P2", 0, 1, 0}}, 1,
                                      "Completion time");
    expect_error<std::length_error>({{"P1", 0, max_time, 0}}, 1, "trace");
}

void test_large_metric_totals()
{
    constexpr auto long_burst = osflow::Time{1} << 62;
    const auto result = osflow::simulate_round_robin(
        {{"Long", 0, long_burst, 0}, {"P1", 1, 1, 0}, {"P2", 1, 1, 0}, {"P3", 1, 1, 0}},
        long_burst);

    expect_near(result.average_waiting_time, 0.75 * static_cast<double>(long_burst),
                "Average waiting time with large totals");
    expect_near(result.average_turnaround_time, static_cast<double>(long_burst),
                "Average turnaround time with large totals");
}

} // namespace

int main()
{
    try {
        test_acceptance_example();
        test_simultaneous_arrivals();
        test_arrivals_during_slice();
        test_arrival_at_quantum_boundary();
        test_single_process_with_multiple_slices();
        test_quantum_larger_than_every_burst();
        test_unit_quantum();
        test_idle_between_processes();
        test_invalid_input();
        test_empty_input();
        test_completion_limit();
        test_large_metric_totals();
    } catch (const std::exception& error) {
        std::cerr << "Round Robin test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
