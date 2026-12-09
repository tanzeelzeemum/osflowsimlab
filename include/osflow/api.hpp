#pragma once

namespace httplib {
class Server;
}

namespace osflow {

// Registers the OSFlow JSON routes and their request limits on a server.
void configure_api(httplib::Server& server);

} // namespace osflow
