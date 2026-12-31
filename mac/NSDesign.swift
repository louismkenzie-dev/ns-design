// NS Design for Mac: the window around the local app.
// It starts the NS Design server that lives in the folder this app was built from, shows it in its own window,
// and stops it again when you quit. Built on this Mac by "Install NS Design.command" (mac/build.sh).
import Cocoa
import WebKit

let night = NSColor(srgbRed: 6.0 / 255.0, green: 13.0 / 255.0, blue: 11.0 / 255.0, alpha: 1)

/// A one-line text file the build step put inside the app (where the NS Design folder is, where Node is).
func resourceText(_ name: String) -> String? {
    guard let url = Bundle.main.url(forResource: name, withExtension: "txt"),
          let text = try? String(contentsOf: url, encoding: .utf8) else { return nil }
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty ? nil : trimmed
}

func escapeHTML(_ text: String) -> String {
    return text.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;")
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    private var server: Process?
    private var log = ""
    private var ready = false
    private var home = ""
    private var address = ""
    private var triedOwnServer = false

    // MARK: start

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMenu()
        buildWindow()
        show("Starting NS Design", "This takes a second or two.")
        NSApp.activate(ignoringOtherApps: true)

        guard let folder = resourceText("home"), FileManager.default.fileExists(atPath: folder + "/server.mjs") else {
            show("NS Design cannot find its folder", "The app was built from a folder that has since moved or been renamed. Open the NS Design folder and double-click \u{201C}Install NS Design.command\u{201D} to rebuild the app.")
            return
        }
        home = folder
        if let url = alreadyRunning() {
            // Someone started NS Design another way (the .command file, say). Use that one and leave it running on quit.
            address = url
            ready = true
            load(url)
        } else {
            startServer()
        }
    }

    /// The address of an NS Design that is already running from the same folder, if there is one.
    private func alreadyRunning() -> String? {
        let file = home + "/.runtime.json"
        guard let data = FileManager.default.contents(atPath: file),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              let pid = json["pid"] as? Int, let url = json["url"] as? String else { return nil }
        return kill(pid_t(pid), 0) == 0 ? url : nil
    }

    private func findNode() -> String? {
        let fm = FileManager.default
        let user = NSHomeDirectory()
        var candidates: [String] = []
        if let built = resourceText("node") { candidates.append(built) }
        candidates += ["/opt/homebrew/bin/node", "/usr/local/bin/node", user + "/.volta/bin/node", user + "/.local/bin/node", user + "/.bun/bin/node"]
        let nvm = user + "/.nvm/versions/node"
        if let versions = try? fm.contentsOfDirectory(atPath: nvm) {
            for version in versions.sorted(by: { $0.compare($1, options: .numeric) == .orderedDescending }) {
                candidates.append(nvm + "/" + version + "/bin/node")
            }
        }
        if let found = candidates.first(where: { fm.isExecutableFile(atPath: $0) }) { return found }

        // Last resort: ask a login shell where it is.
        let shell = Process()
        shell.executableURL = URL(fileURLWithPath: "/bin/zsh")
        shell.arguments = ["-lc", "command -v node"]
        let out = Pipe()
        shell.standardOutput = out
        shell.standardError = Pipe()
        guard (try? shell.run()) != nil else { return nil }
        shell.waitUntilExit()
        let text = String(data: out.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? ""
        let line = (text.split(separator: "\n").last.map(String.init) ?? "").trimmingCharacters(in: .whitespaces)
        return fm.isExecutableFile(atPath: line) ? line : nil
    }

    private func startServer() {
        triedOwnServer = true
        guard let node = findNode() else {
            show("Node.js is needed", "NS Design runs on Node.js, which was not found on this Mac. Install it from nodejs.org, then open NS Design again.")
            return
        }
        let process = Process()
        process.executableURL = URL(fileURLWithPath: node)
        process.arguments = [home + "/server.mjs", "--no-open"]
        process.currentDirectoryURL = URL(fileURLWithPath: home)

        // Apps opened from the Dock get a bare PATH, so add the places tools usually live.
        var env = ProcessInfo.processInfo.environment
        let user = NSHomeDirectory()
        let extra = [(node as NSString).deletingLastPathComponent, user + "/.local/bin", user + "/.claude/local", "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/sbin"]
        let current = (env["PATH"] ?? "").split(separator: ":").map(String.init)
        var seen = Set<String>()
        env["PATH"] = (extra + current).filter { !$0.isEmpty && seen.insert($0).inserted }.joined(separator: ":")
        process.environment = env

        let pipe = Pipe()
        process.standardOutput = pipe
        process.standardError = pipe
        pipe.fileHandleForReading.readabilityHandler = { [weak self] handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            guard let text = String(data: data, encoding: .utf8) else { return }
            DispatchQueue.main.async { self?.serverSaid(text) }
        }
        process.terminationHandler = { [weak self] finished in
            let status = finished.terminationStatus
            DispatchQueue.main.async { self?.serverStopped(status) }
        }
        do {
            try process.run()
            server = process
        } catch {
            show("NS Design could not start", error.localizedDescription)
        }
    }

    private func serverSaid(_ text: String) {
        log += text
        if log.count > 6000 { log = String(log.suffix(6000)) }
        guard !ready else { return }
        for line in log.split(separator: "\n") where line.hasPrefix("NSD_READY ") {
            address = String(line.dropFirst("NSD_READY ".count)).trimmingCharacters(in: .whitespaces)
            ready = true
            load(address)
            return
        }
    }

    private func serverStopped(_ status: Int32) {
        server = nil
        if ready {
            ready = false
            show("NS Design stopped", "The part of NS Design that does the work has stopped. Quit and open NS Design again. Nothing you made is lost.")
        } else {
            let tail = log.split(separator: "\n").suffix(6).joined(separator: "\n")
            show("NS Design could not start", tail.isEmpty ? "It stopped straight away (code \(status))." : tail)
        }
    }

    // MARK: the window

    private func buildWindow() {
        let config = WKWebViewConfiguration()
        config.preferences.setValue(true, forKey: "developerExtrasEnabled")
        web = WKWebView(frame: .zero, configuration: config)
        web.uiDelegate = self
        web.navigationDelegate = self
        web.setValue(false, forKey: "drawsBackground")
        if #available(macOS 12.0, *) { web.underPageBackgroundColor = night }

        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1440, height: 900)
        let size = NSSize(width: min(1520, screen.width - 60), height: min(980, screen.height - 40))
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size), styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "NS Design"
        window.titlebarAppearsTransparent = true
        window.backgroundColor = night
        window.appearance = NSAppearance(named: .darkAqua)
        window.minSize = NSSize(width: 880, height: 600)
        window.isReleasedWhenClosed = false
        window.contentView = web
        window.center()
        window.setFrameAutosaveName("NSDesignMain")
        window.delegate = self
        window.makeKeyAndOrderFront(nil)
    }

    private func load(_ url: String) {
        guard let target = URL(string: url) else { return }
        web.load(URLRequest(url: target))
    }

    private func show(_ title: String, _ detail: String) {
        let html = """
        <!doctype html><meta charset="utf-8"><style>
        html,body{height:100%;margin:0;background:#060D0B;color:#E9FFF3;font:15px/1.5 -apple-system,BlinkMacSystemFont,sans-serif}
        main{height:100%;display:grid;place-content:center;justify-items:center;gap:10px;text-align:center;padding:40px}
        i{width:10px;height:10px;border-radius:50%;background:#78FFB5;animation:b 1.4s ease-in-out infinite}
        h1{font-size:19px;font-weight:600;letter-spacing:-.02em;margin:8px 0 0}
        p{margin:0;max-width:46ch;color:#9fb8ab;white-space:pre-wrap}
        @keyframes b{50%{opacity:.25}}
        @media (prefers-reduced-motion: reduce){i{animation:none}}
        </style><main><i></i><h1>\(escapeHTML(title))</h1><p>\(escapeHTML(detail))</p></main>
        """
        web.loadHTMLString(html, baseURL: nil)
    }

    // Closing the window is the same as quitting, and quitting asks first if a step is still running.
    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard ready else { return .terminateNow }
        web.evaluateJavaScript("!!document.querySelector('.runbar.running')") { result, _ in
            let working = (result as? Bool) ?? false
            if !working {
                NSApp.reply(toApplicationShouldTerminate: true)
                return
            }
            let alert = NSAlert()
            alert.messageText = "A step is still running"
            alert.informativeText = "Quitting now stops it. Everything it has made so far is kept."
            alert.addButton(withTitle: "Keep working")
            alert.addButton(withTitle: "Stop and quit")
            let stay = alert.runModal() == .alertFirstButtonReturn
            NSApp.reply(toApplicationShouldTerminate: !stay)
        }
        return .terminateLater
    }

    func applicationWillTerminate(_ notification: Notification) {
        // Only stop a server this app started. One started another way is left alone.
        if let process = server, process.isRunning { process.terminate() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return true
    }

    // MARK: the page

    // File pickers ("Choose pictures") need the Mac's own open panel.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.beginSheetModal(for: window) { response in
            completionHandler(response == .OK ? panel.urls : nil)
        }
    }

    // Links that would open a new window go to the normal browser instead.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { NSWorkspace.shared.open(url) }
        return nil
    }

    // The window only ever shows NS Design itself. Anything else opens in the normal browser.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let url = navigationAction.request.url, let scheme = url.scheme, scheme == "http" || scheme == "https",
           navigationAction.targetFrame?.isMainFrame == true, url.host != "127.0.0.1", url.host != "localhost" {
            NSWorkspace.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    // A leftover note from an NS Design that is no longer running: start our own instead.
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if server == nil && !triedOwnServer && !home.isEmpty {
            ready = false
            startServer()
        }
    }

    // MARK: menus (the Edit menu is what makes copy and paste work inside the window)

    @objc func reloadPage(_ sender: Any?) {
        if ready { load(address) }
    }
    @objc func zoomInPage(_ sender: Any?) { web.pageZoom = min(web.pageZoom + 0.1, 2.0) }
    @objc func zoomOutPage(_ sender: Any?) { web.pageZoom = max(web.pageZoom - 0.1, 0.6) }
    @objc func zoomResetPage(_ sender: Any?) { web.pageZoom = 1.0 }
    @objc func showFolder(_ sender: Any?) {
        if !home.isEmpty { NSWorkspace.shared.open(URL(fileURLWithPath: home + "/brands")) }
    }

    private func buildMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About NS Design", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Hide NS Design", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let others = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        others.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit NS Design", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        main.addItem(appItem)

        let fileItem = NSMenuItem()
        let fileMenu = NSMenu(title: "File")
        fileMenu.addItem(withTitle: "Show Brands in Finder", action: #selector(showFolder(_:)), keyEquivalent: "")
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        fileItem.submenu = fileMenu
        main.addItem(fileItem)

        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        main.addItem(editItem)

        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Reload", action: #selector(reloadPage(_:)), keyEquivalent: "r")
        viewMenu.addItem(NSMenuItem.separator())
        viewMenu.addItem(withTitle: "Actual Size", action: #selector(zoomResetPage(_:)), keyEquivalent: "0")
        viewMenu.addItem(withTitle: "Zoom In", action: #selector(zoomInPage(_:)), keyEquivalent: "+")
        viewMenu.addItem(withTitle: "Zoom Out", action: #selector(zoomOutPage(_:)), keyEquivalent: "-")
        viewMenu.addItem(NSMenuItem.separator())
        let full = viewMenu.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        full.keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = viewMenu
        main.addItem(viewItem)

        let windowItem = NSMenuItem()
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowItem.submenu = windowMenu
        main.addItem(windowItem)

        NSApp.mainMenu = main
        NSApp.windowsMenu = windowMenu
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
