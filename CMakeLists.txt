cmake_minimum_required(VERSION 3.16)
project(OSFlow LANGUAGES CXX)

# Keep filesystem::path::u8string() compatible with the HTTP library's std::string API.
set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(osflow_fcfs STATIC src/fcfs.cpp)
target_include_directories(osflow_fcfs PUBLIC include)
target_compile_features(osflow_fcfs PUBLIC cxx_std_17)

add_library(osflow_sjf STATIC src/sjf.cpp)
target_include_directories(osflow_sjf PUBLIC include)
target_compile_features(osflow_sjf PUBLIC cxx_std_17)

add_library(osflow_round_robin STATIC src/round_robin.cpp)
target_include_directories(osflow_round_robin PUBLIC include)
target_compile_features(osflow_round_robin PUBLIC cxx_std_17)

add_library(osflow_priority STATIC src/priority.cpp)
target_include_directories(osflow_priority PUBLIC include)
target_compile_features(osflow_priority PUBLIC cxx_std_17)

add_library(osflow_first_fit STATIC src/first_fit.cpp)
target_include_directories(osflow_first_fit PUBLIC include)
target_compile_features(osflow_first_fit PUBLIC cxx_std_17)

add_library(osflow_best_fit STATIC src/best_fit.cpp)
target_include_directories(osflow_best_fit PUBLIC include)
target_compile_features(osflow_best_fit PUBLIC cxx_std_17)

add_library(osflow_fifo STATIC src/fifo.cpp)
target_include_directories(osflow_fifo PUBLIC include)
target_compile_features(osflow_fifo PUBLIC cxx_std_17)

add_library(osflow_lru STATIC src/lru.cpp)
target_include_directories(osflow_lru PUBLIC include)
target_compile_features(osflow_lru PUBLIC cxx_std_17)

add_library(osflow_worst_fit STATIC src/worst_fit.cpp)
target_include_directories(osflow_worst_fit PUBLIC include)
target_compile_features(osflow_worst_fit PUBLIC cxx_std_17)

add_library(osflow_optimal STATIC src/optimal.cpp)
target_include_directories(osflow_optimal PUBLIC include)
target_compile_features(osflow_optimal PUBLIC cxx_std_17)

find_package(Threads REQUIRED)
add_library(osflow_http_dependencies INTERFACE)
target_include_directories(osflow_http_dependencies SYSTEM INTERFACE third_party)
target_link_libraries(osflow_http_dependencies INTERFACE Threads::Threads)
if(WIN32)
    target_compile_definitions(osflow_http_dependencies INTERFACE _WIN32_WINNT=0x0A00)
    target_link_libraries(osflow_http_dependencies INTERFACE ws2_32 crypt32)
endif()

add_library(osflow_api STATIC src/api_routes.cpp src/api_simulations.cpp)
target_include_directories(osflow_api PUBLIC include)
target_compile_features(osflow_api PUBLIC cxx_std_17)
target_link_libraries(osflow_api
    PUBLIC osflow_http_dependencies
    PRIVATE osflow_fcfs osflow_sjf osflow_round_robin osflow_priority
            osflow_first_fit osflow_best_fit osflow_worst_fit
            osflow_fifo osflow_lru osflow_optimal)

add_executable(osflow_server src/server_main.cpp)
target_link_libraries(osflow_server PRIVATE osflow_api)

# Ship only the dashboard files served by the local HTTP server. This target
# runs on incremental builds too, so an asset edit needs no C++ rebuild.
set(osflow_server_output "${CMAKE_CURRENT_BINARY_DIR}")
get_property(osflow_multi_config GLOBAL PROPERTY GENERATOR_IS_MULTI_CONFIG)
if(osflow_multi_config)
    string(APPEND osflow_server_output "/$<CONFIG>")
endif()
set_target_properties(osflow_server PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${osflow_server_output}")
set(osflow_frontend_output "${osflow_server_output}/frontend")
add_custom_target(osflow_frontend_assets
    COMMAND "${CMAKE_COMMAND}" -E make_directory "${osflow_frontend_output}/assets"
    COMMAND "${CMAKE_COMMAND}" -E copy_if_different
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/index.html"
            "${osflow_frontend_output}/index.html"
    COMMAND "${CMAKE_COMMAND}" -E copy_if_different
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/style.css"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/visualizations.css"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/comparison.css"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/app.js"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/views.js"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/api.js"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/playback.js"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/comparison.js"
            "${CMAKE_CURRENT_SOURCE_DIR}/frontend/assets/presets.js"
            "${osflow_frontend_output}/assets"
    COMMENT "Copying OSFlow dashboard assets"
    VERBATIM)
add_dependencies(osflow_server osflow_frontend_assets)

include(CTest)
if(BUILD_TESTING)
    add_executable(fcfs_tests tests/fcfs_tests.cpp)
    target_link_libraries(fcfs_tests PRIVATE osflow_fcfs)
    add_test(NAME fcfs COMMAND fcfs_tests)

    add_executable(sjf_tests tests/sjf_tests.cpp)
    target_link_libraries(sjf_tests PRIVATE osflow_sjf)
    add_test(NAME sjf COMMAND sjf_tests)

    add_executable(round_robin_tests tests/round_robin_tests.cpp)
    target_link_libraries(round_robin_tests PRIVATE osflow_round_robin)
    add_test(NAME round_robin COMMAND round_robin_tests)

    add_executable(priority_tests tests/priority_tests.cpp)
    target_link_libraries(priority_tests PRIVATE osflow_priority)
    add_test(NAME priority COMMAND priority_tests)

    add_executable(first_fit_tests tests/first_fit_tests.cpp)
    target_link_libraries(first_fit_tests PRIVATE osflow_first_fit)
    add_test(NAME first_fit COMMAND first_fit_tests)

    add_executable(best_fit_tests tests/best_fit_tests.cpp)
    target_link_libraries(best_fit_tests PRIVATE osflow_best_fit osflow_first_fit)
    add_test(NAME best_fit COMMAND best_fit_tests)

    add_executable(fifo_tests tests/fifo_tests.cpp)
    target_link_libraries(fifo_tests PRIVATE osflow_fifo)
    add_test(NAME fifo COMMAND fifo_tests)

    add_executable(lru_tests tests/lru_tests.cpp)
    target_link_libraries(lru_tests PRIVATE osflow_lru osflow_fifo)
    add_test(NAME lru COMMAND lru_tests)

    add_executable(worst_fit_tests tests/worst_fit_tests.cpp)
    target_link_libraries(worst_fit_tests PRIVATE osflow_worst_fit osflow_first_fit osflow_best_fit)
    add_test(NAME worst_fit COMMAND worst_fit_tests)

    add_executable(optimal_tests tests/optimal_tests.cpp)
    target_link_libraries(optimal_tests PRIVATE osflow_optimal osflow_fifo osflow_lru)
    add_test(NAME optimal COMMAND optimal_tests)

    add_executable(api_tests tests/api_tests.cpp)
    target_link_libraries(api_tests PRIVATE osflow_api)
    # The combined HTTP and JSON test templates exceed MinGW's COFF section limit.
    if(MINGW AND CMAKE_CXX_COMPILER_ID STREQUAL "GNU")
        target_compile_options(api_tests PRIVATE -Wa,-mbig-obj)
    endif()
    add_test(NAME api COMMAND api_tests)
    set_tests_properties(api PROPERTIES TIMEOUT 45)
endif()
