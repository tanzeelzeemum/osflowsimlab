#pragma once

#include <nlohmann/json.hpp>

#include <cstddef>
#include <cstdint>
#include <stdexcept>
#include <string>
#include <utility>

namespace osflow::api_detail {

using Json = nlohmann::json;

class InputError : public std::runtime_error {
public:
    InputError(std::string field, const std::string& message)
        : std::runtime_error(message), field(std::move(field)) {}

    std::string field;
};

inline const Json& required(const Json& object, const char* key, const std::string& parent_path = {})
{
    if (!object.is_object()) {
        throw InputError(parent_path.empty() ? "body" : parent_path, "Expected a JSON object.");
    }
    const auto value = object.find(key);
    if (value == object.end()) {
        throw InputError(parent_path.empty() ? key : parent_path + "." + key,
                         "Required field is missing.");
    }
    return *value;
}

inline const Json& array_field(const Json& object, const char* key, std::size_t min, std::size_t max)
{
    const auto& value = required(object, key);
    if (!value.is_array()) {
        throw InputError(key, "Expected an array.");
    }
    if (value.size() < min || value.size() > max) {
        throw InputError(key, "Expected between " + std::to_string(min) + " and " +
                              std::to_string(max) + " entries.");
    }
    return value;
}

inline std::string read_string(const Json& value, const std::string& field, std::size_t max_length = 64)
{
    if (!value.is_string()) {
        throw InputError(field, "Expected a string.");
    }
    const auto& text = value.get_ref<const std::string&>();
    if (text.find_first_not_of(" \t\n\r\f\v") == std::string::npos || text.size() > max_length) {
        throw InputError(field, "Expected a nonblank string of at most " +
                                std::to_string(max_length) + " bytes.");
    }
    return text;
}

inline std::int64_t read_integer(const Json& value, const std::string& field,
                                 std::int64_t min, std::int64_t max)
{
    // nlohmann/json also reports unsigned numbers as integers. Check their
    // range before conversion so values above INT64_MAX cannot wrap.
    if (value.is_number_unsigned()) {
        const auto number = value.get<std::uint64_t>();
        if (max >= 0 && number <= static_cast<std::uint64_t>(max) &&
            (min <= 0 || number >= static_cast<std::uint64_t>(min))) {
            return static_cast<std::int64_t>(number);
        }
    } else if (value.is_number_integer()) {
        const auto number = value.get<std::int64_t>();
        if (number >= min && number <= max) {
            return number;
        }
    }
    throw InputError(field, "Expected an integer from " + std::to_string(min) + " to " +
                            std::to_string(max) + ".");
}

Json run_scheduling(const Json& input);
Json run_memory(const Json& input);
Json run_paging(const Json& input);

} // namespace osflow::api_detail
