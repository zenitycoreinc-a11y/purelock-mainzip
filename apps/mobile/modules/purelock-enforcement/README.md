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

## DNS-over-HTTPS (DoH) bypass mitigation

A dedicated layer inside `BlocklistRegistry` and `PureLockVpnService` makes it
much harder for an app to bypass the filter by talking encrypted DNS directly to
a public resolver:

1. **Domain layer.** Every DNS query whose name is (or ends with) one of the
   well-known DoH hostnames — `cloudflare-dns.com`, `dns.google`,
   `dns.quad9.net`, `doh.opendns.com`, plus AdGuard, NextDNS, Mullvad and
   CleanBrowsing endpoints — is answered with NXDOMAIN.  The match is recorded
   under the rule prefix `doh:<provider>` so it stands out in the UI.

2. **IP layer.** The TUN is configured with explicit `/32` and `/24` routes for
   the public IPs of those same providers (1.1.1.1, 8.8.8.8, 9.9.9.9,
   208.67.222.0/24, 94.140.14.0/24, 45.90.28.0/24, …).  Any non-DNS packet
   that lands on the TUN must therefore be heading to a known DoH endpoint;
   the packet pump silently drops it and records a `doh-ip:<cidr>` event.
   This catches apps that hardcode an IP and bypass the system resolver
   entirely (e.g. a browser that ships its own DoH stub).

3. **Dynamic IPs.** Three new JS APIs let the host app extend the IP layer at
   runtime — handy if a new provider appears or telemetry suggests an
   additional address is being abused:

   ```ts
   await PureLockEnforcement.addBlockedDohIp("203.0.113.42");
   await PureLockEnforcement.removeBlockedDohIp("203.0.113.42");
   const blocked = await PureLockEnforcement.listBlockedDohIps();
   const dropped = await PureLockEnforcement.getDohIpDropCount();
   ```

   Dynamically-added IPs are matched only inside the packet pump (no new
   route is installed on the live tunnel because Android does not let us
   mutate the route set without restarting the VPN).  After adding a batch
   of new IPs, call `stopVpnService()` then `startVpnService()` so the
   updated route table takes effect — the static CIDR list above is enough
   for the common providers.

The upstream resolver we use to forward *allowed* queries is also `1.1.1.1`,
which appears on the DoH-blocked list — that is fine because the forwarding
socket is wrapped in `VpnService.protect()` and therefore bypasses the VPN's
routing table entirely.  In other words: regular UDP/53 from inside the
service still reaches Cloudflare, while TCP/443 (DoH) attempts from any other
app to the same address end up at our TUN where they are dropped.

## Known limitations

| # | Limitation                                                                                                                                  |
| - | --------------------------------------------------------------------------------------------------------------------------------------------|
| 1 | **DoH list goes stale.** The hardcoded provider domain & IP list ships with the binary.  When a new public DoH service launches (or an existing one rotates IPs) the engine will not notice until the list is updated.  Mitigate by shipping list updates with each app release and/or feeding the dynamic-IP API from a remote source. |
| 2 | **Cloud-fronted DoH.** Some operators host DoH on shared cloud infrastructure (e.g. behind a generic Cloudflare or AWS edge IP).  Blocking the address would also break unrelated services on the same IP, so we deliberately exclude shared-tenancy ranges.  An attacker who deploys their own DoH endpoint on a shared CDN cannot be blocked at the IP layer without collateral damage. |
| 3 | **Encrypted Client Hello / ECH.** Once the destination IP is unknown to us (e.g. a freshly-provisioned VM running DoH) we have no signal to drop the connection without inspecting TLS, which is out of scope. |
| 4 | **Domain fronting.** An app could route DoH inside a CDN that fronts another popular domain, making the connection indistinguishable from legitimate traffic.  This requires TLS interception (i.e. a root-CA install) to defeat — a much heavier engineering and trust commitment than this engine takes on. |
| 5 | **Silent drop, not RST.** We do not synthesise a TCP RST.  TLS handshakes therefore retry and time out (typically 5–15 s) before the app falls back to the system resolver.  This is acceptable, but the user may briefly see a spinner. |
| 6 | **Hardcoded UDP/53 to non-Cloudflare.** Apps that send plain UDP/53 to a hardcoded IP that *is not* in our DoH route list still skip our TUN.  We could tighten this by routing `0.0.0.0/0` UDP/53 through the TUN, at the cost of higher latency for every DNS query on the device. |
| 7 | **VPN slot conflict.** Android allows only one app-VPN at a time.  If the user has Cloudflare WARP or NetGuard active, our `Builder.establish()` returns `null`.  The module surfaces this through `vpnServiceRunning=false` after `startVpnService`. |
| 8 | **DNSSEC.** The synthesised NXDOMAIN packet is not signed.  Validating resolvers that demand DNSSEC treat blocked names as bogus rather than non-existent (still effectively blocked, but the calling app sees a different error). |
| 9 | **IPv6.** Only IPv4 packets are parsed.  Devices on IPv6-only networks need an `addAddress` for an IPv6 prefix and an IPv6 path through `DnsPacket`. |
| 10 | **Throughput.** Because we proxy every DNS query, uncached lookups add the round-trip to 1.1.1.1.  In practice this is &lt;30 ms on cellular and unmeasurable on Wi-Fi. |
| 11 | **iOS.** Not implemented.  iOS requires a NetworkExtension content-filter target (separate Apple-developer entitlement). |
