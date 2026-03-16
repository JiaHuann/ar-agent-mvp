import requests, json, os

APP_ID = "cli_a928f9b472385cc6"
APP_SECRET = "BUsesIMzZYPCQYD1BcHNHLN2RbnyiMPh"
OPEN_ID = "ou_ac4e79b9f38431ad2f3e0baa25ea7e54"
CHAT_ID = "oc_848f2024a3dbc68d14b0da6a9dd17341"
APK_PATH = "android/app/build/outputs/apk/debug/app-debug.apk"
VERSION = "1.3.1"
BITABLE_APP = "MIdmbdTlhamuRCsqBrScfqVbnub"
BITABLE_TABLE = "tblchCNr4Nb0klRy"

UPDATE_TEXT = f"""AR Agent MVP v{VERSION} 更新说明

1. 缺陷修复：Dock 栏点击 App 现在正确打开底部弹窗，不再误触发 AI 对话
2. 兴趣模式通用化：识别任意物体自动推送三层知识卡片（LLM 动态生成，不限场景）
3. 架构优化：Store 拆分为 4 个 Slice + EventBus 解耦 Agent ↔ Store，消除循环依赖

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
    {"fields": {"需求标题": "修复Dock App打开逻辑", "需求类型": "缺陷修复", "优先级": "P0", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "点击Dock栏App时正确打开底部弹窗，不再误触发AI对话发送日程等内容", "验收标准": "点击Dock App弹出底部确认弹窗，不发送任何消息给AI", "备注": "修复showSidePanel误调用问题，改为openDockAppModal"}},
    {"fields": {"需求标题": "兴趣模式通用化", "需求类型": "特性", "优先级": "P1", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "识别任意物体自动推送三层知识卡片，由LLM动态生成，不局限于特定场景", "验收标准": "识别到任意物体均可触发兴趣模式知识推送", "备注": "SkillManager.generateInterestCard通用LLM生成"}},
    {"fields": {"需求标题": "Store拆分+EventBus解耦", "需求类型": "架构优化", "优先级": "P1", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "Store拆分为4个Slice，引入EventBus解耦Agent与Store通信，消除循环依赖", "验收标准": "agent/index.ts中无require('../store')调用，通过EventBus通信", "备注": "新增panelSlice/interactionSlice/dockSlice/agentSlice"}},
]
r = requests.post(
    f"https://open.feishu.cn/open-apis/bitable/v1/apps/{BITABLE_APP}/tables/{BITABLE_TABLE}/records/batch_create",
    headers={**headers, "Content-Type": "application/json"},
    json={"records": records})
print(f"   结果: {r.json().get('msg', r.json().get('code', 'ok'))}")

print("\n✅ v{} 发版完成!".format(VERSION))
