# Deploy to Google Cloud Run (run inside this folder)

    gcloud run deploy machine-monitor --source . --region europe-west1 --allow-unauthenticated --max-instances=1 --set-env-vars GEMINI_API_KEY=YOUR_KEY,MM_DEVICE_KEY=YOUR_LONG_RANDOM_KEY,GEMINI_MODEL=gemini-3.6-flash

max-instances=1 matters: the latest reading is kept in memory.

## Wokwi sketch changes
    const char* SERVER_URL = "https://YOUR-DOMAIN/api/telemetry";
    const char* API_KEY    = "YOUR_LONG_RANDOM_KEY";   // same as MM_DEVICE_KEY
    constexpr float LOCAL_TEMP_WARN_C     = 85.0f;
    constexpr float LOCAL_TEMP_CRITICAL_C = 105.0f;
    // DHT22 stops at 80 C, so scale it to reach the GA 37 limits (simulation only):
    dhtLastTempC  = t * 1.5f;
