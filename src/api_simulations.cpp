#include "api_validation.hpp"

#include "osflow/best_fit.hpp"
#include "osflow/fcfs.hpp"
#include "osflow/fifo.hpp"
#include "osflow/first_fit.hpp"
#include "osflow/lru.hpp"
#include "osflow/optimal.hpp"
#include "osflow/priority.hpp"
#include "osflow/round_robin.hpp"
#include "osflow/sjf.hpp"
#include "osflow/worst_fit.hpp"

#include <algorithm>
#include <cstddef>
#include <cstdint>
#include <limits>
#include <optional>
#include <stdexcept>
#include <string>
#include <unordered_set>
#include <utility>
#include <vector>

namespace osflow::api_detail {
namespace {

constexpr auto max_integer = std::numeric_limits<std::int64_t>::max();
constexpr std::size_t max_processes = 1000;
constexpr Time max_rr_slices = 50'000;
constexpr std::size_t max_blocks = 128;
constexpr std::size_t max_requests = 512;
constexpr std::int64_t max_frames = 128;
constexpr std::size_t max_references = 5000;
constexpr std::size_t max_paging_trace_slots = 250'000;

std::string item_path(const char* array_name, std::size_t index)
{
    return std::string(array_name) + "[" + std::to_string(index) + "]";
}

std::string unique_id(const Json& item, const char* key, const std::string& path,
                      std::unordered_set<std::string>& ids)
{
    const auto field = path + "." + key;
    const auto id = read_string(required(item, key, path), field);
    if (!ids.insert(id).second) {
        throw InputError(field, "Expected a unique identifier.");
    }
    return id;
}

std::int64_t item_integer(const Json& item, const char* key, const std::string& path,
                          std::int64_t lower, std::int64_t upper)
{
    return read_integer(required(item, key, path), path + "." + key, lower, upper);
}

template <typename T>
Json nullable(const std::optional<T>& value)
{
    return value ? Json(*value) : Json(nullptr);
}

std::vector<Process> read_processes(const Json& input)
{
    const auto& list = array_field(input, "processes", 1, max_processes);
    std::vector<Process> processes;
    processes.reserve(list.size());
    std::unordered_set<std::string> ids;

    for (std::size_t index = 0; index < list.size(); ++index) {
        const auto& item = list[index];
        const auto path = item_path("processes", index);
        processes.push_back({
            unique_id(item, "pid", path, ids),
            item_integer(item, "arrival", path, 0, max_integer),
            item_integer(item, "burst", path, 1, max_integer),
            static_cast<int>(item_integer(item, "priority", path,
                                         std::numeric_limits<int>::min(),
                                         std::numeric_limits<int>::max())),
        });
    }
    return processes;
}

void check_rr_slice_count(const std::vector<Process>& processes, Time quantum)
{
    Time slices_remaining = max_rr_slices;
    for (const auto& process : processes) {
        const auto slices = 1 + (process.burst_time - 1) / quantum;
        if (slices > slices_remaining) {
            throw InputError("quantum", "Round Robin is limited to 50,000 execution slices.");
        }
        slices_remaining -= slices;
    }
}

template <typename Result>
Json scheduling_response(const std::string& algorithm, const Result& result)
{
    Json timeline = Json::array();
    Time cpu_busy_time = 0;
    Time cpu_idle_time = 0;
    for (const auto& interval : result.timeline) {
        const bool idle = !interval.pid.has_value();
        const auto duration = interval.end_time - interval.start_time;
        if (idle) {
            cpu_idle_time += duration;
        } else {
            cpu_busy_time += duration;
        }

        timeline.push_back({
            {"pid", nullable(interval.pid)},
            {"start_time", interval.start_time},
            {"end_time", interval.end_time},
            {"idle", idle},
        });
    }

    Json processes = Json::array();
    long double total_response_time = 0;
    for (const auto& metrics : result.process_metrics) {
        const auto& process = metrics.process;
        total_response_time += metrics.response_time;
        processes.push_back({
            {"pid", process.pid},
            {"arrival", process.arrival_time},
            {"burst", process.burst_time},
            {"priority", process.priority},
            {"completion_time", metrics.completion_time},
            {"turnaround_time", metrics.turnaround_time},
            {"waiting_time", metrics.waiting_time},
            {"response_time", metrics.response_time},
        });
    }

    const auto total_elapsed_time = result.timeline.empty() ? 0 : result.timeline.back().end_time;
    const auto average_response_time = result.process_metrics.empty() ? 0.0 :
        static_cast<double>(total_response_time / result.process_metrics.size());
    return {
        {"algorithm", algorithm},
        {"timeline", std::move(timeline)},
        {"processes", std::move(processes)},
        {"summary", {
            {"average_waiting_time", result.average_waiting_time},
            {"average_turnaround_time", result.average_turnaround_time},
            {"average_response_time", average_response_time},
            {"cpu_utilization", result.cpu_utilization},
            {"throughput", result.throughput},
            {"cpu_busy_time", cpu_busy_time},
            {"cpu_idle_time", cpu_idle_time},
            {"total_elapsed_time", total_elapsed_time},
        }},
    };
}

std::vector<MemoryBlock> read_blocks(const Json& input)
{
    const auto& list = array_field(input, "blocks", 1, max_blocks);
    std::vector<MemoryBlock> blocks;
    blocks.reserve(list.size());
    std::unordered_set<std::string> ids;

    for (std::size_t index = 0; index < list.size(); ++index) {
        const auto& item = list[index];
        const auto path = item_path("blocks", index);
        blocks.push_back({unique_id(item, "id", path, ids),
                          item_integer(item, "size", path, 1, max_integer)});
    }
    return blocks;
}

std::vector<MemoryRequest> read_requests(const Json& input)
{
    const auto& list = array_field(input, "requests", 1, max_requests);
    std::vector<MemoryRequest> requests;
    requests.reserve(list.size());
    std::unordered_set<std::string> ids;

    for (std::size_t index = 0; index < list.size(); ++index) {
        const auto& item = list[index];
        const auto path = item_path("requests", index);
        requests.push_back({unique_id(item, "pid", path, ids),
                            item_integer(item, "size", path, 1, max_integer)});
    }
    return requests;
}

Json block_states(const std::vector<MemoryBlockState>& blocks)
{
    Json states = Json::array();
    for (const auto& block : blocks) {
        states.push_back({
            {"id", block.block.id},
            {"size", block.block.capacity},
            {"pid", nullable(block.process_id)},
        });
    }
    return states;
}

const char* failure_reason_text(AllocationFailureReason reason)
{
    return reason == AllocationFailureReason::no_free_partitions ?
        "no_free_partitions" : "insufficient_partition_capacity";
}

Json memory_response(const std::string& algorithm, const FirstFitResult& result,
                     const WorstFitResult* worst_fit = nullptr)
{
    auto final_blocks = block_states(result.final_blocks);
    auto current_blocks = final_blocks;
    for (auto& state : current_blocks) {
        state["pid"] = nullptr;
    }

    // Replay only the assignments already chosen by the core to obtain step snapshots.
    std::size_t free_blocks = result.final_blocks.size();
    Json trace = Json::array();
    for (std::size_t index = 0; index < result.trace.size(); ++index) {
        const auto& step = result.trace[index];
        Json assigned_block = nullptr;
        Json failure_reason = nullptr;
        if (step.assigned_block) {
            const auto& assignment = *step.assigned_block;
            const auto match = std::find_if(result.final_blocks.cbegin(), result.final_blocks.cend(),
                [&assignment](const MemoryBlockState& state) {
                    return state.block.id == assignment.id;
                });
            if (match == result.final_blocks.cend()) {
                throw std::logic_error("Allocation trace refers to an unknown block");
            }
            const auto slot = static_cast<std::size_t>(match - result.final_blocks.cbegin());
            current_blocks[slot]["pid"] = step.request.process_id;
            --free_blocks;
            assigned_block = {{"id", assignment.id}, {"size", assignment.capacity}};
        } else {
            const auto reason = worst_fit ? worst_fit->failure_reasons.at(index).value() :
                free_blocks == 0 ? AllocationFailureReason::no_free_partitions :
                    AllocationFailureReason::insufficient_partition_capacity;
            failure_reason = failure_reason_text(reason);
        }

        trace.push_back({
            {"step_number", index + 1},
            {"pid", step.request.process_id},
            {"requested_size", step.request.requested_size},
            {"success", step.succeeded()},
            {"assigned_block", assigned_block},
            {"failure_reason", failure_reason},
            {"internal_fragmentation", step.internal_fragmentation},
            {"blocks", current_blocks},
        });
    }

    auto average_internal_fragmentation = 0.0;
    auto user_data_utilization = 0.0;
    auto reserved_partition_utilization = 0.0;
    if (worst_fit) {
        average_internal_fragmentation = worst_fit->average_internal_fragmentation;
        user_data_utilization = worst_fit->user_data_utilization;
        reserved_partition_utilization = worst_fit->reserved_partition_utilization;
    } else {
        if (result.successful_request_count > 0) {
            average_internal_fragmentation = static_cast<double>(result.total_internal_fragmentation) /
                static_cast<double>(result.successful_request_count);
        }
        const auto total_capacity = static_cast<double>(result.total_memory_capacity);
        user_data_utilization = static_cast<double>(result.total_placed_memory) / total_capacity;
        reserved_partition_utilization = static_cast<double>(result.total_allocated_capacity) / total_capacity;
    }

    return {
        {"algorithm", algorithm},
        {"trace", std::move(trace)},
        {"final_blocks", std::move(final_blocks)},
        {"summary", {
            {"total_memory_capacity", result.total_memory_capacity},
            {"allocated_block_count", result.allocated_block_count},
            {"free_block_count", result.free_block_count},
            {"total_allocated_capacity", result.total_allocated_capacity},
            {"total_placed_memory", result.total_placed_memory},
            {"total_internal_fragmentation", result.total_internal_fragmentation},
            {"total_free_capacity", result.total_free_capacity},
            {"successful_request_count", result.successful_request_count},
            {"failed_request_count", result.failed_request_count},
            {"average_internal_fragmentation", average_internal_fragmentation},
            {"user_data_utilization", user_data_utilization},
            {"reserved_partition_utilization", reserved_partition_utilization},
        }},
    };
}

Json frame_slots(const PageFrames& frames)
{
    Json slots = Json::array();
    for (const auto& frame : frames) {
        slots.push_back(nullable(frame));
    }
    return slots;
}

Json paging_response(const std::string& algorithm, std::int64_t frame_count,
                     const std::vector<PageId>& references, const PageReplacementResult& result)
{
    Json trace = Json::array();
    for (const auto& step : result.trace) {
        trace.push_back({
            {"step_number", step.step_number},
            {"requested_page", step.requested_page},
            {"hit", step.hit},
            {"frames", frame_slots(step.frames)},
            {"evicted_page", nullable(step.evicted_page)},
            {"affected_frame", nullable(step.affected_frame)},
            {"cumulative_hits", step.cumulative_hits},
            {"cumulative_faults", step.cumulative_faults},
        });
    }

    return {
        {"algorithm", algorithm},
        {"frame_count", frame_count},
        {"references", references},
        {"trace", std::move(trace)},
        {"final_frames", frame_slots(result.final_frames)},
        {"summary", {
            {"total_references", result.total_references},
            {"total_hits", result.total_hits},
            {"total_faults", result.total_faults},
            {"hit_ratio", result.hit_ratio},
            {"fault_ratio", result.fault_ratio},
        }},
    };
}

} // namespace

Json run_scheduling(const Json& input)
{
    const auto algorithm = read_string(required(input, "algorithm"), "algorithm");
    if (algorithm != "fcfs" && algorithm != "sjf" && algorithm != "rr" && algorithm != "priority") {
        throw InputError("algorithm", "Expected fcfs, sjf, rr, or priority.");
    }

    const auto processes = read_processes(input);
    if (algorithm == "fcfs") {
        return scheduling_response(algorithm, simulate_fcfs(processes));
    }
    if (algorithm == "sjf") {
        return scheduling_response(algorithm, simulate_sjf(processes));
    }
    if (algorithm == "priority") {
        return scheduling_response(algorithm, simulate_priority(processes));
    }

    const auto quantum = read_integer(required(input, "quantum"), "quantum", 1, max_integer);
    check_rr_slice_count(processes, quantum);
    return scheduling_response(algorithm, simulate_round_robin(processes, quantum));
}

Json run_memory(const Json& input)
{
    const auto algorithm = read_string(required(input, "algorithm"), "algorithm");
    if (algorithm != "first_fit" && algorithm != "best_fit" && algorithm != "worst_fit") {
        throw InputError("algorithm", "Expected first_fit, best_fit, or worst_fit.");
    }

    const auto blocks = read_blocks(input);
    const auto requests = read_requests(input);
    if (algorithm == "first_fit") {
        return memory_response(algorithm, simulate_first_fit(blocks, requests));
    }
    if (algorithm == "best_fit") {
        return memory_response(algorithm, simulate_best_fit(blocks, requests));
    }
    const auto result = simulate_worst_fit(blocks, requests);
    return memory_response(algorithm, result, &result);
}

Json run_paging(const Json& input)
{
    const auto algorithm = read_string(required(input, "algorithm"), "algorithm");
    if (algorithm != "fifo" && algorithm != "lru" && algorithm != "optimal") {
        throw InputError("algorithm", "Expected fifo, lru, or optimal.");
    }

    const auto frame_count = read_integer(required(input, "frame_count"), "frame_count", 1, max_frames);
    const auto& list = array_field(input, "references", 1, max_references);
    if (list.size() > max_paging_trace_slots / static_cast<std::size_t>(frame_count)) {
        throw InputError("references", "References and frame count may produce at most 250,000 frame slots.");
    }

    std::vector<PageId> references;
    references.reserve(list.size());
    for (std::size_t index = 0; index < list.size(); ++index) {
        references.push_back(read_integer(list[index], item_path("references", index), 0, max_integer));
    }

    if (algorithm == "fifo") {
        return paging_response(algorithm, frame_count, references, simulate_fifo(references, frame_count));
    }
    if (algorithm == "lru") {
        return paging_response(algorithm, frame_count, references, simulate_lru(references, frame_count));
    }
    return paging_response(algorithm, frame_count, references, simulate_optimal(references, frame_count));
}

} // namespace osflow::api_detail
