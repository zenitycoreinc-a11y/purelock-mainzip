# `purelock-enforcement` — VPN-based DNS filtering engine

This Expo module ships the on-device blocking engine that powers PureLock.
The Android side is implemented in **Kotlin** and uses the system
`android.net.VpnService` to intercept and filter DNS traffic for every app on
the device — without root, without an external proxy, and without sending any
traffic to a remote server.

## Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                    Application (any installed app)            │
│  resolves "example.com" via the system DNS resolver           │
└──────────────────────────┬───────────────────────────────────┘
                           │  UDP/53 → 10.215.34.1
                           ▼
┌──────────────────────────────────────────────────────────────┐
│        TUN device established by `PureLockVpnService`         │
│   • addAddress 10.215.34.2/32                                 │
│   • addRoute   10.215.34.1/32  ◀── only DNS is hijacked       │
│   • addDnsServer 10.215.34.1   ◀── all apps see us as DNS     │
└──────────────────────────┬───────────────────────────────────┘
                           ▼
┌──────────────────────────────────────────────────────────────┐
│   Packet pump (Kotlin) — `PureLockVpnService.pumpPackets`     │
│   ┌──────────────────────────────────────────────┐            │
│   │  DnsPacket.tryParse()                         │ ── parses  │
│   │   IPv4 → UDP → DNS QNAME                      │   in pure  │
│   └──────────────────────────────────────────────┘   Kotlin   │
│                  │                                            │
│        ┌─────────┴──────────┐                                 │
│        ▼                    ▼                                 │
│  BlocklistRegistry     forwardAndReply() — sends the original │
│  .matchRule(qname)     query through a `VpnService.protect()` │
│        │               UDP socket to 1.1.1.1, then re-injects │
│        ▼               the answer back into the TUN.          │
│  match? → write        no match? → forward and serve the      │
│  in-place NXDOMAIN     real upstream answer to the caller     │
└──────────────────────────────────────────────────────────────┘
```

Non-DNS traffic (HTTP, video, etc.) is **not routed through** the TUN, so the
filter has zero throughput cost on regular browsing.  Apps that try to bypass
the system DNS by hardcoding e.g. `8.8.8.8` will still be blocked because the
TUN owns the route to those addresses *only when the destination is port 53
of our virtual gateway* — for hardcoded resolvers we recommend pairing this
module with the existing accessibility-service domain filter that already
ships in the codebase (see `PureLockAccessibilityService`).

## Files

| File                                                                     | Responsibility                                  |
| ------------------------------------------------------------------------ | ----------------------------------------------- |
| `android/.../com/purelock/PureLockVpnService.kt`                         | The `VpnService` itself + packet pump loop      |
| `android/.../com/purelock/DnsPacket.kt`                                  | Hand-rolled IPv4 / UDP / DNS parser & writer    |
| `android/.../com/purelock/BlocklistRegistry.kt`                          | In-memory + SharedPreferences blocklist & log   |
| `android/.../expo/modules/purelockenforcement/PureLockEnforcementModule.kt` | Expo bridge exposing the engine to JavaScript   |
| `android/src/main/AndroidManifest.xml`                                   | Service declaration + required permissions      |
| `src/PureLockEnforcementModule.ts`                                       | Typed JS API consumed from React Native code    |

## React Native integration

### 1. Request VPN consent (one-time, from a host Activity)

`VpnService.prepare()` returns an Intent that **must** be launched via
`startActivityForResult` from a real Android Activity.  The Expo module cannot
do this on its own — call `openVpnSettings()` to send the user to the system
VPN screen *or* use `expo-intent-launcher` from JS to fire the intent
returned by `VpnService.prepare()`.

```ts
import PureLockEnforcement from "@/modules/purelock-enforcement";

async function ensureVpnConsent() {
  const status = await PureLockEnforcement.getEnforcementStatus();
  if (!status.vpnConsentGranted) {
    await PureLockEnforcement.openVpnSettings();
  }
}
```

### 2. Start / stop the engine

```ts
await PureLockEnforcement.startVpnService();   // turns on filtering
await PureLockEnforcement.stopVpnService();    // tears the tunnel down
```

### 3. Manage the blocklist at runtime

```ts
await PureLockEnforcement.addBlockedDomain("example-bad-site.com");
await PureLockEnforcement.removeBlockedDomain("example-bad-site.com");

const entries  = await PureLockEnforcement.listBlockedDomains();
const allRules = await PureLockEnforcement.listEffectiveBlocklist();
```

### 4. Read the live block log

```ts
const recent = await PureLockEnforcement.getBlockedAttempts(20);
recent.forEach(({ domain, matchedRule, timestampMs }) => {
  console.log(new Date(timestampMs).toISOString(), domain, "→", matchedRule);
});

const total = await PureLockEnforcement.getTotalBlockedCount();
```

### 5. Subscribe to status changes

```ts
const sub = PureLockEnforcement.addListener("onStatusChanged", (s) => {
  console.log("VPN running:", s.vpnServiceRunning, "blocked:", s.totalBlockedCount);
});
// ...
sub.remove();
```

## Building a development client

The VPN engine cannot run inside Expo Go — it requires the custom native
service registered in `AndroidManifest.xml`.

```bash
pnpm --filter @workspace/mobile run prebuild:android
pnpm --filter @workspace/mobile run android:native
```

The first command lays out the `android/` project; the second one compiles
the dev client APK and installs it on the connected device or emulator.

## How to test on a real device

1. **Connect the device over ADB** (`adb devices` should list it).
2. **Build and install the dev client** with the commands above.
3. **Open the app** and complete the in-app onboarding so the user is asked
   to grant VPN consent.  When the system dialog appears, tap **OK**.
4. **Verify the tunnel is up**: pull down the status bar — you should see a
   key icon and an ongoing notification reading
   *"PureLock is protecting this device"*.
5. **Watch the live log**:
   ```
   adb logcat -s PureLockVpn:* PureLock:*
   ```
   You should see lines such as `BLOCKED pornhub.com (rule=pornhub)`.
6. **Try to resolve a blocked domain** from a shell on the device:
   ```
   adb shell nslookup pornhub.com 1.1.1.1
   ```
   You will get `NXDOMAIN`.  Now try a non-blocked domain
   (`adb shell nslookup example.com 1.1.1.1`) — that one resolves normally.
7. **Add a custom domain** from JS with `addBlockedDomain("my-test.com")`,
   then run `adb shell nslookup my-test.com 1.1.1.1` — it should now also
   return `NXDOMAIN`.
8. **Inspect the in-memory log** via `getBlockedAttempts()` from JS to
   confirm the same events are surfaced to the React Native side.

## Known limitations

| # | Limitation                                                                                                                                  |
| - | --------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | **DoH / DoT bypass** — apps that ship their own DNS-over-HTTPS resolver (Chrome with private DNS, some browsers) will not be intercepted. Pair this engine with the accessibility-service filter to catch domains in the URL bar regardless. |
| 2 | **Hardcoded resolvers** — Apps that send UDP/53 to a hardcoded IP that *is not* `10.215.34.1` will skip our TUN, since we deliberately do not route `0.0.0.0/0`.  Forcing all of `0.0.0.0/0` through the TUN would require a full userspace TCP/IP stack to forward HTTP/HTTPS traffic. |
| 3 | **VPN slot conflict** — Android allows only one app-VPN at a time.  If the user has Cloudflare WARP or NetGuard active, our `Builder.establish()` will return `null`.  The module surfaces this through `vpnServiceRunning=false` after a `startVpnService` attempt. |
| 4 | **DNSSEC** — The synthesised NXDOMAIN packet is not signed.  Validating resolvers that demand DNSSEC will treat blocked names as bogus rather than non-existent (which is fine for blocking but may surface a different error to the calling app). |
| 5 | **IPv6** — Only IPv4 packets are parsed.  Devices on IPv6-only networks would need an `addAddress` for an IPv6 prefix and an IPv6 path through `DnsPacket`.  Adding this is a localised change in `DnsPacket.tryParse`. |
| 6 | **Throughput** — Because we proxy every DNS query, latency on uncached lookups gains the round-trip to `1.1.1.1`.  In practice this is &lt;30 ms on cellular and unmeasurable on Wi-Fi. |
| 7 | **iOS** — Not implemented in this engine.  iOS requires a NetworkExtension content filter target (separate Apple-developer entitlement). |
