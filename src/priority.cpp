#include "osflow/priority.hpp"

#include <algorithm>
#include <cstddef>
#include <limits>
#include <numeric>
#include <queue>
#include <stdexcept>
#include <string_view>
#include <tuple>
#include <unordered_set>

namespace osflow {
namespace {

void validate_processes(const std::vector<Process>& processes)
{
    std::unordered_set<std::string_view> pids;
    pids.reserve(processes.size());

    for (const auto& process : processes) {
        if (process.pid.find_first_not_of(" \t\n\r\f\v") == std::string::npos) {
            throw std::invalid_argument("PID must not be blank");
        }
        if (!pids.insert(process.pid).second) {
            throw std::invalid_argument("Duplicate PID: " + process.pid);
        }
        if (process.arrival_time < 0) {
            throw std::invalid_argument("Arrival time cannot be negative for PID " + process.pid);
        }
        if (process.burst_time <= 0) {
            throw std::invalid_argument("Burst time must be positive for PID " + process.pid);
        }
    }
}

} // namespace

PriorityResult simulate_priority(const std::vector<Process>& processes)
{
    PriorityResult result;
    if (processes.empty()) {
        return result;
    }
    validate_processes(processes);

    std::vector<std::size_t> arrival_order(processes.size());
    std::iota(arrival_order.begin(), arrival_order.end(), std::size_t{0});
    std::sort(arrival_order.begin(), arrival_order.end(),
              [&processes](std::size_t left, std::size_t right) {
                  return processes[left].arrival_time < processes[right].arrival_time;
              });

    // The heap dispatches the ready process with the smallest key.
    auto comes_after = [&processes](std::size_t left, std::size_t right) {
        const auto& lhs = processes[left];
        const auto& rhs = processes[right];
        return std::tie(lhs.priority, lhs.arrival_time, left) >
               std::tie(rhs.priority, rhs.arrival_time, right);
    };
    std::priority_queue<std::size_t, std::vector<std::size_t>, decltype(comes_after)> ready(comes_after);

    result.process_metrics.reserve(processes.size());
    Time current_time = 0;
    Time busy_time = 0;
    long double total_waiting_time = 0;
    long double total_turnaround_time = 0;
    auto next = arrival_order.cbegin();

    while (next != arrival_order.cend() || !ready.empty()) {
        if (ready.empty()) {
            const Time next_arrival = processes[*next].arrival_time;
            if (next_arrival > current_time) {
                result.timeline.push_back({std::nullopt, current_time, next_arrival});
                current_time = next_arrival;
            }
        }

        while (next != arrival_order.cend() && processes[*next].arrival_time <= current_time) {
            ready.push(*next);
            ++next;
        }
        const auto& process = processes[ready.top()];
        ready.pop();

        const Time start_time = current_time;
        if (process.burst_time > std::numeric_limits<Time>::max() - start_time) {
            throw std::overflow_error("Completion time is out of range for PID " + process.pid);
        }
        const Time completion_time = start_time + process.burst_time;
        const Time turnaround_time = completion_time - process.arrival_time;
        const Time waiting_time = turnaround_time - process.burst_time;
        const Time response_time = start_time - process.arrival_time;

        result.timeline.push_back({process.pid, start_time, completion_time});
        result.process_metrics.push_back({process, completion_time, turnaround_time,
                                          waiting_time, response_time});
        busy_time += process.burst_time;
        total_waiting_time += waiting_time;
        total_turnaround_time += turnaround_time;
        current_time = completion_time;
    }

    const long double process_count = processes.size();
    const long double elapsed_time = current_time;
    result.average_waiting_time = static_cast<double>(total_waiting_time / process_count);
    result.average_turnaround_time = static_cast<double>(total_turnaround_time / process_count);
    result.throughput = static_cast<double>(process_count / elapsed_time);
    result.cpu_utilization = static_cast<double>(busy_time / elapsed_time * 100.0L);
    return result;
}

} // namespace osflow
