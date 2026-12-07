"""Open the existing ExamOS file with an automatic, movable Windows clock.

Run with Python 3 and Tk on Windows. The paired tab owns the timer. This
process draws its deadline locally and exits when that tab disconnects.
"""
import ctypes
from ctypes import wintypes
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import math
import os
from pathlib import Path
import queue
import re
import secrets
import subprocess
import threading
import time
import tkinter as tk
import webbrowser


class ClockBridge(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), ClockRequest)
        self.token = secrets.token_hex(24)
        self.messages = queue.SimpleQueue()
        self.finished = threading.Event()
        self.lock = threading.Lock()
        self.stream = None
        self.sequence = -1


class ClockRequest(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # The private pairing URL should not be logged.

    def client(self, action):
        parts = self.path.split("/")
        if (len(parts) == 4 and parts[3] == action and
                self.headers.get("Host") == f"127.0.0.1:{self.server.server_port}" and
                self.headers.get("Origin") == "null" and
                re.fullmatch("[0-9a-f]{48}", parts[1]) and
                secrets.compare_digest(parts[1], self.server.token) and
                re.fullmatch("[0-9a-f-]{36}", parts[2])):
            return parts[2]
        self.send_error(403)
        return None

    def headers_for(self, code, mime="text/plain"):
        self.send_response(code)
        self.send_header("Content-Type", mime)
        self.send_header("Access-Control-Allow-Origin", "null")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")

    def do_OPTIONS(self):
        if not self.client(self.path.rsplit("/", 1)[-1]):
            return
        self.headers_for(204)
        self.send_header("Access-Control-Allow-Methods", "GET, POST")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true")
        self.end_headers()

    def do_GET(self):
        client_id = self.client("events")
        if not client_id:
            return
        connection = object()
        server = self.server
        with server.lock:
            server.stream = (client_id, connection)
            server.sequence = -1
            server.messages.put(("connected", None))
        try:
            self.headers_for(200, "text/event-stream")
            self.end_headers()
            while not server.finished.is_set():
                with server.lock:
                    if server.stream != (client_id, connection):
                        break
                self.wfile.write(b": clock connected\n\n")
                self.wfile.flush()
                server.finished.wait(1)
        except OSError:
            pass
        finally:
            with server.lock:
                if server.stream == (client_id, connection):
                    server.stream = None
                    server.messages.put(("disconnected", None))

    def do_POST(self):
        client_id = self.client("state")
        if not client_id:
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 512:
                raise ValueError()
            self.connection.settimeout(2)
            state = json.loads(self.rfile.read(length))
            if type(state) is not dict or type(state.get("show")) is not bool or type(state.get("sequence")) is not int:
                raise ValueError()
            if state["show"] and not (
                    state.get("label") in ("Focus", "Short break", "Long break") and
                    type(state.get("deadline")) is int and 0 < state["deadline"] < 10**14 and
                    type(state.get("duration")) is int and 0 < state["duration"] < 10**8):
                raise ValueError()
        except (ValueError, OSError):
            self.send_error(400)
            return
        with self.server.lock:
            if self.server.stream and self.server.stream[0] == client_id and state["sequence"] > self.server.sequence:
                self.server.sequence = state["sequence"]
                self.server.messages.put(("state", state))
        self.headers_for(204)
        self.end_headers()


class DeskClock:
    width, height = 238, 82

    def __init__(self, root, bridge):
        self.root, self.bridge = root, bridge
        self.state = None
        self.dismissed = False
        self.visible = False
        self.last_reading = None
        self.quit_after = time.monotonic() + 120
        root.withdraw()
        root.title("ExamOS desk clock")
        root.overrideredirect(True)
        root.attributes("-topmost", True)
        self.canvas = tk.Canvas(root, width=self.width, height=self.height, bg="#183b30", highlightthickness=0)
        self.canvas.pack()
        self.canvas.bind("<ButtonPress-1>", self.press)
        self.canvas.bind("<B1-Motion>", self.drag)
        self.drag_offset = None
        self.user32 = ctypes.windll.user32
        work = wintypes.RECT()
        self.user32.SystemParametersInfoW(48, 0, ctypes.byref(work), 0)
        self.x, self.y = work.right - self.width - 20, work.top + 30
        root.geometry(f"{self.width}x{self.height}+{self.x}+{self.y}")
        root.update_idletasks()
        self.user32.GetAncestor.restype = wintypes.HWND
        self.configure_window()
        self.tick()

    def configure_window(self):
        # Tk can replace the top-level wrapper when a withdrawn window is mapped.
        self.hwnd = wintypes.HWND(self.user32.GetAncestor(wintypes.HWND(self.root.winfo_id()), 2))
        style = self.user32.GetWindowLongW(self.hwnd, -20)
        self.user32.SetWindowLongW(self.hwnd, -20, (style | 0x08000000 | 0x80) & ~0x40000)

    def position(self):
        self.user32.SetWindowPos(self.hwnd, wintypes.HWND(-1), self.x, self.y, self.width, self.height, 0x0010)

    def press(self, event):
        if event.x > self.width - 28 and event.y < 30:
            self.dismissed = True
            self.hide()
        else:
            self.drag_offset = (event.x_root - self.x, event.y_root - self.y)

    def drag(self, event):
        if self.drag_offset and self.visible:
            self.x = event.x_root - self.drag_offset[0]
            self.y = event.y_root - self.drag_offset[1]
            self.position()

    def hide(self):
        if self.visible:
            self.root.withdraw()
        self.visible = False
        self.drag_offset = self.last_reading = None

    def draw(self, seconds):
        reading = (seconds, self.state["label"], self.state["duration"])
        if reading == self.last_reading:
            return
        self.last_reading = reading
        c = self.canvas
        c.delete("all")
        c.create_line(0, self.height - 2, self.width, self.height - 2, fill="#c8a46d", width=3)
        c.create_oval(13, 15, 65, 67, fill="#254b3b", outline="#607d68", width=3)
        arc = -359.9 * min(1, seconds / self.state["duration"])
        c.create_arc(13, 15, 65, 67, start=90, extent=arc, style="arc", outline="#deeb9c", width=3)
        for n in range(12):
            a = n * math.pi / 6
            c.create_line(39 + 19 * math.sin(a), 41 - 19 * math.cos(a),
                          39 + 22 * math.sin(a), 41 - 22 * math.cos(a), fill="#b8c692", width=1)
        angle = seconds % 60 * math.pi / 30
        c.create_line(39, 41, 39 + 16 * math.sin(angle), 41 - 16 * math.cos(angle), fill="#edb47b", width=2)
        c.create_oval(36, 38, 42, 44, fill="#f5d69a", outline="")
        c.create_text(78, 20, anchor="w", text="ExamOS / " + self.state["label"], fill="#d6e5b2", font=("Consolas", 9))
        c.create_text(76, 49, anchor="w", text=f"{seconds // 60:02}:{seconds % 60:02}",
                      fill="#f7f2dc", font=("Georgia", 28))
        c.create_text(self.width - 14, 14, text="×", fill="#d1ddca", font=("Segoe UI", 12))

    def tick(self):
        while not self.bridge.messages.empty():
            kind, state = self.bridge.messages.get()
            if kind == "state":
                self.state = state if state["show"] else None
                if self.state is None:
                    self.dismissed = False
            else:
                self.state = None
                self.dismissed = False
                self.quit_after = None if kind == "connected" else time.monotonic() + 8
        if self.quit_after is not None and time.monotonic() >= self.quit_after:
            self.root.destroy()
            return
        seconds = math.ceil(self.state["deadline"] / 1000 - time.time()) if self.state else 0
        if seconds > 0 and not self.dismissed:
            self.draw(seconds)
            if not self.visible:
                self.root.deiconify()
                self.root.update_idletasks()
                self.configure_window()
                self.position()
                self.visible = True
        else:
            self.hide()
        self.root.after(100, self.tick)


def open_workspace(url):
    # Pass the complete file URL directly to a browser. Shell file associations
    # can otherwise strip the pairing fragment when opening an .html file.
    path_buffer = ctypes.create_unicode_buffer(32768)
    length = wintypes.DWORD(len(path_buffer))
    ctypes.windll.shlwapi.AssocQueryStringW(0, 2, "https", "open", path_buffer, ctypes.byref(length))
    candidates = [Path(path_buffer.value)]
    for key in ("PROGRAMFILES", "PROGRAMFILES(X86)", "LOCALAPPDATA"):
        if root := os.environ.get(key):
            candidates.extend((Path(root, "Google/Chrome/Application/chrome.exe"),
                               Path(root, "Microsoft/Edge/Application/msedge.exe")))
    for browser in candidates:
        if browser.name.lower() in {"chrome.exe", "msedge.exe", "firefox.exe", "brave.exe", "vivaldi.exe", "opera.exe"} and browser.is_file():
            subprocess.Popen([str(browser), url])
            return
    webbrowser.open(url)


def main():
    ctypes.windll.user32.SetProcessDPIAware()
    bridge = ClockBridge()
    root = tk.Tk()
    DeskClock(root, bridge)
    threading.Thread(target=bridge.serve_forever, daemon=True).start()
    page = Path(__file__).with_name("index.html").resolve().as_uri()
    url = f"{page}#desk-clock={bridge.server_port}.{bridge.token}"
    try:
        open_workspace(url)
        root.mainloop()
    finally:
        bridge.finished.set()
        bridge.shutdown()
        bridge.server_close()


if __name__ == "__main__":
    main()
