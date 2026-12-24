"""Test the zsh launcher in isolation. No GUI, npm install, or real dist changes."""
import os
from pathlib import Path
import re
import shutil
import signal
import subprocess
import tempfile
from urllib.request import urlopen

script = Path(__file__).resolve().parents[1] / "开始飞行.command"


def executable(name, source):
    path = Path(name)
    path.write_text("#!/bin/sh\nset -eu\n" + source + "\n")
    path.chmod(0o755)


def launch():
    return subprocess.Popen(["zsh", script.name], stdout=subprocess.PIPE, text=True,
                            env=env, start_new_session=True)


def stop(process):
    if process.poll() is None:
        os.killpg(process.pid, signal.SIGTERM)
    process.wait(timeout=10)


def address(process):
    line = process.stdout.readline()
    match = re.search(r"http://127\.0\.0\.1:\d+/", line)
    assert match, line
    return match[0]


def read(url):
    with urlopen(url, timeout=5) as response:
        assert response.version == 11 and response.headers["Cache-Control"] == "no-cache"
        return response.read()


with tempfile.TemporaryDirectory(prefix="inxiamen-launch-") as temp:
    os.chdir(temp)
    env = dict(os.environ, PATH=temp + os.pathsep + os.environ["PATH"])
    shutil.copy2(script, script.name)
    Path("webbrowser.py").write_text(
        "from pathlib import Path\ndef open(url): Path('opened.txt').write_text(url)\n")
    executable("npm", """test "$*" = 'run build'
cat src/label > dist/index.html
echo build >> builds.txt""")
    for name in ("src", "dist", "public", "node_modules/.bin"):
        Path(name).mkdir(parents=True)
    executable("node_modules/.bin/vite", "exit 1")
    for name in ("package.json", "package-lock.json", "node_modules/.package-lock.json",
                 "index.html", "vite.config.js", "src/label"):
        Path(name).touch()
    Path("dist/index.html").write_text("鹭岛飞行 A")
    first = launch()
    try:
        url = address(first)
        assert url == "http://127.0.0.1:5187/", "test requires free loopback port 5187"
        assert read(url).decode() == "鹭岛飞行 A"
        assert not Path("builds.txt").exists()
        Path("opened.txt").unlink(missing_ok=True)
        repeat = launch()
        try:
            assert repeat.wait(timeout=10) == 0
            assert Path("opened.txt").read_text().strip() == url
        finally:
            stop(repeat)
        Path("src/label").write_text("鹭岛飞行 B")
        os.utime("dist/index.html", (1, 1))
        rebuild = launch()
        try:
            assert rebuild.wait(timeout=10) == 0
        finally:
            stop(rebuild)
        assert read(url).decode() == "鹭岛飞行 B"
        assert Path("builds.txt").read_text() == "build\n"
        # Even matching HTML does not imply matching static resources.
        Path("dist/map.txt").write_text("map B")
        stale = Path("second")
        stale.mkdir()
        shutil.copy2(script, stale / script.name)
        (stale / "dist").mkdir()
        shutil.copy2("dist/index.html", stale / "dist/index.html")
        (stale / "dist/map.txt").write_text("map C")
        shutil.copy2("webbrowser.py", stale / "webbrowser.py")
        os.chdir(stale)
        other = launch()
        try:
            alt = address(other)
            assert alt != url and read(alt) == read(url)
            assert read(alt + "map.txt") == b"map C"
            assert read(url + "map.txt") == b"map B"
        finally:
            stop(other)
        print("PASS fresh build, reuse, rebuild and occupied port fallback")
    finally:
        stop(first)
        os.chdir(script.parent)
