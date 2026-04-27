# Phase 2: The Network Shield [VPN] (20-50%)
**Goal:** Stop explicit content at the network level using DNS filtering.

## Tasks
1. [x] **Kotlin VpnService Implementation**: Refine the `PureLockVpnService` class with robust error handling.
2. [x] **DNS Routing Configuration**: Set up the tunnel to use CleanBrowsing (`185.228.168.168`) and Cloudflare Family (`1.1.1.3`).
3. [ ] **Lifecycle Management**: Implement logic to handle service restarts and "Always-on VPN" compatibility.
4. [ ] **Permission Handshake**: Create the intent logic in the Native Module to trigger the Android VPN consent dialog.
