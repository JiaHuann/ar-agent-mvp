import requests
import os

TOKEN = os.getenv("FEISHU_TENANT_ACCESS_TOKEN", "*****")
APK_PATH = "android/app/build/outputs/apk/debug/app-debug.apk"

if not TOKEN or TOKEN == "*****":
    raise SystemExit("请先设置脚本所需的 FEISHU_* 环境变量")

url = "https://open.feishu.cn/open-apis/im/v1/files"
headers = {"Authorization": f"Bearer {TOKEN}"}

file_size = os.path.getsize(APK_PATH)
print(f"APK size: {file_size / 1024 / 1024:.1f} MB")

with open(APK_PATH, "rb") as f:
    resp = requests.post(url, headers=headers, data={"file_type": "stream", "file_name": "ar-agent-mvp-v1.0.28.apk"}, files={"file": ("ar-agent-mvp-v1.0.28.apk", f)})

print(resp.status_code)
print(resp.text)

if resp.status_code == 200 and resp.json().get("code") == 0:
    file_key = resp.json()["data"]["file_key"]
    print(f"\nFILE_KEY={file_key}")
else:
    print("Upload failed!")
