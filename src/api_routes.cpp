#include "osflow/api.hpp"

#include "api_validation.hpp"

#include <httplib.h>

#include <algorithm>
#include <cctype>
#include <exception>
#include <string>

namespace osflow {
namespace {

using api_detail::InputError;
using api_detail::Json;
using Simulation = Json (*)(const Json&);
constexpr std::size_t body_limit = 1024 * 1024;
constexpr int nesting_limit = 64;
constexpr const char* json_type = "application/json";
constexpr const char* health_path = "/api/health";
constexpr const char* scheduling_path = "/api/scheduling/run";
constexpr const char* memory_path = "/api/memory/run";
constexpr const char* paging_path = "/api/paging/run";

void send_json(httplib::Response& response, int status, const Json& body)
{
    response.status = status;
    response.set_content(body.dump(), json_type);
}

void send_error(httplib::Response& response, int status, const char* code,
                const std::string& message, const std::string& field = {})
{
    auto details = Json::array();
    if (!field.empty()) {
        details.push_back({{"field", field}, {"message", message}});
    }
    send_json(response, status, {{"error", {{"code", code}, {"message", message},
                                          {"details", details}}}});
}

bool has_json_content_type(const httplib::Request& request)
{
    auto type = request.get_header_value("Content-Type");
    type = type.substr(0, type.find(';'));
    const auto first = type.find_first_not_of(" \t");
    if (first == std::string::npos) {
        return false;
    }
    type = type.substr(first, type.find_last_not_of(" \t") - first + 1);
    std::transform(type.begin(), type.end(), type.begin(), [](unsigned char character) {
        return static_cast<char>(std::tolower(character));
    });
    return type == json_type;
}

void handle_simulation(const httplib::Request& request, httplib::Response& response,
                       Simulation simulate)
{
    if (request.body.size() > body_limit) {
        send_error(response, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds 1 MiB.", "body");
        return;
    }
    if (!has_json_content_type(request)) {
        send_error(response, 415, "UNSUPPORTED_MEDIA_TYPE", "Expected application/json.",
                   "content_type");
        return;
    }

    try {
        const auto input = Json::parse(request.body, [](int depth, Json::parse_event_t, Json&) {
            if (depth > nesting_limit) {
                throw InputError("body", "JSON nesting exceeds 64 levels.");
            }
            return true;
        });
        if (!input.is_object()) {
            throw InputError("body", "Expected a JSON object.");
        }
        send_json(response, 200, simulate(input));
    } catch (const InputError& error) {
        send_error(response, 400, "INVALID_INPUT", error.what(), error.field);
    } catch (const Json::parse_error&) {
        send_error(response, 400, "INVALID_JSON", "Request body contains malformed JSON.", "body");
    } catch (const Json::out_of_range&) {
        send_error(response, 400, "INVALID_INPUT", "JSON value is out of range.", "body");
    } catch (const std::overflow_error&) {
        send_error(response, 400, "INVALID_INPUT", "Simulation values exceed the supported range.", "body");
    } catch (const std::length_error&) {
        send_error(response, 400, "INVALID_INPUT", "Simulation exceeds the supported size.", "body");
    } catch (const std::invalid_argument&) {
        send_error(response, 400, "INVALID_INPUT", "Simulation rejected the input values.", "body");
    }
}

httplib::Server::HandlerResponse check_method(const httplib::Request& request,
                                              httplib::Response& response)
{
    const bool health = request.path == health_path;
    const bool simulation = request.path == scheduling_path || request.path == memory_path ||
                            request.path == paging_path;
    if ((health && request.method != "GET" && request.method != "HEAD") ||
        (simulation && request.method != "POST")) {
        response.set_header("Allow", health ? "GET, HEAD" : "POST");
        send_error(response, 405, "METHOD_NOT_ALLOWED", "Method is unsupported for this endpoint.");
        return httplib::Server::HandlerResponse::Handled;
    }
    return httplib::Server::HandlerResponse::Unhandled;
}

void handle_http_error(const httplib::Request&, httplib::Response& response)
{
    if (!response.body.empty()) {
        return;
    }
    switch (response.status) {
    case 400:
        send_error(response, 400, "INVALID_INPUT", "The HTTP request is invalid.");
        break;
    case 404:
        send_error(response, 404, "NOT_FOUND", "Endpoint not found.");
        break;
    case 413:
        send_error(response, 413, "PAYLOAD_TOO_LARGE", "Request body exceeds 1 MiB.", "body");
        break;
    default:
        if (response.status >= 500) {
            send_error(response, 500, "INTERNAL_ERROR", "Unexpected server error.");
        } else {
            send_error(response, response.status, "HTTP_ERROR", "The HTTP request was rejected.");
        }
    }
}

} // namespace

void configure_api(httplib::Server& server)
{
    server.set_payload_max_length(body_limit);
    server.set_pre_routing_handler(check_method);
    server.set_error_handler(httplib::Server::Handler(handle_http_error));
    server.set_exception_handler([](const httplib::Request&, httplib::Response& response,
                                    std::exception_ptr) {
        send_error(response, 500, "INTERNAL_ERROR", "Unexpected server error.");
    });

    server.Get(health_path, [](const httplib::Request&, httplib::Response& response) {
        send_json(response, 200, {{"status", "ok"}, {"application", "OSFlow"}, {"api_version", "1.0"}});
    });
    server.Post(scheduling_path, [](const httplib::Request& request, httplib::Response& response) {
        handle_simulation(request, response, api_detail::run_scheduling);
    });
    server.Post(memory_path, [](const httplib::Request& request, httplib::Response& response) {
        handle_simulation(request, response, api_detail::run_memory);
    });
    server.Post(paging_path, [](const httplib::Request& request, httplib::Response& response) {
        handle_simulation(request, response, api_detail::run_paging);
    });
}

} // namespace osflow
