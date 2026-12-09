#include "osflow/api.hpp"

#include <httplib.h>
#include <nlohmann/json.hpp>

#include <atomic>
#include <chrono>
#include <cmath>
#include <cstddef>
#include <cstdint>
#include <iostream>
#include <limits>
#include <stdexcept>
#include <string>
#include <thread>
#include <vector>

namespace {

using Json = nlohmann::json;
using namespace std::chrono_literals;

constexpr auto health_path = "/api/health";
constexpr auto scheduling_path = "/api/scheduling/run";
constexpr auto memory_path = "/api/memory/run";
constexpr auto paging_path = "/api/paging/run";
constexpr auto throwing_path = "/test/unexpected";
constexpr auto private_error_message = "private test exception detail";

void check(bool condition, const std::string& message)
{
    if (!condition) {
        throw std::runtime_error(message);
    }
}

void check_near(const Json& actual, double expected, const std::string& label)
{
    check(actual.is_number() && std::abs(actual.get<double>() - expected) < 1e-10,
          label + " had an unexpected value");
}

class LoopbackServer {
public:
    LoopbackServer()
    {
        osflow::configure_api(server_);
        server_.Get(throwing_path, [](const httplib::Request&, httplib::Response&) {
            throw std::runtime_error(private_error_message);
        });
        port_ = server_.bind_to_any_port("127.0.0.1");
        check(port_ > 0, "Could not bind the test API to loopback");
        worker_ = std::thread([this] {
            server_.listen_after_bind();
            finished_ = true;
        });

        const auto deadline = std::chrono::steady_clock::now() + 5s;
        while (!server_.is_running() && !finished_ &&
               std::chrono::steady_clock::now() < deadline) {
            std::this_thread::sleep_for(5ms);
        }
        if (!server_.is_running()) {
            stop();
            throw std::runtime_error("The test API did not start");
        }
    }

    ~LoopbackServer() { stop(); }

    int port() const { return port_; }

private:
    void stop()
    {
        server_.stop();
        if (worker_.joinable()) {
            worker_.join();
        }
    }

    httplib::Server server_;
    std::atomic<bool> finished_{false};
    std::thread worker_;
    int port_ = 0;
};

Json expect_json(const httplib::Result& result, int expected_status)
{
    check(static_cast<bool>(result),
          "HTTP transport failed: " + std::string(httplib::to_string(result.error())));
    check(result->status == expected_status,
          "Expected HTTP " + std::to_string(expected_status) + ", got " +
              std::to_string(result->status) + ": " + result->body.substr(0, 300));
    check(result->get_header_value("Content-Type").find("application/json") == 0,
          "Response did not have a JSON content type");
    auto json = Json::parse(result->body);
    check(json.is_object(), "Expected a JSON object");
    return json;
}

Json post(httplib::Client& client, const char* path, const Json& request)
{
    return expect_json(client.Post(path, request.dump(), "application/json"), 200);
}

void expect_error(const httplib::Result& result, int status, const char* code)
{
    const auto json = expect_json(result, status);
    const auto& error = json.at("error");
    check(error.at("code") == code, "Unexpected error code: " + error.dump());
    check(!error.at("message").get<std::string>().empty(), "Missing error message");
    const auto& details = error.at("details");
    check(details.is_array(), "Error details must be an array");
    for (const auto& detail : details) {
        check(!detail.at("field").get<std::string>().empty(), "Missing validation field");
        check(!detail.at("message").get<std::string>().empty(), "Missing validation message");
    }
}

void expect_invalid(httplib::Client& client, const char* path, const Json& request)
{
    expect_error(client.Post(path, request.dump(), "application/json"), 400, "INVALID_INPUT");
}

Json process(const std::string& pid, int arrival, int burst, int priority)
{
    return {{"pid", pid}, {"arrival", arrival}, {"burst", burst}, {"priority", priority}};
}

Json interval(Json pid, int start, int end)
{
    return {{"pid", pid}, {"start_time", start}, {"end_time", end}, {"idle", pid.is_null()}};
}

void test_health(httplib::Client& client)
{
    const auto health = expect_json(client.Get(health_path), 200);
    check(health == Json{{"status", "ok"}, {"application", "OSFlow"}, {"api_version", "1.0"}},
          "Unexpected health response");
    check(expect_json(client.Get(health_path), 200) == health,
          "Health response changed on a repeated request");
}

void test_scheduling(httplib::Client& client)
{
    const Json request{{"algorithm", "fcfs"},
                       {"processes", Json::array({process("P1", 1, 4, 2), process("P2", 2, 2, 1)})}};
    const auto result = post(client, scheduling_path, request);
    check(result.at("algorithm") == "fcfs", "FCFS algorithm identifier was lost");
    check(result.at("timeline") ==
              Json::array({interval(nullptr, 0, 1), interval("P1", 1, 5), interval("P2", 5, 7)}),
          "FCFS timeline did not match the acceptance trace");
    const auto& metrics = result.at("processes");
    check(metrics.size() == 2, "FCFS returned the wrong process count");
    check(metrics.at(0) ==
              Json{{"pid", "P1"}, {"arrival", 1}, {"burst", 4}, {"priority", 2},
                   {"completion_time", 5}, {"turnaround_time", 4},
                   {"waiting_time", 0}, {"response_time", 0}},
          "P1 FCFS metrics differed from the backend acceptance case");
    check(metrics.at(1) ==
              Json{{"pid", "P2"}, {"arrival", 2}, {"burst", 2}, {"priority", 1},
                   {"completion_time", 7}, {"turnaround_time", 5},
                   {"waiting_time", 3}, {"response_time", 3}},
          "P2 FCFS metrics differed from the backend acceptance case");
    const auto& summary = result.at("summary");
    check(summary.at("cpu_busy_time") == 6 && summary.at("cpu_idle_time") == 1 &&
              summary.at("total_elapsed_time") == 7,
          "FCFS elapsed, busy, or idle time was incorrect");
    check(metrics.at(1).at("completion_time").is_number_integer(),
          "Completion time must be serialized as an integer");
    check_near(summary.at("average_waiting_time"), 1.5, "Average waiting time");
    check_near(summary.at("average_turnaround_time"), 4.5, "Average turnaround time");
    check_near(summary.at("average_response_time"), 1.5, "Average response time");
    check_near(summary.at("throughput"), 2.0 / 7.0, "Throughput");
    check_near(summary.at("cpu_utilization"), 600.0 / 7.0, "CPU utilization");
    check(expect_json(client.Post(scheduling_path, request.dump(), "application/json; charset=utf-8"),
                      200) == result,
          "Repeated scheduling request was not deterministic");

    Json alternatives{
        {"processes", Json::array({process("P1", 0, 4, 3), process("P2", 0, 1, 2),
                                   process("P3", 0, 2, 1)})}
    };
    alternatives["algorithm"] = "sjf";
    const auto sjf = post(client, scheduling_path, alternatives);
    check(sjf.at("algorithm") == "sjf" &&
              sjf.at("timeline") == Json::array({interval("P2", 0, 1), interval("P3", 1, 3),
                                                 interval("P1", 3, 7)}),
          "SJF did not return the expected shortest-job trace");

    alternatives["algorithm"] = "priority";
    const auto priority = post(client, scheduling_path, alternatives);
    check(priority.at("algorithm") == "priority" &&
              priority.at("timeline") == Json::array({interval("P3", 0, 2), interval("P2", 2, 3),
                                                      interval("P1", 3, 7)}),
          "Priority did not return the expected priority trace");

    alternatives["algorithm"] = "rr";
    alternatives["quantum"] = 2;
    const auto rr = post(client, scheduling_path, alternatives);
    check(rr.at("algorithm") == "rr" &&
              rr.at("timeline") == Json::array({interval("P1", 0, 2), interval("P2", 2, 3),
                                                interval("P3", 3, 5), interval("P1", 5, 7)}),
          "Round Robin did not return the expected quantum trace");
}

Json block(const std::string& id, int size)
{
    return {{"id", id}, {"size", size}};
}

Json block_state(const std::string& id, int size, Json occupant)
{
    return {{"id", id}, {"size", size}, {"pid", occupant}};
}

Json memory_request(const std::string& pid, int size)
{
    return {{"pid", pid}, {"size", size}};
}

void test_memory(httplib::Client& client)
{
    Json request{{"algorithm", "worst_fit"},
                 {"blocks", Json::array({block("B1", 100), block("B2", 60)})},
                 {"requests", Json::array({memory_request("P1", 55), memory_request("P2", 90)})}};
    const auto occupied = Json::array({block_state("B1", 100, "P1"), block_state("B2", 60, nullptr)});
    const auto expected_worst_trace = Json::array(
        {{{"step_number", 1}, {"pid", "P1"}, {"requested_size", 55}, {"success", true},
          {"assigned_block", block("B1", 100)}, {"failure_reason", nullptr},
          {"internal_fragmentation", 45}, {"blocks", occupied}},
         {{"step_number", 2}, {"pid", "P2"}, {"requested_size", 90}, {"success", false},
          {"assigned_block", nullptr}, {"failure_reason", "insufficient_partition_capacity"},
          {"internal_fragmentation", 0}, {"blocks", occupied}}});

    const auto worst = post(client, memory_path, request);
    check(worst.at("algorithm") == "worst_fit", "Worst Fit algorithm identifier was lost");
    check(worst.at("trace") == expected_worst_trace && worst.at("final_blocks") == occupied,
          "Worst Fit allocation decisions or per-step occupancy were incorrect");
    const auto& summary = worst.at("summary");
    check(summary.at("total_memory_capacity") == 160 && summary.at("allocated_block_count") == 1 &&
              summary.at("free_block_count") == 1 && summary.at("total_allocated_capacity") == 100 &&
              summary.at("total_placed_memory") == 55 && summary.at("total_free_capacity") == 60 &&
              summary.at("total_internal_fragmentation") == 45 &&
              summary.at("successful_request_count") == 1 &&
              summary.at("failed_request_count") == 1,
          "Worst Fit summary did not match the backend acceptance case");
    check_near(summary.at("average_internal_fragmentation"), 45.0, "Average fragmentation");
    check_near(summary.at("user_data_utilization"), 55.0 / 160.0, "User-data utilization");
    check_near(summary.at("reserved_partition_utilization"), 100.0 / 160.0,
               "Reserved-partition utilization");
    check(post(client, memory_path, request) == worst, "Repeated memory request was not deterministic");

    request["algorithm"] = "first_fit";
    const auto first = post(client, memory_path, request);
    check(first.at("algorithm") == "first_fit" && first.at("trace") == expected_worst_trace &&
              first.at("summary") == summary,
          "First Fit changed for the shared acceptance input");

    request["algorithm"] = "best_fit";
    const auto best = post(client, memory_path, request);
    const auto& steps = best.at("trace");
    check(best.at("algorithm") == "best_fit" && steps.size() == 2 &&
              steps.at(0).at("assigned_block") == block("B2", 60) &&
              steps.at(0).at("blocks") ==
                  Json::array({block_state("B1", 100, nullptr), block_state("B2", 60, "P1")}) &&
              steps.at(1).at("assigned_block") == block("B1", 100) &&
              steps.at(1).at("blocks") ==
                  Json::array({block_state("B1", 100, "P2"), block_state("B2", 60, "P1")}) &&
              best.at("final_blocks") == steps.at(1).at("blocks") &&
              best.at("summary").at("total_internal_fragmentation") == 15 &&
              best.at("summary").at("failed_request_count") == 0,
          "Best Fit did not allocate both requests to the expected partitions");

    request["requests"].push_back(memory_request("P3", 1));
    const auto exhausted = post(client, memory_path, request);
    check(exhausted.at("trace").at(2).at("failure_reason") == "no_free_partitions" &&
              exhausted.at("trace").at(2).at("blocks") == best.at("final_blocks"),
          "Exhausted partitions did not produce the expected failure");
}

Json paging_step(int step, int page, bool hit, Json frames, Json victim, Json slot,
                 int hits, int faults)
{
    return {{"step_number", step}, {"requested_page", page}, {"hit", hit}, {"frames", frames},
            {"evicted_page", victim}, {"affected_frame", slot}, {"cumulative_hits", hits},
            {"cumulative_faults", faults}};
}

void test_paging(httplib::Client& client)
{
    const auto references = Json::array({1, 2, 1, 3, 1});
    const auto initial_trace = Json::array({
        paging_step(1, 1, false, Json::array({1, nullptr}), nullptr, 0, 0, 1),
        paging_step(2, 2, false, Json::array({1, 2}), nullptr, 1, 0, 2),
        paging_step(3, 1, true, Json::array({1, 2}), nullptr, nullptr, 1, 2)
    });
    for (const std::string algorithm : {"fifo", "lru", "optimal"}) {
        const bool fifo = algorithm == "fifo";
        const Json request{{"algorithm", algorithm}, {"frame_count", 2}, {"references", references}};
        const auto result = post(client, paging_path, request);
        auto expected = initial_trace;
        if (fifo) {
            expected.push_back(paging_step(4, 3, false, Json::array({3, 2}), 1, 0, 1, 3));
            expected.push_back(paging_step(5, 1, false, Json::array({3, 1}), 2, 1, 1, 4));
        } else {
            expected.push_back(paging_step(4, 3, false, Json::array({1, 3}), 2, 1, 1, 3));
            expected.push_back(paging_step(5, 1, true, Json::array({1, 3}), nullptr, nullptr, 2, 3));
        }
        check(result.at("algorithm") == algorithm && result.at("frame_count") == 2 &&
                  result.at("references") == references && result.at("trace") == expected &&
                  result.at("final_frames") == expected.back().at("frames"),
              algorithm + " paging trace differed from the backend acceptance case");
        const auto& summary = result.at("summary");
        check(summary.at("total_references") == 5 &&
                  summary.at("total_hits") == (fifo ? 1 : 2) &&
                  summary.at("total_faults") == (fifo ? 4 : 3),
              algorithm + " totals were incorrect");
        check_near(summary.at("hit_ratio"), fifo ? 0.2 : 0.4, "Page hit ratio");
        check_near(summary.at("fault_ratio"), fifo ? 0.8 : 0.6, "Page fault ratio");
        check(post(client, paging_path, request) == result, "Repeated paging request was not deterministic");
    }
}

void test_scheduling_validation(httplib::Client& client)
{
    const auto processes = Json::array({process("P1", 0, 3, 2)});
    const Json valid{{"algorithm", "fcfs"}, {"processes", processes}};
    expect_invalid(client, scheduling_path, {{"algorithm", "unknown"}, {"processes", processes}});
    expect_invalid(client, scheduling_path, {{"algorithm", "fcfs"}});
    expect_invalid(client, scheduling_path, {{"algorithm", "fcfs"}, {"processes", Json::array()}});
    expect_invalid(client, scheduling_path, {{"algorithm", "fcfs"}, {"processes", "P1"}});
    expect_invalid(client, scheduling_path,
                   {{"algorithm", "fcfs"}, {"processes", Json::array({processes.at(0), processes.at(0)})}});

    for (const char* field : {"arrival", "burst", "priority"}) {
        auto missing = valid;
        missing["processes"][0].erase(field);
        expect_invalid(client, scheduling_path, missing);
        auto fractional = valid;
        fractional["processes"][0][field] = 1.5;
        expect_invalid(client, scheduling_path, fractional);
    }
    auto invalid = valid;
    invalid["processes"][0]["arrival"] = -1;
    expect_invalid(client, scheduling_path, invalid);
    invalid = valid;
    invalid["processes"][0]["burst"] = 0;
    expect_invalid(client, scheduling_path, invalid);
    invalid["processes"][0]["burst"] = -2;
    expect_invalid(client, scheduling_path, invalid);
    invalid = valid;
    invalid["processes"][0]["pid"] = " \t";
    expect_invalid(client, scheduling_path, invalid);
    invalid = valid;
    invalid["processes"][0]["priority"] = std::numeric_limits<std::uint64_t>::max();
    expect_invalid(client, scheduling_path, invalid);
    invalid = valid;
    invalid["processes"][0]["arrival"] = std::numeric_limits<std::int64_t>::max();
    expect_invalid(client, scheduling_path, invalid);

    invalid = valid;
    invalid["algorithm"] = "rr";
    expect_invalid(client, scheduling_path, invalid);
    invalid["quantum"] = 0;
    expect_invalid(client, scheduling_path, invalid);
    invalid["quantum"] = -1;
    expect_invalid(client, scheduling_path, invalid);
    invalid["quantum"] = "2";
    expect_invalid(client, scheduling_path, invalid);
    invalid["quantum"] = 1;
    invalid["processes"][0]["burst"] = 50001;
    expect_invalid(client, scheduling_path, invalid);

    invalid = valid;
    for (int i = 2; i <= 1001; ++i) {
        invalid["processes"].push_back(process("P" + std::to_string(i), 0, 1, 0));
    }
    expect_invalid(client, scheduling_path, invalid);
}

void test_memory_validation(httplib::Client& client)
{
    const Json valid{{"algorithm", "first_fit"},
                     {"blocks", Json::array({block("B1", 100)})},
                     {"requests", Json::array({memory_request("P1", 55)})}};
    auto invalid = valid;
    invalid["algorithm"] = "unknown";
    expect_invalid(client, memory_path, invalid);
    invalid = valid;
    invalid.erase("requests");
    expect_invalid(client, memory_path, invalid);

    for (const char* field : {"blocks", "requests"}) {
        invalid = valid;
        invalid[field] = Json::array();
        expect_invalid(client, memory_path, invalid);
        invalid = valid;
        invalid[field].push_back(valid[field].at(0));
        expect_invalid(client, memory_path, invalid);
        for (const auto& size : Json::array({0, -1, "10"})) {
            invalid = valid;
            invalid[field][0]["size"] = size;
            expect_invalid(client, memory_path, invalid);
        }
    }

    invalid = valid;
    invalid["blocks"][0]["size"] = std::numeric_limits<std::int64_t>::max();
    invalid["blocks"].push_back(block("B2", 1));
    expect_invalid(client, memory_path, invalid);
    invalid = valid;
    for (int i = 2; i <= 129; ++i) {
        invalid["blocks"].push_back(block("B" + std::to_string(i), 10));
    }
    expect_invalid(client, memory_path, invalid);
    invalid = valid;
    for (int i = 2; i <= 513; ++i) {
        invalid["requests"].push_back(memory_request("P" + std::to_string(i), 1));
    }
    expect_invalid(client, memory_path, invalid);
}

void test_paging_validation(httplib::Client& client)
{
    const Json valid{{"algorithm", "fifo"}, {"frame_count", 2}, {"references", Json::array({0, 1})}};
    auto invalid = valid;
    invalid["algorithm"] = "unknown";
    expect_invalid(client, paging_path, invalid);
    invalid = valid;
    invalid.erase("references");
    expect_invalid(client, paging_path, invalid);
    for (const auto& frame_count : Json::array({0, -1, 1.25, "2", 129})) {
        invalid = valid;
        invalid["frame_count"] = frame_count;
        expect_invalid(client, paging_path, invalid);
    }
    for (const auto& references : Json::array({Json::array(), Json::array({-1}),
                                               Json::array({0.25}), Json::array({"2"})})) {
        invalid = valid;
        invalid["references"] = references;
        expect_invalid(client, paging_path, invalid);
    }

    invalid = valid;
    invalid["references"] = Json::array({std::numeric_limits<std::uint64_t>::max()});
    expect_invalid(client, paging_path, invalid);
    invalid = valid;
    invalid["references"] = std::vector<int>(5001, 0);
    expect_invalid(client, paging_path, invalid);
    invalid["frame_count"] = 128;
    invalid["references"] = std::vector<int>(2000, 0);
    expect_invalid(client, paging_path, invalid);
    check(post(client, paging_path, valid).at("final_frames") == Json::array({0, 1}),
          "Zero must remain a valid page ID");
}

void test_http_errors(httplib::Client& client)
{
    expect_invalid(client, scheduling_path, Json::array());
    expect_error(client.Post(scheduling_path, "{\"algorithm\":", "application/json"), 400,
                 "INVALID_JSON");
    const auto deep_json = std::string("{\"nested\":") + std::string(80, '[') + "0" +
                           std::string(80, ']') + "}";
    expect_error(client.Post(paging_path, deep_json, "application/json"), 400, "INVALID_INPUT");
    expect_error(client.Post(paging_path, "{}", "text/plain"), 415, "UNSUPPORTED_MEDIA_TYPE");
    expect_error(client.Get("/api/unknown"), 404, "NOT_FOUND");

    const auto wrong_method = client.Get(scheduling_path);
    expect_error(wrong_method, 405, "METHOD_NOT_ALLOWED");
    check(wrong_method->get_header_value("Allow") == "POST", "Incorrect Allow header");
    expect_error(client.Post(health_path, "{}", "application/json"), 405, "METHOD_NOT_ALLOWED");

    const std::string oversized_body(1024 * 1024 + 1, ' ');
    const httplib::Headers headers{{"Expect", "100-continue"}};
    expect_error(client.Post(scheduling_path, headers, oversized_body, "application/json"), 413,
                 "PAYLOAD_TOO_LARGE");
    const auto unexpected = client.Get(throwing_path);
    expect_error(unexpected, 500, "INTERNAL_ERROR");
    check(unexpected->body.find(private_error_message) == std::string::npos,
          "The API exposed internal exception details");
    check(expect_json(client.Get(health_path), 200).at("status") == "ok",
          "The API became unavailable after rejecting requests");
}

} // namespace

int main()
{
    try {
        LoopbackServer server;
        httplib::Client client("127.0.0.1", server.port());
        client.set_connection_timeout(2, 0);
        client.set_read_timeout(3, 0);
        client.set_write_timeout(3, 0);

        test_health(client);
        test_scheduling(client);
        test_memory(client);
        test_paging(client);
        test_scheduling_validation(client);
        test_memory_validation(client);
        test_paging_validation(client);
        test_http_errors(client);
    } catch (const std::exception& error) {
        std::cerr << "API integration test failed: " << error.what() << '\n';
        return 1;
    }

    return 0;
}
