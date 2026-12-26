from pathlib import Path
from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from mm_chatbot.service import app as chatbot_app

ROOT = Path(__file__).parent / "frontend"
app = FastAPI(title="Machine Monitor")
from monitor import router
app.include_router(router)

@app.get("/monitor")
@app.get("/monitor.html")
def monitor_page():
    return FileResponse(ROOT / "monitor.html")
app.mount("/assistant", chatbot_app)
app.mount("/dist", StaticFiles(directory=ROOT / "dist"))

@app.get("/")
@app.get("/index.html")
def home():
    return FileResponse(ROOT / "index.html")

@app.get("/dashboard")
@app.get("/dashboard.html")
def dashboard():
    return FileResponse(ROOT / "dashboard.html")
