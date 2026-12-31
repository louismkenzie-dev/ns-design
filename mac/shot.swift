// NS Design camera for macOS.
// Photographs a local HTML page with WebKit so what was built can be compared with a reference.
// Built once by the app with the Xcode already on the Mac:  xcrun swiftc -swift-version 5 -O -o nsd-shot shot.swift
//
// usage: nsd-shot <page.html> <out.png> <width> <height or 0 for the full page> <wait in ms> <folder the page may read>

import AppKit
import WebKit

func stop(_ message: String, _ code: Int32) -> Never {
    FileHandle.standardError.write((message + "\n").data(using: .utf8)!)
    exit(code)
}

final class Shooter: NSObject, WKNavigationDelegate {
    private let page: URL
    private let out: URL
    private let readDir: URL
    private let width: CGFloat
    private let fixedHeight: CGFloat
    private let wait: Double
    private let webView: WKWebView
    private let window: NSWindow
    private var finished = false

    init(page: URL, out: URL, readDir: URL, width: CGFloat, fixedHeight: CGFloat, wait: Double) {
        self.page = page
        self.out = out
        self.readDir = readDir
        self.width = width
        self.fixedHeight = fixedHeight
        self.wait = wait
        let startHeight = fixedHeight > 0 ? fixedHeight : 900
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: width, height: startHeight), configuration: config)
        window = NSWindow(
            contentRect: NSRect(x: -20000, y: -20000, width: width, height: startHeight),
            styleMask: [.borderless], backing: .buffered, defer: false)
        super.init()
        window.isReleasedWhenClosed = false
        window.contentView = webView
        webView.navigationDelegate = self
    }

    func start() {
        webView.loadFileURL(page, allowingReadAccessTo: readDir)
        DispatchQueue.main.asyncAfter(deadline: .now() + 40) { [weak self] in
            if self?.finished == false { stop("timed out loading the page", 3) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        DispatchQueue.main.asyncAfter(deadline: .now() + wait) { self.measure() }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        stop("the page failed to load: \(error.localizedDescription)", 4)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        stop("the page failed to load: \(error.localizedDescription)", 4)
    }

    private func measure() {
        if fixedHeight > 0 {
            snapshot(height: fixedHeight)
            return
        }
        // A page taller than the starting window reports its full height. A shorter one would report the window
        // itself (900), so for those the lowest edge of anything on the page is used, and a small part is not
        // photographed as a speck in an empty sheet.
        let script = """
        (function () {
          var d = document.documentElement, b = document.body;
          var full = Math.max(d.scrollHeight, b ? b.scrollHeight : 0);
          if (!b || full > window.innerHeight + 1) return Math.ceil(full);
          var low = b.getBoundingClientRect().bottom;
          var all = b.getElementsByTagName('*');
          for (var i = 0; i < all.length && i < 5000; i++) {
            var r = all[i].getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.bottom > low) low = r.bottom;
          }
          var gap = parseFloat(getComputedStyle(b).marginBottom) || 0;
          return Math.ceil(Math.min(full, low + window.scrollY + gap));
        })()
        """
        webView.evaluateJavaScript(script) { value, _ in
            var height: CGFloat = 900
            if let number = value as? NSNumber { height = CGFloat(truncating: number) }
            height = min(max(height, 200), 6000)
            self.window.setContentSize(NSSize(width: self.width, height: height))
            self.webView.frame = NSRect(x: 0, y: 0, width: self.width, height: height)
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.snapshot(height: height) }
        }
    }

    private func snapshot(height: CGFloat) {
        let config = WKSnapshotConfiguration()
        config.rect = CGRect(x: 0, y: 0, width: width, height: height)
        config.afterScreenUpdates = true
        webView.takeSnapshot(with: config) { image, error in
            guard let image = image,
                  let tiff = image.tiffRepresentation,
                  let rep = NSBitmapImageRep(data: tiff),
                  let png = rep.representation(using: .png, properties: [:])
            else {
                stop("could not take the picture: \(error?.localizedDescription ?? "no image came back")", 2)
            }
            do {
                try png.write(to: self.out)
            } catch {
                stop("could not save the picture: \(error.localizedDescription)", 2)
            }
            self.finished = true
            exit(0)
        }
    }
}

let arguments = CommandLine.arguments
if arguments.count < 7 {
    stop("usage: nsd-shot <page.html> <out.png> <width> <height|0> <waitMs> <readDir>", 64)
}

let shooter = Shooter(
    page: URL(fileURLWithPath: arguments[1]),
    out: URL(fileURLWithPath: arguments[2]),
    readDir: URL(fileURLWithPath: arguments[6], isDirectory: true),
    width: CGFloat(Double(arguments[3]) ?? 900),
    fixedHeight: CGFloat(Double(arguments[4]) ?? 0),
    wait: (Double(arguments[5]) ?? 600) / 1000)

let application = NSApplication.shared
application.setActivationPolicy(.accessory)
shooter.start()
application.run()
