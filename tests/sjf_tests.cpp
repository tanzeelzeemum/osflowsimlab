#include "osflow/sjf.hpp"

#include <cmath>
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

void expect_interval(const osflow::ExecutionInterval& interval,
                     const std::optional<std::string>& pid,
                     osflow::Time start, osflow::Time end)
{
    const auto label = pid.value_or("idle") + " [" + std::to_string(start) +
                       ", " + std::to_string(end) + ")";
    expect(interval.pid == pid, label + ": incorrect PID");
    expect(interval.start_time == start, label + ": incorrect start time");
    expect(interval.end_time == end, label + ": incorrect end time");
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
void expect_error(const std::vector<osflow::Process>& processes, const std::string& message)
{
    try {
        osflow::simulate_sjf(processes);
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
        {"P1", 1, 6, 8}, {"P2", 2, 2, -5}, {"P3", 3, 1, 2}};
    const auto result = osflow::simulate_sjf(processes);

    expect(result.timeline.size() == 4, "Acceptance example: expected four intervals");
    expect_interval(result.timeline[0], std::nullopt, 0, 1);
    expect_interval(result.timeline[1], "P1", 1, 7);
    expect_interval(result.timeline[2], "P3", 7, 8);
    expect_interval(result.timeline[3], "P2", 8, 10);
    expect(result.process_metrics.size() == 3, "Acceptance example: expected three metrics records");
    expect_metrics(result.process_metrics[0], processes[0], 7, 6, 0, 0);
    expect_metrics(result.process_metrics[1], processes[2], 8, 5, 4, 4);
    expect_metrics(result.process_metrics[2], processes[1], 10, 8, 6, 6);
    expect_near(result.average_waiting_time, 10.0 / 3.0, "Average waiting time");
    expect_near(result.average_turnaround_time, 19.0 / 3.0, "Average turnaround time");
    expect_near(result.throughput, 3.0 / 10.0, "Throughput");
    expect_near(result.cpu_utilization, 90.0, "CPU utilization");
}

void test_simultaneous_arrivals()
{
    const auto result = osflow::simulate_sjf(
        {{"Long", 0, 6, 100}, {"Medium", 0, 3, -100}, {"Short", 0, 1, 0}});

    expect(result.timeline.size() == 3, "Simultaneous arrivals: expected three jobs");
    expect_interval(result.timeline[0], "Short", 0, 1);
    expect_interval(result.timeline[1], "Medium", 1, 4);
    expect_interval(result.timeline[2], "Long", 4, 10);
    expect_near(result.cpu_utilization, 100.0, "CPU utilization without idle time");
}

void test_equal_burst_ties()
{
    const auto result = osflow::simulate_sjf(
        {{"Later", 3, 2, 0}, {"Z", 2, 2, 50}, {"A", 2, 2, -50}, {"First", 0, 6, 0}});

    expect(result.timeline.size() == 4, "Equal bursts: expected four jobs");
    expect_interval(result.timeline[0], "First", 0, 6);
    expect_interval(result.timeline[1], "Z", 6, 8);
    expect_interval(result.timeline[2], "A", 8, 10);
    expect_interval(result.timeline[3], "Later", 10, 12);
}

void test_idle_between_processes()
{
    const auto result = osflow::simulate_sjf(
        {{"P3", 8, 2, 0}, {"P1", 0, 2, 0}, {"P2", 5, 1, 0}});

    expect(result.timeline.size() == 5, "Internal gaps: expected three jobs and two idle intervals");
    expect_interval(result.timeline[0], "P1", 0, 2);
    expect_interval(result.timeline[1], std::nullopt, 2, 5);
    expect_interval(result.timeline[2], "P2", 5, 6);
    expect_interval(result.timeline[3], std::nullopt, 6, 8);
    expect_interval(result.timeline[4], "P3", 8, 10);
    expect_near(result.average_waiting_time, 0.0, "Average waiting time with internal gaps");
    expect_near(result.average_turnaround_time, 5.0 / 3.0, "Average turnaround time with internal gaps");
    expect_near(result.throughput, 3.0 / 10.0, "Throughput with internal gaps");
    expect_near(result.cpu_utilization, 50.0, "CPU utilization with internal gaps");
}

void test_non_preemption()
{
    const auto result = osflow::simulate_sjf(
        {{"Long", 0, 6, 0}, {"Queued", 1, 3, 0}, {"Short", 3, 2, 0}, {"AtCompletion", 6, 1, 0}});

    expect(result.timeline.size() == 4, "Non-preemption: expected four uninterrupted jobs");
    expect_interval(result.timeline[0], "Long", 0, 6);
    expect_interval(result.timeline[1], "AtCompletion", 6, 7);
    expect_interval(result.timeline[2], "Short", 7, 9);
    expect_interval(result.timeline[3], "Queued", 9, 12);
}

void test_invalid_input()
{
    expect_error<std::invalid_argument>({{"P1", 0, 1, 0}, {"P1", 2, 1, 0}}, "Duplicate PID");
    expect_error<std::invalid_argument>({{"", 0, 1, 0}}, "PID must not be blank");
    expect_error<std::invalid_argument>({{" \t", 0, 1, 0}}, "PID must not be blank");
    expect_error<std::invalid_argument>({{"P1", -1, 1, 0}}, "Arrival time");
    expect_error<std::invalid_argument>({{"P1", 0, 0, 0}}, "Burst time");
    expect_error<std::invalid_argument>({{"P1", 0, -1, 0}}, "Burst time");
}

void test_empty_input()
{
    const auto result = osflow::simulate_sjf({});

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
    const auto result = osflow::simulate_sjf({{"P1", max_time - 1, 1, 0}});

    expect(result.timeline.size() == 2, "Completion limit: expected two intervals");
    expect_interval(result.timeline[0], std::nullopt, 0, max_time - 1);
    expect_interval(result.timeline[1], "P1", max_time - 1, max_time);
    expect_error<std::overflow_error>({{"P1", max_time, 1, 0}}, "Completion time");
    expect_error<std::overflow_error>({{"P1", 0, max_time, 0}, {"P2", 0, 1, 0}}, "Completion time");
}

void test_large_metric_totals()
{
    constexpr auto long_burst = osflow::Time{1} << 62;
    const auto result = osflow::simulate_sjf(
        {{"Long", 0, long_burst, 0}, {"P1", 1, 1, 0}, {"P2", 1, 1, 0}, {"P3", 1, 1, 0}});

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
        test_equal_burst_ties();
        test_idle_between_processes();
        test_non_preemption();
        test_invalid_input();
        test_empty_input();
        test_completion_limit();
        test_large_metric_totals();
    } catch (const std::exception& error) {
        std::cerr << "SJF test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
