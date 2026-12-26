# Machine Monitor (MM)

Windows: run `START-WINDOWS.bat`. Manual:

    pip install -r requirements.txt
    python start_mm.py

Pages: `/`, `/dashboard`, `/monitor`. Copy `.env.example` to `.env` for the Gemini and device keys.

ESP32 (only if MM_DEVICE_KEY is set), before `http.POST`:

    http.addHeader("X-MM-Key", "your-key");

Tests: `pip install -r requirements-dev.txt pytest && pytest`
