#pragma once

#include <httplib.h>

#include <filesystem>
#include <string>

using namespace std;

void register_routes(httplib::Server& server);
int run_server(const string& host, int port, const filesystem::path& frontend_dir);
