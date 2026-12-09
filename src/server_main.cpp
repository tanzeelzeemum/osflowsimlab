#include "osflow/api.hpp"

#include <httplib.h>

#ifdef _WIN32
#include <windows.h>
#endif

#include <charconv>
#include <cstdlib>
#include <exception>
#include <filesystem>
#include <iostream>
#include <stdexcept>
#include <string>
#include <string_view>

namespace {

constexpr const char* loopback = "127.0.0.1";
constexpr const char* all_interfaces = "0.0.0.0";
constexpr int default_port = 8080;
constexpr const char* usage =
    "Usage: osflow_server [--port 1-65535]\n"
    "OSFLOW_HOST can select 127.0.0.1 (default) or 0.0.0.0.\n"
    "--port overrides PORT. The default port is 8080.\n";

std::filesystem::path executable_directory(const char* program)
{
#ifdef _WIN32
    // The wide Windows path also works when the executable was found on PATH.
    std::wstring path(32768, L'\0');
    const auto length = ::GetModuleFileNameW(nullptr, path.data(), static_cast<DWORD>(path.size()));
    if (length != 0 && length < path.size()) {
        path.resize(length);
        return std::filesystem::path(path).parent_path();
    }
#endif
    return std::filesystem::absolute(program).parent_path();
}

struct FrontendAsset {
    const char* route;
    const char* relative_file;
    const char* content_type;
};

void configure_frontend(httplib::Server& server, const std::filesystem::path& directory)
{
    constexpr FrontendAsset assets[]{
        {"/", "index.html", "text/html; charset=utf-8"},
        {R"(/index\.html)", "index.html", "text/html; charset=utf-8"},
        {R"(/assets/style\.css)", "assets/style.css", "text/css; charset=utf-8"},
        {R"(/assets/visualizations\.css)", "assets/visualizations.css", "text/css; charset=utf-8"},
        {R"(/assets/comparison\.css)", "assets/comparison.css", "text/css; charset=utf-8"},
        {R"(/assets/app\.js)", "assets/app.js", "text/javascript; charset=utf-8"},
        {R"(/assets/views\.js)", "assets/views.js", "text/javascript; charset=utf-8"},
        {R"(/assets/api\.js)", "assets/api.js", "text/javascript; charset=utf-8"},
        {R"(/assets/playback\.js)", "assets/playback.js", "text/javascript; charset=utf-8"},
        {R"(/assets/comparison\.js)", "assets/comparison.js", "text/javascript; charset=utf-8"},
        {R"(/assets/presets\.js)", "assets/presets.js", "text/javascript; charset=utf-8"},
    };

    // Every route maps to a fixed file. Request paths never become file paths.
    for (const auto& asset : assets) {
        server.Get(asset.route,
            [path = (directory / asset.relative_file).u8string(), type = asset.content_type]
            (const httplib::Request&, httplib::Response& response) {
                response.set_header("X-Content-Type-Options", "nosniff");
                response.set_header("Cache-Control", "no-cache");
                response.set_file_content(path, type);
            });
    }
}

bool parse_port(std::string_view text, int& port)
{
    if (text.empty()) {
        return false;
    }
    const auto end = text.data() + text.size();
    const auto parsed = std::from_chars(text.data(), end, port);
    return parsed.ec == std::errc{} && parsed.ptr == end && port >= 1 && port <= 65535;
}

} // namespace

int main(int argc, char** argv)
{
    int port = default_port;
    if (argc == 2 && std::string_view(argv[1]) == "--help") {
        std::cout << usage;
        return 0;
    }
    if (argc != 1 &&
        (argc != 3 || std::string_view(argv[1]) != "--port" || !parse_port(argv[2], port))) {
        std::cerr << usage;
        return 1;
    }
    if (argc == 1) {
        if (const char* configured_port = std::getenv("PORT");
            configured_port != nullptr && !parse_port(configured_port, port)) {
            std::cerr << "PORT must be an integer from 1 to 65535.\n";
            return 1;
        }
    }

    const char* host = loopback;
    if (const char* configured_host = std::getenv("OSFLOW_HOST")) {
        const std::string_view requested_host(configured_host);
        if (requested_host == all_interfaces) {
            host = all_interfaces;
        } else if (requested_host != loopback) {
            std::cerr << "OSFLOW_HOST must be 127.0.0.1 or 0.0.0.0.\n";
            return 1;
        }
    }

    try {
        httplib::Server server;
        osflow::configure_api(server);
        configure_frontend(server, executable_directory(argv[0]) / "frontend");
#ifdef _WIN32
        // Winsock's address reuse can permit two listeners on one port.
        server.set_socket_options([](SOCKET socket) {
            const int enabled = 1;
            if (::setsockopt(socket, SOL_SOCKET, SO_EXCLUSIVEADDRUSE,
                             reinterpret_cast<const char*>(&enabled), sizeof(enabled)) == SOCKET_ERROR) {
                throw std::runtime_error("Could not enable exclusive listening on Windows.");
            }
        });
#endif
        if (!server.bind_to_port(host, port)) {
            std::cerr << "Cannot bind OSFlow to " << host << ':' << port
                      << ". Check for another listener or choose a different --port.\n";
            return 1;
        }
        std::cout << "OSFlow API 1.0 listening at http://" << host << ':' << port << std::endl;
        if (!server.listen_after_bind()) {
            std::cerr << "OSFlow HTTP server could not start listening.\n";
            return 1;
        }
    } catch (const std::exception& error) {
        std::cerr << "OSFlow server failed: " << error.what() << '\n';
        return 1;
    }
    return 0;
}
