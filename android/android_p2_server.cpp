// Clean-room POSIX Local 2P LAN Server for KronosAndroid (100% local Wi-Fi / Android Mobile Hotspot)
#include <android_p2_server.h>
#include <arpa/inet.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

#include <atomic>
#include <cstdio>
#include <cstring>
#include <mutex>
#include <string>
#include <thread>

namespace {

static std::atomic<bool> g_running{false};
static std::atomic<bool> g_connected{false};
static std::atomic<bool> g_streaming{false};
static std::atomic<bool> g_dedicatedScreen{true};
static std::atomic<bool> g_tvLocked{false};
static std::atomic<int> g_quality{MARATHON_P2_QUALITY_BALANCED};
static std::atomic<int> g_splitLayout{MARATHON_P2_SPLIT_NONE};
static std::atomic<int> g_theme{MARATHON_THEME_SONIC};

static std::mutex g_p2Mutex;
static MarathonTouchGamepadState g_p2State{};
static int g_listenFd = -1;
static uint16_t g_boundPort = 8765;
static std::thread g_serverThread;

static std::string DetectLocalLanIp() {
    struct ifaddrs* ifaddr = nullptr;
    if (getifaddrs(&ifaddr) != 0) return "127.0.0.1";
    std::string chosen = "127.0.0.1";
    for (struct ifaddrs* ifa = ifaddr; ifa != nullptr; ifa = ifa->ifa_next) {
        if (!ifa->ifa_addr || ifa->ifa_addr->sa_family != AF_INET) continue;
        if (!(ifa->ifa_flags & IFF_UP) || (ifa->ifa_flags & IFF_LOOPBACK)) continue;
        char ip[INET_ADDRSTRLEN] = {};
        auto* sin = reinterpret_cast<struct sockaddr_in*>(ifa->ifa_addr);
        if (inet_ntop(AF_INET, &sin->sin_addr, ip, sizeof(ip))) {
            chosen = ip;
            if (std::strncmp(ifa->ifa_name, "wlan", 4) == 0 || std::strncmp(ifa->ifa_name, "ap", 2) == 0) {
                break;
            }
        }
    }
    freeifaddrs(ifaddr);
    return chosen;
}

static void ServerLoop() {
    while (g_running.load(std::memory_order_acquire)) {
        struct pollfd pfd{};
        pfd.fd = g_listenFd;
        pfd.events = POLLIN;
        if (poll(&pfd, 1, 250) <= 0) continue;

        int clientFd = accept(g_listenFd, nullptr, nullptr);
        if (clientFd < 0) continue;

        char req[1024] = {};
        ssize_t n = recv(clientFd, req, sizeof(req) - 1, 0);
        if (n > 0) {
            const char* html =
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n"
                "<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1,user-scalable=no'>"
                "<title>KronosAndroid 2P Pad</title></head><body style='margin:0;background:#090d16;color:#fff;font-family:sans-serif;text-align:center;padding:24px'>"
                "<h2>KronosAndroid — Controller Giocatore 2</h2><p>Connesso alla sessione locale LAN/Hotspot.</p></body></html>";
            send(clientFd, html, std::strlen(html), 0);
        }
        close(clientFd);
    }
}

} // namespace

extern "C" {

bool MarathonAndroid_P2StartServer(uint16_t preferredPort) {
    if (g_running.load(std::memory_order_acquire)) return true;
    int fd = socket(AF_INET, SOCK_STREAM, 0);
    if (fd < 0) return false;
    int opt = 1;
    setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &opt, sizeof(opt));

    struct sockaddr_in addr{};
    addr.sin_family = AF_INET;
    addr.sin_addr.s_addr = INADDR_ANY;
    addr.sin_port = htons(preferredPort ? preferredPort : 8765);
    if (bind(fd, reinterpret_cast<struct sockaddr*>(&addr), sizeof(addr)) != 0 || listen(fd, 8) != 0) {
        close(fd);
        return false;
    }

    g_listenFd = fd;
    g_boundPort = preferredPort ? preferredPort : 8765;
    g_running.store(true, std::memory_order_release);
    g_serverThread = std::thread(ServerLoop);
    return true;
}

void MarathonAndroid_P2StopServer(void) {
    if (!g_running.exchange(false, std::memory_order_acq_rel)) return;
    if (g_listenFd >= 0) {
        shutdown(g_listenFd, SHUT_RDWR);
        close(g_listenFd);
        g_listenFd = -1;
    }
    if (g_serverThread.joinable()) g_serverThread.join();
    g_connected.store(false, std::memory_order_release);
    g_streaming.store(false, std::memory_order_release);
    std::lock_guard<std::mutex> lock(g_p2Mutex);
    std::memset(&g_p2State, 0, sizeof(g_p2State));
}

bool MarathonAndroid_P2IsServerRunning(void) { return g_running.load(std::memory_order_acquire); }
bool MarathonAndroid_P2IsConnected(void) { return g_connected.load(std::memory_order_acquire); }
bool MarathonAndroid_P2IsVideoStreaming(void) { return g_streaming.load(std::memory_order_acquire) && !g_tvLocked.load(); }

void MarathonAndroid_P2GetURL(char* outBuf, size_t bufLen) {
    if (!outBuf || bufLen == 0) return;
    std::string ip = DetectLocalLanIp();
    std::snprintf(outBuf, bufLen, "http://%s:%u", ip.c_str(), static_cast<unsigned>(g_boundPort));
}

bool MarathonAndroid_P2GetState(MarathonTouchGamepadState* outState) {
    if (!outState || !g_connected.load(std::memory_order_acquire)) return false;
    std::lock_guard<std::mutex> lock(g_p2Mutex);
    *outState = g_p2State;
    return true;
}

void MarathonAndroid_P2SetRumble(uint16_t, uint16_t) {}
void MarathonAndroid_P2SetCharacterTheme(int theme) { g_theme.store(theme, std::memory_order_release); }
void MarathonAndroid_P2SetDedicatedScreenEnabled(bool enabled) { g_dedicatedScreen.store(enabled, std::memory_order_release); }
bool MarathonAndroid_P2GetDedicatedScreenEnabled(void) { return g_dedicatedScreen.load(std::memory_order_acquire); }
void MarathonAndroid_P2SetVideoQuality(int quality) { g_quality.store(quality, std::memory_order_release); }
int MarathonAndroid_P2GetVideoQuality(void) { return g_quality.load(std::memory_order_acquire); }
void MarathonAndroid_P2SetTVModeActive(bool tvMode) { g_tvLocked.store(tvMode, std::memory_order_release); }
bool MarathonAndroid_P2IsTVModeLocked(void) { return g_tvLocked.load(std::memory_order_acquire); }
void MarathonAndroid_P2SetDetectedSplitLayout(int layout) { g_splitLayout.store(layout, std::memory_order_release); }

int MarathonAndroid_P2GetActiveSplitLayout(void) {
    if (g_tvLocked.load() || !g_dedicatedScreen.load() || !g_connected.load()) {
        return MARATHON_P2_SPLIT_NONE;
    }
    return g_splitLayout.load(std::memory_order_acquire);
}

bool MarathonAndroid_P2NeedsVideoCapture(void) {
    return g_streaming.load(std::memory_order_acquire) && !g_tvLocked.load(std::memory_order_acquire);
}

} // extern "C"
