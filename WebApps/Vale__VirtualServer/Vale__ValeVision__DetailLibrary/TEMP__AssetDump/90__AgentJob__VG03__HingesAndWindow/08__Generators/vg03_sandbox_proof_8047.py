import json
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright

PORT = 8047
BASE = f"http://localhost:{PORT}/detail-library/"
OUT_DIR = Path(r"D:\10_CoreLib__ValeCodebase\WebApps\Vale__VirtualServer\Vale__ValeVision__DetailLibrary\TEMP__AssetDump\90__AgentJob__VG03__HingesAndWindow\04__Captures")
OUT_DIR.mkdir(parents=True, exist_ok=True)

def get_status():
    with urllib.request.urlopen(f"http://localhost:{PORT}/_testserver/api/status", timeout=10) as r:
        return json.loads(r.read().decode("utf-8"))

def main():
    status = get_status()
    sb = status["Sandbox"]
    acc = next(a for a in sb["Accounts"] if a["Level"].lower() == "appadmin")
    report = {"port": PORT, "shots": [], "all_404s": [], "all_console_errors": []}

    with sync_playwright() as p:
        browser = p.chromium.launch(
            channel="msedge",
            headless=True,
            args=["--use-gl=angle", "--use-angle=d3d11", "--enable-webgl", "--ignore-gpu-blocklist"]
        )
        ctx = browser.new_context(viewport={"width": 1440, "height": 960})
        page = ctx.new_page()

        cur_errors = []
        cur_404s = []
        page.on("console", lambda m: cur_errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: cur_errors.append(str(e)))
        page.on("response", lambda r: cur_404s.append(f"{r.status} {r.url}") if r.status >= 400 and "/accounts/me" not in r.url and "favicon" not in r.url else None)

        page.goto(f"http://localhost:{PORT}/_testserver/api/status", wait_until="domcontentloaded", timeout=15000)
        login_status = page.evaluate(
            """async ([url, email, pw]) => {
                const r = await fetch(url, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email, password:pw})});
                return r.status;
            }""",
            [f"{BASE}api/accounts/login", acc["Email"], sb["Password"]]
        )
        report["login_status"] = login_status

        def open_detail(vale_id):
            cur_errors.clear()
            cur_404s.clear()
            page.goto(f"{BASE}?detail={vale_id}", wait_until="domcontentloaded", timeout=45000)
            deadline = time.time() + 45.0
            st = None
            while time.time() < deadline:
                st = page.evaluate("() => window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null")
                if st and st.get("activeValeId") == vale_id and (st.get("meshCount") or 0) > 0:
                    break
                time.sleep(0.35)
            time.sleep(1.0)
            st = page.evaluate("() => window.__Na__DetailLibrary__McpBridge ? window.__Na__DetailLibrary__McpBridge.getState() : null")
            audit_txt = page.evaluate("() => { const b = document.querySelector('.na-dl-audit-badge, [class*=\"audit\"]'); return b ? b.textContent.trim() : ''; }")
            return st, audit_txt

        def snap(name, st, audit_txt=""):
            fp = OUT_DIR / name
            page.screenshot(path=str(fp), type="png")
            report["shots"].append({
                "file": str(fp),
                "bytes": fp.stat().st_size,
                "activeValeId": st.get("activeValeId") if st else None,
                "meshCount": st.get("meshCount") if st else None,
                "joints": st.get("kinematics", {}).get("joints") if st else None,
                "sectionEnabled": st.get("sectionEnabled") if st else None,
                "auditBadge": audit_txt,
                "errors": list(cur_errors),
                "http404s": list(cur_404s),
            })
            report["all_404s"].extend(cur_404s)
            report["all_console_errors"].extend(cur_errors)

        # 1. 21_1002 Top-Hung
        st, aud = open_detail("21_1002")
        snap("VG03__Sandbox8047__21_1002__Closed__.png", st, aud)

        st = page.evaluate("() => { window.__Na__DetailLibrary__McpBridge.setJointValue('JNT-ROT-01', 45); return window.__Na__DetailLibrary__McpBridge.getState(); }")
        time.sleep(0.8)
        snap("VG03__Sandbox8047__21_1002__Open45__.png", st, aud)

        st = page.evaluate("""() => {
            const b = window.__Na__DetailLibrary__McpBridge;
            b.setJointValue('JNT-ROT-01', 0);
            b.setExplode(0.65);
            if (b.selectNode) b.selectNode('20_1015', 'ghost', true);
            return b.getState();
        }""")
        time.sleep(0.8)
        snap("VG03__Sandbox8047__21_1002__ExplodedOutliner__.png", st, aud)

        st = page.evaluate("""() => {
            const b = window.__Na__DetailLibrary__McpBridge;
            b.setExplode(0);
            if (b.selectNode) b.selectNode('', 'highlight', false);
            b.setSection(true, 'X', 0.5, false);
            return b.getState();
        }""")
        time.sleep(0.8)
        snap("VG03__Sandbox8047__21_1002__SectionCutX__.png", st, aud)

        # 2. 21_1001 Side-Hung
        st, aud = open_detail("21_1001")
        snap("VG03__Sandbox8047__21_1001__Closed__.png", st, aud)

        st = page.evaluate("() => { window.__Na__DetailLibrary__McpBridge.setJointValue('JNT-ROT-01', 65); return window.__Na__DetailLibrary__McpBridge.getState(); }")
        time.sleep(0.8)
        snap("VG03__Sandbox8047__21_1001__Open65__.png", st, aud)

        st = page.evaluate("""() => {
            const b = window.__Na__DetailLibrary__McpBridge;
            b.setJointValue('JNT-ROT-01', 0);
            b.setSection(true, 'Y', 0.55, false);
            return b.getState();
        }""")
        time.sleep(0.8)
        snap("VG03__Sandbox8047__21_1001__SectionCutPlan__.png", st, aud)

        # 3. Solo Hinges (30_1005 Hero Urn & 30_1002 Surveyed Casement)
        st, aud = open_detail("30_1005")
        snap("VG03__Sandbox8047__30_1005__UrnDoorHinge__.png", st, aud)

        st, aud = open_detail("30_1002")
        snap("VG03__Sandbox8047__30_1002__CasementHinge__.png", st, aud)

        browser.close()

    rep_path = OUT_DIR.parent / "06__Reports" / "VG03__Sandbox8047__ProofReport__.json"
    rep_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
    print(json.dumps({
        "login_status": report["login_status"],
        "shot_count": len(report["shots"]),
        "total_404s": len(report["all_404s"]),
        "total_console_errors": len(report["all_console_errors"]),
        "summary": [(Path(s["file"]).name, s["meshCount"], s["auditBadge"], len(s["http404s"])) for s in report["shots"]],
        "http404_sample": report["all_404s"][:5]
    }, indent=2))

if __name__ == "__main__":
    main()
