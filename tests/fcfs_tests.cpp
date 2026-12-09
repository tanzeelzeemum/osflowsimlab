#include "osflow/fcfs.hpp"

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
        osflow::simulate_fcfs(processes);
    } catch (const Exception& error) {
        expect(std::string{error.what()}.find(message) != std::string::npos,
               "Expected error containing '" + message + "', got '" + error.what() + "'");
        return;
    }
    throw std::runtime_error("Expected error containing '" + message + "'");
}

void test_acceptance_example()
{
    const std::vector<osflow::Process> processes{{"P1", 1, 4, 10}, {"P2", 2, 2, 5}};
    const auto result = osflow::simulate_fcfs(processes);

    expect(result.timeline.size() == 3, "Acceptance example: expected three intervals");
    expect_interval(result.timeline[0], std::nullopt, 0, 1);
    expect_interval(result.timeline[1], "P1", 1, 5);
    expect_interval(result.timeline[2], "P2", 5, 7);
    expect(result.process_metrics.size() == 2, "Acceptance example: expected two metrics records");
    expect_metrics(result.process_metrics[0], processes[0], 5, 4, 0, 0);
    expect_metrics(result.process_metrics[1], processes[1], 7, 5, 3, 3);
    expect_near(result.average_waiting_time, 1.5, "Average waiting time");
    expect_near(result.average_turnaround_time, 4.5, "Average turnaround time");
    expect_near(result.throughput, 2.0 / 7.0, "Throughput");
    expect_near(result.cpu_utilization, 100.0 * 6.0 / 7.0, "CPU utilization");
}

void test_arrival_order_and_ties()
{
    const std::vector<osflow::Process> processes{
        {"Later", 3, 1, 0}, {"Z", 0, 4, 50}, {"A", 0, 1, -2}, {"M", 0, 2, 100}};
    const auto result = osflow::simulate_fcfs(processes);

    expect(result.timeline.size() == 4, "Arrival order: expected four execution intervals");
    expect_interval(result.timeline[0], "Z", 0, 4);
    expect_interval(result.timeline[1], "A", 4, 5);
    expect_interval(result.timeline[2], "M", 5, 7);
    expect_interval(result.timeline[3], "Later", 7, 8);
    expect(result.process_metrics.size() == 4, "Arrival order: expected four metrics records");
    expect_metrics(result.process_metrics[0], processes[1], 4, 4, 0, 0);
    expect_metrics(result.process_metrics[1], processes[2], 5, 5, 4, 4);
    expect_metrics(result.process_metrics[2], processes[3], 7, 7, 5, 5);
    expect_metrics(result.process_metrics[3], processes[0], 8, 5, 4, 4);
    expect_near(result.cpu_utilization, 100.0, "CPU utilization without idle time");
}

void test_idle_between_processes()
{
    const auto result = osflow::simulate_fcfs({{"P1", 0, 2, 0}, {"P2", 5, 1, 0}, {"P3", 8, 2, 0}});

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

void test_invalid_input()
{
    expect_error<std::invalid_argument>({{"P1", 0, 1, 0}, {"P1", 2, 1, 0}}, "Duplicate PID");
    expect_error<std::invalid_argument>({{"", 0, 1, 0}}, "PID");
    expect_error<std::invalid_argument>({{" \t", 0, 1, 0}}, "PID");
    expect_error<std::invalid_argument>({{"P1", -1, 1, 0}}, "Arrival time");
    expect_error<std::invalid_argument>({{"P1", 0, 0, 0}}, "Burst time");
    expect_error<std::invalid_argument>({{"P1", 0, -1, 0}}, "Burst time");
}

void test_empty_input()
{
    const auto result = osflow::simulate_fcfs({});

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
    const auto result = osflow::simulate_fcfs({{"P1", max_time - 1, 1, 0}});

    expect(result.timeline.size() == 2, "Completion limit: expected two intervals");
    expect_interval(result.timeline[0], std::nullopt, 0, max_time - 1);
    expect_interval(result.timeline[1], "P1", max_time - 1, max_time);
    expect_error<std::overflow_error>({{"P1", max_time, 1, 0}}, "Completion time");
    expect_error<std::overflow_error>({{"P1", 0, max_time, 0}, {"P2", 0, 1, 0}}, "Completion time");
}

} // namespace

int main()
{
    try {
        test_acceptance_example();
        test_arrival_order_and_ties();
        test_idle_between_processes();
        test_invalid_input();
        test_empty_input();
        test_completion_limit();
    } catch (const std::exception& error) {
        std::cerr << "FCFS test failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
