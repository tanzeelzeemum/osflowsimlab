#include "osflow/round_robin.hpp"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <numeric>
#include <queue>
#include <stdexcept>
#include <string_view>
#include <unordered_set>

namespace osflow {
namespace {

struct ProcessState {
    Time remaining;
    Time first_start = 0;
};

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

Time checked_interval_count(const std::vector<Process>& processes,
                            const std::vector<std::size_t>& arrival_order, Time quantum)
{
    // With zero dispatch overhead, the busy periods depend only on arrivals and total work.
    // Check the completion horizon in arrival order before constructing any slices.
    Time horizon = 0;
    Time interval_count = 0;
    for (const auto index : arrival_order) {
        const auto& process = processes[index];
        if (process.arrival_time > horizon) {
            horizon = process.arrival_time;
            ++interval_count;
        }
        if (process.burst_time > std::numeric_limits<Time>::max() - horizon) {
            throw std::overflow_error("Completion time exceeds the supported range");
        }
        horizon += process.burst_time;
        // Each interval lasts at least one time unit, so the count fits in the horizon.
        interval_count += 1 + (process.burst_time - 1) / quantum;
    }
    return interval_count;
}

} // namespace

RoundRobinResult simulate_round_robin(const std::vector<Process>& processes, Time quantum)
{
    if (quantum <= 0) {
        throw std::invalid_argument("Time quantum must be positive");
    }

    RoundRobinResult result;
    if (processes.empty()) {
        return result;
    }
    validate_processes(processes);

    std::vector<std::size_t> arrival_order(processes.size());
    std::iota(arrival_order.begin(), arrival_order.end(), std::size_t{0});
    std::stable_sort(arrival_order.begin(), arrival_order.end(),
                     [&processes](std::size_t left, std::size_t right) {
                         return processes[left].arrival_time < processes[right].arrival_time;
                     });

    const auto interval_count = checked_interval_count(processes, arrival_order, quantum);
    if (static_cast<std::uintmax_t>(interval_count) > result.timeline.max_size()) {
        throw std::length_error("Round Robin trace exceeds the maximum number of intervals");
    }
    result.timeline.reserve(static_cast<std::size_t>(interval_count));
    result.process_metrics.reserve(processes.size());

    std::vector<ProcessState> states;
    states.reserve(processes.size());
    for (const auto& process : processes) {
        states.push_back({process.burst_time});
    }

    std::queue<std::size_t> ready;
    auto next = arrival_order.cbegin();
    const auto enqueue_arrivals = [&](Time cutoff) {
        while (next != arrival_order.cend() && processes[*next].arrival_time <= cutoff) {
            ready.push(*next);
            ++next;
        }
    };

    Time current_time = 0;
    Time busy_time = 0;
    long double total_waiting_time = 0;
    long double total_turnaround_time = 0;

    while (next != arrival_order.cend() || !ready.empty()) {
        if (ready.empty()) {
            const Time next_arrival = processes[*next].arrival_time;
            if (next_arrival > current_time) {
                result.timeline.push_back({std::nullopt, current_time, next_arrival});
                current_time = next_arrival;
            }
            enqueue_arrivals(current_time);
        }

        const auto index = ready.front();
        ready.pop();
        const auto& process = processes[index];
        auto& state = states[index];
        if (state.remaining == process.burst_time) {
            state.first_start = current_time;
        }

        const Time duration = std::min(quantum, state.remaining);
        const Time slice_end = current_time + duration;
        result.timeline.push_back({process.pid, current_time, slice_end});
        current_time = slice_end;
        busy_time += duration;
        state.remaining -= duration;

        // Arrivals at the slice boundary join the queue ahead of the unfinished runner.
        enqueue_arrivals(current_time);
        if (state.remaining > 0) {
            ready.push(index);
            continue;
        }

        const Time turnaround_time = current_time - process.arrival_time;
        const Time waiting_time = turnaround_time - process.burst_time;
        const Time response_time = state.first_start - process.arrival_time;
        result.process_metrics.push_back({process, current_time, turnaround_time,
                                          waiting_time, response_time});
        total_waiting_time += waiting_time;
        total_turnaround_time += turnaround_time;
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
