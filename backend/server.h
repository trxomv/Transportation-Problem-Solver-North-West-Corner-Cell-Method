#pragma once

#include <httplib.h>

#include <filesystem>
#include <string>

void register_routes(httplib::Server& server);
int run_server(const std::string& host, int port, const std::filesystem::path& frontend_dir);
