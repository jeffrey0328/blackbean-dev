"""Run over SSH with python3 - <binary> in a disposable home."""
import base64
import http.client
import json
import socket
import subprocess
import sys
import tempfile
import urllib.parse
from pathlib import Path


cli = Path(sys.argv[1]).resolve(strict=True)
registrations = {
    file: file.read_bytes()
    for directory in [".blackbean/state", ".local/state/opencode"]
    for file in (Path.home() / directory).glob("service*.json")
}
root = Path(tempfile.mkdtemp(prefix="bean-probe-"))
env = dict(HOME=str(root), PATH="/usr/local/bin:/usr/bin:/bin", TMPDIR=str(root), LANG="C.UTF-8")


def service(*args):
    subprocess.run(
        [cli, "service", *args], cwd=root, env=env, check=True,
        timeout=40, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )


with socket.socket() as sock:
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]

service("set", "port", str(port))
service("start")
try:
    reg = json.loads(next((root / ".blackbean/state").glob("service*.json")).read_text())
    assert Path("/proc", str(reg["pid"]), "exe").resolve() == cli
    url = urllib.parse.urlsplit(reg["url"])
    assert url.hostname == "127.0.0.1" and url.port == port and reg["password"]
    auth = base64.b64encode(("opencode:" + reg["password"]).encode()).decode()
    print("Isolated service", reg["version"])

    def check(method, path, anonymous=False):
        conn = http.client.HTTPConnection(url.hostname, port, timeout=30)
        headers = {} if anonymous else {"Authorization": "Basic " + auth}
        conn.request(method, "/api/" + path, headers=headers)
        response = conn.getresponse()
        data = response.read()
        conn.close()
        print(method, path.split("?")[0], response.status, flush=True)
        assert response.status == (401 if anonymous else 200)
        return None if anonymous else json.loads(data)

    check("GET", "info", True)
    check("GET", "info")
    check("GET", "project")
    check("GET", "session")
    models = check("GET", "model?directory=" + urllib.parse.quote(str(root)))
    print("Model response", list(models.keys()) if isinstance(models, dict) else len(models))
    path = "experimental/project/unassigned"
    directory = Path(check("GET", path)["directory"])
    assert directory.is_relative_to(root)
    assert Path(check("POST", path)["directory"]) == directory and directory.is_dir()
    conversation = Path(check("POST", path + "/conversation")["directory"])
    assert conversation.is_relative_to(directory) and conversation.is_dir()
finally:
    service("stop")
    for file, original in registrations.items():
        assert file.read_bytes() == original and Path("/proc", str(json.loads(original)["pid"])).exists()
    print("Original registrations and processes intact")
