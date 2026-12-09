#pragma once

#include <cstdint>
#include <optional>
#include <string>

namespace osflow {

using Time = std::int64_t;

struct Process {
    std::string pid;
    Time arrival_time = 0;
    Time burst_time = 0;
    int priority = 0;
};

struct ExecutionInterval {
    // A missing PID represents CPU idle time. Intervals are half-open [start, end).
    std::optional<std::string> pid;
    Time start_time;
    Time end_time;
};

struct ProcessMetrics {
    Process process;
    Time completion_time;
    Time turnaround_time;
    Time waiting_time;
    Time response_time;
};

} // namespace osflow
