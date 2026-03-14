import requests, json, os

APP_ID = "cli_a928f9b472385cc6"
APP_SECRET = "BUsesIMzZYPCQYD1BcHNHLN2RbnyiMPh"
OPEN_ID = "ou_ac4e79b9f38431ad2f3e0baa25ea7e54"
CHAT_ID = "oc_848f2024a3dbc68d14b0da6a9dd17341"
APK_PATH = "android/app/build/outputs/apk/debug/app-debug.apk"
VERSION = "1.1.0"
BITABLE_APP = "MIdmbdTlhamuRCsqBrScfqVbnub"
BITABLE_TABLE = "tblchCNr4Nb0klRy"

UPDATE_TEXT = f"""AR Agent MVP v{VERSION} 更新说明

1. 新特性：Dock 栏聚焦模式 — App 打开后左右键选项移动、上键确定、下键退出、长按上键进入沉浸模式
2. UI优化：全局毛玻璃效果大幅减弱（blur 降低50-75%，背景透明度提升），确保用户看到现实场景

安装注意：如提示「未知来源」请允许安装"""

# 1. 获取 token
print("1. 获取 tenant_access_token...")
r = requests.post("https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
    json={"app_id": APP_ID, "app_secret": APP_SECRET})
token = r.json()["tenant_access_token"]
print(f"   token: {token[:20]}...")
headers = {"Authorization": f"Bearer {token}"}

# 2. 上传 APK
print("2. 上传 APK...")
apk_size = os.path.getsize(APK_PATH)
print(f"   文件大小: {apk_size / 1024 / 1024:.1f}MB")
with open(APK_PATH, "rb") as f:
    r = requests.post("https://open.feishu.cn/open-apis/im/v1/files",
        headers=headers,
        data={"file_type": "stream", "file_name": f"ar-agent-mvp-v{VERSION}.apk"},
        files={"file": (f"ar-agent-mvp-v{VERSION}.apk", f, "application/vnd.android.package-archive")})
file_key = r.json()["data"]["file_key"]
print(f"   file_key: {file_key}")

# 3. 发送给个人
print("3. 发送给个人...")
for msg_type, content in [
    ("file", json.dumps({"file_key": file_key})),
    ("text", json.dumps({"text": UPDATE_TEXT})),
]:
    r = requests.post(f"https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=open_id",
        headers={**headers, "Content-Type": "application/json"},
        json={"receive_id": OPEN_ID, "msg_type": msg_type, "content": content})
    print(f"   {msg_type}: {r.json().get('msg', r.json().get('code', 'ok'))}")

# 4. 发送到群聊
print("4. 发送到群聊...")
for msg_type, content in [
    ("file", json.dumps({"file_key": file_key})),
    ("text", json.dumps({"text": UPDATE_TEXT})),
]:
    r = requests.post(f"https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
        headers={**headers, "Content-Type": "application/json"},
        json={"receive_id": CHAT_ID, "msg_type": msg_type, "content": content})
    print(f"   {msg_type}: {r.json().get('msg', r.json().get('code', 'ok'))}")

# 5. 写入多维表格
print("5. 写入多维表格...")
records = [
    {"fields": {"需求标题": "Dock栏聚焦模式", "需求类型": "特性", "优先级": "P1", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "App打开后左右键选项移动、上键确定、下键退出、长按上键进入Dock沉浸模式", "验收标准": "Dock App卡片打开后可用左右键选择选项，上键确认，下键关闭，长按上键进入沉浸", "备注": "新增_dockAppOptionIndex状态"}},
    {"fields": {"需求标题": "全局毛玻璃效果减弱", "需求类型": "优化", "优先级": "P1", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "所有卡片/沉浸模式/弹窗的毛玻璃效果减弱，blur降低50-75%，背景透明度提升，确保用户看到现实场景", "验收标准": "所有UI元素更加透明，摄像头画面清晰可见", "备注": "涉及7个CSS文件：panels.css, SidePanelOverlay.css, CameraView.css, ARControls.css, BottomNav.css, InfoFlowPanel.css, AppDock.css"}},
]
r = requests.post(
    f"https://open.feishu.cn/open-apis/bitable/v1/apps/{BITABLE_APP}/tables/{BITABLE_TABLE}/records/batch_create",
    headers={**headers, "Content-Type": "application/json"},
    json={"records": records})
print(f"   结果: {r.json().get('msg', r.json().get('code', 'ok'))}")

print("\n✅ v{} 发版完成!".format(VERSION))
