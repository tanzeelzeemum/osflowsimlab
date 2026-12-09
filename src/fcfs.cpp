#include "osflow/fcfs.hpp"

#include <algorithm>
#include <limits>
#include <stdexcept>
#include <string_view>
#include <unordered_set>
#include <utility>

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

FcfsResult simulate_fcfs(const std::vector<Process>& processes)
{
    FcfsResult result;
    if (processes.empty()) {
        return result;
    }
    validate_processes(processes);

    auto ordered_processes = processes;
    std::stable_sort(ordered_processes.begin(), ordered_processes.end(),
                     [](const Process& left, const Process& right) {
                         return left.arrival_time < right.arrival_time;
                     });

    result.process_metrics.reserve(processes.size());
    Time current_time = 0;
    Time busy_time = 0;
    long double total_waiting_time = 0;
    long double total_turnaround_time = 0;

    for (auto& process : ordered_processes) {
        const Time start_time = std::max(current_time, process.arrival_time);
        if (process.burst_time > std::numeric_limits<Time>::max() - start_time) {
            throw std::overflow_error("Completion time is out of range for PID " + process.pid);
        }
        const Time completion_time = start_time + process.burst_time;
        const Time turnaround_time = completion_time - process.arrival_time;
        const Time waiting_time = turnaround_time - process.burst_time;
        const Time response_time = start_time - process.arrival_time;

        if (start_time > current_time) {
            result.timeline.push_back({std::nullopt, current_time, start_time});
        }
        result.timeline.push_back({process.pid, start_time, completion_time});
        busy_time += process.burst_time;
        total_waiting_time += waiting_time;
        total_turnaround_time += turnaround_time;
        result.process_metrics.push_back({std::move(process), completion_time, turnaround_time,
                                          waiting_time, response_time});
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
