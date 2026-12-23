// A local, offscreen WebKit test. Run from the project root on macOS.
// swift tests/webkit.swift
import Cocoa
import WebKit

let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let js = try String(contentsOfFile: "main.js", encoding: .utf8)
let css = try String(contentsOfFile: "styles.css", encoding: .utf8)
let tests = try String(contentsOfFile: "tests/webkit.js", encoding: .utf8)
let html = """
<!doctype html><html lang="ko"><meta charset="utf-8">
<style>
* { box-sizing: border-box; }
body{margin:0; --text-normal:#2a2a2a;--background-primary:white;--background-modifier-border:#dadde3}
#host{width:820px;height:680px;overflow:hidden}
#root{height:100%;overflow:auto;padding:28px;font:19px/1.8 -apple-system}
\(css)
</style>
<div id="host"><div id="root"><div class="pm-section"><p>책을 읽다 기억하고 싶은 문장이 나오면, 그 위에 가볍게 밑줄을 그어 보세요. 그 문장을 고른 이유도 짧게 남길 수 있습니다. 여백이 좁아서 줄이 바뀌어도 글자를 따라 색이 이어집니다. 마지막 구절입니다.</p></div></div></div>
<script>
window.onerror=(msg,url,line,col,error)=>{ document.title="ERROR "+msg+" on line "+line }
</script><script>
const module = {}
function require(name) {return { getLanguage:()=>"en",Plugin:class{},Modal:class{},PluginSettingTab:class{},Notice:class{},setIcon:()=>{} } }
\(js)
\(tests)
</script>
</html>
"""
let config = WKWebViewConfiguration()
config.websiteDataStore = WKWebsiteDataStore.nonPersistent()
let view = WKWebView(frame: NSRect(x:0,y:0,width:820,height:680),configuration:config)
let webWindow = NSWindow(contentRect: view.frame, styleMask: [.borderless], backing: .buffered, defer: false)
webWindow.contentView = view
class Runner: NSObject, WKNavigationDelegate {
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        poll(webView)
    }
    func poll(_ webView: WKWebView) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
            webView.evaluateJavaScript("document.title") { result, error in
                if (result as? String) == "" { self.poll(webView); return }
                print((result as? String) ?? String(describing:error))
                exit((result as? String)?.hasPrefix("PASS") == true ? 0 : 1)
            }
        }
    }
}
let runner = Runner()
view.navigationDelegate = runner
view.loadHTMLString(html, baseURL:nil)
DispatchQueue.main.asyncAfter(deadline: .now()+18) { print("WebKit timed out"); exit(1) }
app.run()
