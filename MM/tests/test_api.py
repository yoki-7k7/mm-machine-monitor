from fastapi.testclient import TestClient
from server import app

c = TestClient(app)
HOT = {"thermal": {"max_c": 110}}

def test_pages():
    for url in ("/", "/dashboard.html", "/monitor"):
        assert c.get(url).status_code == 200

def test_score():
    assert c.post("/api/simulate", json={"temp": 110, "profile": "ga37"}).json()["level"] == "Critical"

def test_device_key(monkeypatch):
    monkeypatch.setenv("MM_DEVICE_KEY", "abc")
    assert c.post("/api/telemetry", json=HOT).status_code == 401
    assert c.post("/api/telemetry", json=HOT, headers={"X-MM-Key": "abc"}).status_code == 200

def test_bad_spectrum():
    bad = {"mpu": {"x": {"fft": {"spec_bin_hz": "a", "spectrum_g": [1]}}}}
    assert c.post("/api/telemetry", json=bad).status_code == 422

def test_firmware_header_and_gas(monkeypatch):
    monkeypatch.setenv("MM_DEVICE_KEY", "abc")
    r = c.post("/api/telemetry", json={"thermal": {"max_c": 30}, "mq9": {"alert": "danger"}}, headers={"X-API-Key": "abc"})
    assert r.status_code == 200 and r.json()["health_score"] <= 20
