import os
import requests
import json

TOKEN = os.getenv("FEISHU_TENANT_ACCESS_TOKEN", "*****")
FILE_KEY = os.getenv("FEISHU_FILE_KEY", "*****")
OPEN_ID = os.getenv("FEISHU_OPEN_ID", "*****")
CHAT_ID = os.getenv("FEISHU_CHAT_ID", "*****")

if any(not value or value == "*****" for value in (TOKEN, FILE_KEY, OPEN_ID, CHAT_ID)):
    raise SystemExit("请先设置脚本所需的 FEISHU_* 环境变量")

headers = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json; charset=utf-8"
}

UPDATE_TEXT = """AR Agent MVP v1.0.28 更新说明

1. 缺陷修复：Mode App左右键预览选择+上键确认切换模式
2. 缺陷修复：删除系统主动推送"想了解你xxx"
3. 缺陷修复：删除所有hardcode数据(日程/会议/社交mock)
4. 新特性：InfoFlowUpdate Tool - Agent交互后自动更新信息流模型"""

# 1. Send file to personal
print("=== 1. Sending APK to personal ===")
resp = requests.post(
    "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=open_id",
    headers=headers,
    json={
        "receive_id": OPEN_ID,
        "msg_type": "file",
        "content": json.dumps({"file_key": FILE_KEY})
    }
)
print(f"Status: {resp.status_code}, Code: {resp.json().get('code')}")

# 2. Send text to personal
print("\n=== 2. Sending text to personal ===")
resp = requests.post(
    "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=open_id",
    headers=headers,
    json={
        "receive_id": OPEN_ID,
        "msg_type": "text",
        "content": json.dumps({"text": UPDATE_TEXT})
    }
)
print(f"Status: {resp.status_code}, Code: {resp.json().get('code')}")

# 3. Send file to group chat
print("\n=== 3. Sending APK to group chat ===")
resp = requests.post(
    "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
    headers=headers,
    json={
        "receive_id": CHAT_ID,
        "msg_type": "file",
        "content": json.dumps({"file_key": FILE_KEY})
    }
)
print(f"Status: {resp.status_code}, Code: {resp.json().get('code')}")

# 4. Send text to group chat
print("\n=== 4. Sending text to group chat ===")
resp = requests.post(
    "https://open.feishu.cn/open-apis/im/v1/messages?receive_id_type=chat_id",
    headers=headers,
    json={
        "receive_id": CHAT_ID,
        "msg_type": "text",
        "content": json.dumps({"text": UPDATE_TEXT})
    }
)
print(f"Status: {resp.status_code}, Code: {resp.json().get('code')}")

print("\n=== All done! ===")
