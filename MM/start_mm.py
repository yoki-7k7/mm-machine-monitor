import socket, uvicorn
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
try:
    s.connect(("8.8.8.8", 80)); ip = s.getsockname()[0]
except OSError:
    ip = "127.0.0.1"
finally:
    s.close()
print(f"Website:  http://127.0.0.1:8000/monitor\nESP32 SERVER_URL:  http://{ip}:8000/api/telemetry")
uvicorn.run("server:app", host="0.0.0.0", port=8000)
