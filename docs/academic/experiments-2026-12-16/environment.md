# Experimental environment

Controlled observations were collected on 2026-12-16 in Asia/Dhaka. The final response batch was recorded at 22:48:17.812 local time (16:48:17.812 UTC). The working tree was clean at preflight on main, commit `7688112e4a3b2fd0e47d52b3a896c51f8103a2e9`. Only evidence and progress documents were subsequently added or edited.

| Item | Observed value |
|---|---|
| Processor | AMD Ryzen 5 4600H with Radeon Graphics, 6 cores, 12 logical processors |
| Installed memory | 8,589,934,592 bytes (8 GiB) |
| Project volume's physical disk | NVMe SSD, 512,110,190,592 bytes (512.11 GB) |
| OS | Windows 11 Home Single Language, 64-bit, 10.0.26300 |
| Development environment | PowerShell 7.7.0, MSYS2 UCRT64, Node.js v24.24.0 for data collection |
| Compiler | g++.exe 16.2.0 Rev7, built by MSYS2, x86_64-w64-mingw32 |
| Configuration | CMake 4.5.1, Ninja 1.13.2, Release, -O3 -DNDEBUG -std=c++17 |
| Backend | Existing build/recovery-final/osflow_server.exe, API 1.0, loopback port 57348 |
| Executable SHA-256 | DB09EA82344FB628CE6E6DD86FCAEFC7A6F86AB0D5643F2457412014CA547C06 |

Windows CIM supplied processor model and counts, installed memory capacity and OS. The project drive was matched to its physical SSD using the disk number. No serial numbers were collected for this record. Compiler and tool versions came from version commands, the CMake cache and Ninja flags. A dry run of `ninja -C build/recovery-final -n osflow_server` scheduled only the dashboard asset copy. The existing binary was reused. This identifies the executable used without claiming a fresh bit-reproducible build.

The machine hosted the solver. CPU time units, memory capacities, page frames and utilization in the tables refer to model state. No host timings, physical utilization, SSD performance or latency were sampled.
