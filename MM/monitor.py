"""Rule-based health score for ESP32 telemetry. Not a trained model."""
import os
import secrets
import time
from fastapi import APIRouter, Body, Header, HTTPException, Request

router = APIRouter(prefix="/api")
# (warning, critical)
PROFILES = {
    "generic": {"name": "Generic (ESP32 code limits)", "temp": (65, 85), "piezo": (560, 800), "vib": (4.5, 7.1), "gas": (1.8, 2.6), "ppm": (25, 50)},
    "ga37": {"name": "Atlas Copco GA 37 (flexible base)", "temp": (85, 105), "piezo": (560, 800), "vib": (4.5, 7.1), "gas": (1.8, 2.6), "ppm": (25, 50)},
    "ga37r": {"name": "Atlas Copco GA 37 (rigid base)", "temp": (85, 105), "piezo": (560, 800), "vib": (2.8, 4.5), "gas": (1.8, 2.6), "ppm": (25, 50)},
}
LABEL = {"temp": ("Surface temperature", "°C"), "piezo": ("Piezo RMS", "mV"), "vib": ("Vibration velocity", "mm/s"), "gas": ("MQ-9 voltage", "V"), "ppm": ("CO", "ppm")}
CAUSES = {
    "temp": "check cooling air, room ventilation, oil level and whether the oil cooler is dirty or clogged",
    "piezo": "check bearings, gears and loose parts", "vib": "check mounting bolts, alignment and balance",
    "ppm": "ventilate, stop and look for burning oil or insulation", "gas": "ventilate, switch off ignition sources and look for leaks",
}
STATE = {"profile": "ga37", "latest": None}

def sub(v, w, c):
    n = 0.6 * w
    if v <= n: return 100 - 10 * max(v, 0) / n
    if v < w: return 89 - 24 * (v - n) / (w - n)
    if v < c: return 64 - 24 * (v - w) / (c - w)
    return 20

def assess(values, profile):
    p = PROFILES.get(profile, PROFILES["generic"])
    scores, reasons = [], []
    for k, (label, unit) in LABEL.items():
        v = values.get(k)
        if v is None:
            if k == "temp":
                scores.append(50); reasons.append("No temperature reading: check the MLX90614.")
            continue
        w, c = p[k]
        scores.append(sub(float(v), w, c))
        if v >= w:
            reasons.append(f"{label} {v:g} {unit} is {'critical' if v >= c else 'high'} (limits {w}/{c}): {CAUSES[k]}.")
    def over(k):
        return values.get(k) is not None and values[k] >= p[k][0]
    if over("temp") and (over("ppm") or over("gas")):
        reasons.insert(0, "Likely thermal stress or burning oil: temperature and gas are both high.")
    elif over("vib") and not over("temp"):
        reasons.insert(0, "Likely mechanical problem (bearing, alignment or mounting): vibration is high, temperature is normal.")
    score = max(1, min(100, round(min(scores)))) if scores else 50
    level = "Ideal" if score >= 90 else "Good" if score >= 65 else "Warning" if score >= 40 else "Critical"
    return {"health_score": score, "level": level, "message": reasons[0] if reasons else "All readings are within limits.",
            "reasons": reasons, "values": values, "limits": {k: p[k] for k in LABEL}, "profile": p["name"]}

def velocity(data):
    """Approximate mm/s RMS (10-127 Hz) from the ESP32 acceleration spectrum, worst axis."""
    worst = None
    for axis in "xyz":
        fft = ((data.get("mpu") or {}).get(axis) or {}).get("fft") or {}
        step, spec = fft.get("spec_bin_hz"), fft.get("spectrum_g")
        if not step or not spec: continue
        total = sum((a * 9806.65 / (2 * 3.14159 * (i + 0.5) * step)) ** 2 / 2 for i, a in enumerate(spec) if (i + 0.5) * step >= 10)
        worst = max(worst or 0, round((total / 1.5) ** 0.5, 2))
    return worst

def safe_velocity(data):
    try:
        return velocity(data)
    except (TypeError, ValueError, AttributeError, ZeroDivisionError, OverflowError):
        raise HTTPException(422, "bad vibration spectrum")

def num(d, *path):
    for key in path:
        d = d.get(key) if isinstance(d, dict) else None
    return d if isinstance(d, (int, float)) else None

@router.post("/telemetry")
def telemetry(data: dict = Body(...), x_mm_key: str = Header(""), x_api_key: str = Header("")):
    key = os.environ.get("MM_DEVICE_KEY", "")
    if key and not secrets.compare_digest((x_mm_key or x_api_key).encode(), key.encode()):
        raise HTTPException(401, "wrong or missing device key")
    values = {"temp": num(data, "thermal", "max_c"), "piezo": num(data, "piezo", "time", "rms_mv"),
              "vib": safe_velocity(data), "gas": num(data, "mq9", "voltage_v"), "ppm": num(data, "mq9", "ppm")}
    result = assess(values, STATE["profile"])
    if isinstance(data.get("mq9"), dict) and data["mq9"].get("alert") == "danger":
        result.update(health_score=20, level="Critical", message="Gas danger reported by the ESP32: ventilate and check for leaks.")
        result["reasons"].insert(0, result["message"])
    STATE["latest"] = {**result, "raw": data, "time": time.time()}
    return {"health_score": result["health_score"], "message": result["message"][:80]}

@router.post("/profile/{name}")
def set_profile(name: str, request: Request):
    if os.environ.get("K_SERVICE") or request.client.host not in ("127.0.0.1", "::1", "testclient"):
        raise HTTPException(403, "change the profile from the server computer")
    if name in PROFILES: STATE["profile"] = name
    return {"profile": STATE["profile"]}

@router.post("/simulate")
def simulate(data: dict = Body(...)):
    return assess({k: num(data, k) for k in LABEL}, data.get("profile", "generic"))

@router.get("/latest")
def latest():
    d = STATE["latest"]
    return {"live": bool(d) and time.time() - d["time"] < 60, "data": d, "profile": STATE["profile"]}

def context():
    text = (" The website has a Live Monitor page. The ESP32 posts JSON to /api/telemetry and receives health_score 1-100: "
            "90+ blue LED, 65-89 green, 40-64 yellow, below 40 blinking red with buzzer. The score is rule-based, not a trained model. "
            f"Profiles (warning, critical): {PROFILES}.")
    d = STATE["latest"]
    if d and time.time() - d["time"] < 60:
        text += f" LIVE ESP32 reading now: score {d['health_score']}, values {d['values']}, reasons {d['reasons']}."
    else:
        text += " No live ESP32 data right now; do not invent readings."
    return text
