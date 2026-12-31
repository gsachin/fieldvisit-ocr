"""Small ADB/UI-automator driver for capturing Android screenshots for the manual."""
from __future__ import annotations

import re
import subprocess
import time
import xml.etree.ElementTree as ET
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
SHOTS = REPO / "User_Manual" / "screenshots" / "mobile"
SHOTS.mkdir(parents=True, exist_ok=True)
PKG = "com.anitamedical.fieldvisit.debug"
ACTIVITY = f"{PKG}/com.anitamedical.fieldvisit.MainActivity"


def adb(*args: str, timeout: int = 40) -> subprocess.CompletedProcess:
    return subprocess.run(["adb", *args], capture_output=True, timeout=timeout)


def shell(*args: str, timeout: int = 40) -> str:
    return adb("shell", *args, timeout=timeout).stdout.decode("utf-8", "replace")


def start_app() -> None:
    adb("shell", "am", "start", "-n", ACTIVITY)


def force_stop() -> None:
    adb("shell", "am", "force-stop", PKG)


def clear_app() -> None:
    force_stop()
    adb("shell", "pm", "clear", PKG)


def dump(retries: int = 4):
    """Return list of visible nodes: dict(text, desc, cls, bounds, clickable)."""
    for attempt in range(retries):
        shell("rm", "-f", "/sdcard/ui.xml")
        out = adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", timeout=30)
        xml = adb("exec-out", "cat", "/sdcard/ui.xml", timeout=30).stdout
        if b"<hierarchy" in xml:
            try:
                root = ET.fromstring(xml.decode("utf-8", "replace"))
                nodes = []
                for n in root.iter("node"):
                    text = n.get("text") or ""
                    desc = n.get("content-desc") or ""
                    b = n.get("bounds") or ""
                    nums = [int(x) for x in re.findall(r"\d+", b)]
                    bounds = tuple(nums) if len(nums) == 4 else None
                    nodes.append(
                        {
                            "text": text,
                            "desc": desc,
                            "cls": n.get("class") or "",
                            "bounds": bounds,
                            "clickable": n.get("clickable") == "true",
                            "focused": n.get("focused") == "true",
                        }
                    )
                return nodes
            except ET.ParseError:
                pass
        time.sleep(1.2)
    return []


def visible_texts(nodes=None) -> list[str]:
    nodes = nodes if nodes is not None else dump()
    out = []
    for n in nodes:
        t = n["text"] or n["desc"]
        if t and t not in out:
            out.append(t)
    return out


def center(bounds):
    x1, y1, x2, y2 = bounds
    return (x1 + x2) // 2, (y1 + y2) // 2


def tap_xy(x: int, y: int, wait: float = 1.0) -> None:
    adb("shell", "input", "tap", str(x), str(y))
    time.sleep(wait)


def find(nodes, label: str, exact: bool = False):
    matches = []
    for n in nodes:
        for value in (n["text"], n["desc"]):
            if not value:
                continue
            if (value == label) if exact else (label.lower() in value.lower()):
                matches.append(n)
                break
    if not matches:
        return None
    # prefer clickable/smallest node
    matches.sort(key=lambda n: (0 if n["clickable"] else 1, n["bounds"][2] - n["bounds"][0] if n["bounds"] else 10**9))
    return matches[0]


def tap(label: str, exact: bool = False, wait: float = 1.2) -> bool:
    nodes = dump()
    node = find(nodes, label, exact)
    if not node or not node["bounds"]:
        print("tap: NOT FOUND", label, "| visible:", visible_texts(nodes)[:25])
        return False
    x, y = center(node["bounds"])
    tap_xy(x, y, wait)
    return True


def swipe_up(wait: float = 0.8) -> None:
    adb("shell", "input", "swipe", "540", "1800", "540", "600", "350")
    time.sleep(wait)


def swipe_down(wait: float = 0.8) -> None:
    adb("shell", "input", "swipe", "540", "700", "540", "1900", "350")
    time.sleep(wait)


def key(code: str, wait: float = 0.5) -> None:
    adb("shell", "input", "keyevent", code)
    time.sleep(wait)


def input_text(text: str) -> None:
    # adb input text uses %s for spaces
    escaped = text.replace(" ", "%s")
    adb("shell", "input", "text", escaped)
    time.sleep(0.5)


def ime_visible() -> bool:
    return "mInputShown=true" in shell("dumpsys input_method | grep mInputShown")


def hide_ime(wait: float = 0.8) -> None:
    if ime_visible():
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
        time.sleep(wait)


def clear_focused(wait: float = 0.4) -> None:
    adb("shell", "input", "keyevent", "KEYCODE_MOVE_END")
    for _ in range(60):
        adb("shell", "input", "keyevent", "KEYCODE_DEL")
    time.sleep(wait)


def fill_field(label: str, value: str, exact: bool = True, wait: float = 1.2) -> bool:
    if not tap(label, exact=exact, wait=wait):
        return False
    time.sleep(0.6)
    input_text(value)
    time.sleep(0.4)
    hide_ime()
    return True


def clear_and_fill(node_label: str, value: str, exact: bool = True) -> bool:
    if not tap(node_label, exact=exact, wait=1.2):
        return False
    time.sleep(0.4)
    clear_focused()
    input_text(value)
    time.sleep(0.4)
    hide_ime()
    return True


def shot(name: str, wait: float = 0.8) -> None:
    time.sleep(wait)
    data = adb("exec-out", "screencap", "-p", timeout=30).stdout
    path = SHOTS / f"{name}.png"
    path.write_bytes(data)
    texts = visible_texts(dump())
    print("shot", name, "|", " / ".join(texts[:8])[:160])


def back(wait: float = 1.0) -> None:
    key("KEYCODE_BACK", wait)


def show(tag: str = "") -> None:
    nodes = dump()
    print(f"--- {tag} ---")
    for n in nodes:
        if n["text"] or n["desc"]:
            print(repr(n["text"] or n["desc"]), n["bounds"], "clickable" if n["clickable"] else "")
