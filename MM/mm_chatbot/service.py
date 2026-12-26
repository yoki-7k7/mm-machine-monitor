"""Machine Monitor assistant, mounted by server.py at /assistant."""

from monitor import context
import asyncio

import os

import time

import datetime as dt

import collections

from pathlib import Path

import httpx

from fastapi import FastAPI, Request

from fastapi.middleware.cors import CORSMiddleware

from fastapi.responses import FileResponse, JSONResponse

BASE = Path(__file__).parent

def load_env(p=None):
    p = p or (BASE.parent / ".env")
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                k, v = line.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

load_env()

KEY = os.environ.get("GEMINI_API_KEY", "")

MODEL = os.environ.get("GEMINI_MODEL", "gemini-3.6-flash")

GURL = f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent"

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in os.environ.get("ALLOWED_ORIGINS", "http://localhost:8000,http://127.0.0.1:8000").split(",") if o],
    allow_methods=["POST", "GET"],
    allow_headers=["content-type"],
)

class GeminiError(Exception):
    pass

MODELS = [MODEL] + [m.strip() for m in os.environ.get("GEMINI_FALLBACKS", "gemini-3.5-flash-lite").split(",")
                    if m.strip() and m.strip() != MODEL]

BAD = {}  # model -> unix time until which it is skipped (timed out or not available)

BLOCKED = {}  # tool name -> unix time until which it is skipped (google_search needs billing)

def uses(body, tool):
    return any(tool in t for t in body.get("tools", []))

async def gemini(client, body):
    """Main model first, then fallbacks. Retry once on 503. Fail fast if the tool itself is not allowed (429 + google_search)."""
    err = "no model available"
    now = time.time()
    order = [m for m in MODELS if BAD.get(m, 0) < now] or MODELS
    for model in order:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        for attempt in range(2):
            try:
                r = await client.post(url, headers={"x-goog-api-key": KEY, "content-type": "application/json"}, json=body, timeout=45)
            except httpx.TimeoutException:
                err = f"timeout ({model})"
                BAD[model] = time.time() + 300
                break
            if r.status_code < 400:
                print("[gemini] served by", model)
                return r.json()
            try:
                msg = r.json().get("error", {}).get("message", "")
            except Exception:
                msg = ""
            err = f"{r.status_code}: {msg[:200]}"  # never includes the key
            if r.status_code == 503 and attempt == 0:
                await asyncio.sleep(2)
                continue
            if r.status_code == 429 and uses(body, "google_search"):
                raise GeminiError(err)
            if r.status_code in (404, 503):
                BAD[model] = time.time() + 300
            elif r.status_code == 429 and not uses(body, "url_context"):  # tool-specific 429s must not demote the model
                BAD[model] = time.time() + 90  # per-minute or daily limit reached: use the next model for a while
            break
    raise GeminiError(err)

def text_of(resp):
    parts = (resp.get("candidates") or [{}])[0].get("content", {}).get("parts", [])
    return "".join(p.get("text", "") for p in parts if not p.get("thought"))

HITS = collections.defaultdict(collections.deque)

def limited(ip, n=15, per=60):
    q = HITS[ip]
    now = time.time()
    while q and now - q[0] > per:
        q.popleft()
    if len(q) >= n:
        return True
    q.append(now)
    return False

@app.get("/api/health")
async def health():
    return {"ok": bool(KEY), "models_in_order": MODELS}

SYSTEM = ("You are the Machine Monitor (MM) assistant. MM is a prototype external safety monitor: ESP32, MLX90614 on two SG90 servos (3x3 thermal scan), MPU6050, piezo disc, MQ-9 gas sensor, 16x2 LCD, 4 LEDs and a buzzer. Target machine: Atlas Copco GA 37 oil-injected screw compressor. Do not invent facts. Reply in the user's language.")

@app.post("/api/chat")
async def chat(req: Request):
    ip = req.client.host if req.client else "?"
    if limited(ip):
        return JSONResponse({"error": "too many requests, slow down"}, status_code=429)
    if not KEY:
        return JSONResponse({"error": "server is not configured"}, status_code=503)
    try:
        j = await req.json()
        msgs = [m for m in j["messages"] if m.get("role") in ("user", "assistant") and isinstance(m.get("content"), str)][-12:]
        lang = "en" if j.get("lang") == "en" else "ar"
        if not msgs or msgs[-1]["role"] != "user":
            raise ValueError
        msgs = [{"role": m["role"], "content": m["content"][:2000]} for m in msgs]
        if not msgs[-1]["content"].strip():
            raise ValueError("empty message")
    except Exception:
        return JSONResponse({"error": "bad request"}, status_code=400)

    contents = [{"role": "user" if m["role"] == "user" else "model", "parts": [{"text": m["content"]}]} for m in msgs]
    try:
        async with httpx.AsyncClient() as client:
            r = await gemini(client, {"systemInstruction": {"parts": [{"text": SYSTEM + context()}]}, "contents": contents,
                                      "generationConfig": {"maxOutputTokens": 4000}})
    except Exception as e:
        print("chat error:", repr(e)[:300])
        return JSONResponse({"error": "ai backend error", "detail": str(e)[:160]}, status_code=502)
    return {"reply": text_of(r).strip()}

