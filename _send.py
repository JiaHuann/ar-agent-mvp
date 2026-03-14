import requests
import json

TOKEN = "t-g1043ddjAYJ4BJ4MRXO4YZZQPVHW2FQTCSETXWKY"
FILE_KEY = "file_v3_00vo_c931161a-01f6-4ed5-85ab-872c1e20e7eg"
OPEN_ID = "ou_ac4e79b9f38431ad2f3e0baa25ea7e54"
CHAT_ID = "oc_848f2024a3dbc68d14b0da6a9dd17341"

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
