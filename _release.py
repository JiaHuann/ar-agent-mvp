import requests, json, os

APP_ID = os.getenv("FEISHU_APP_ID", "*****")
APP_SECRET = os.getenv("FEISHU_APP_SECRET", "*****")
OPEN_ID = os.getenv("FEISHU_OPEN_ID", "*****")
CHAT_ID = os.getenv("FEISHU_CHAT_ID", "*****")
APK_PATH = "android/app/build/outputs/apk/debug/app-debug.apk"
VERSION = "1.3.4"
BITABLE_APP = os.getenv("FEISHU_BITABLE_APP_TOKEN", "*****")
BITABLE_TABLE = os.getenv("FEISHU_BITABLE_TABLE_ID", "*****")

if any(not value or value == "*****" for value in (APP_ID, APP_SECRET, OPEN_ID, CHAT_ID, BITABLE_APP, BITABLE_TABLE)):
    raise SystemExit("请先设置脚本所需的 FEISHU_* 环境变量")

UPDATE_TEXT = f"""AR Agent MVP v{VERSION} 更新说明

1. 修复：点击悬停按钮后面板消失的 Bug（改用 transform 叠加方案，不再用 position:fixed）
2. 修复：overflow:hidden 导致悬停偏移被裁剪，改为 overflow:visible
3. 新增：Playwright E2E 自动化测试系统（npm run test）
   - 侧边面板基础交互测试
   - 空间悬停功能测试（含面板不消失验证）
   - Dock 栏交互测试
4. 开发模式下暴露 store 到 window.__appStore 供测试使用

安装注意：如提示「未知来源」请允许安装"""

# 1. 获取 token
print("1. 获取 tenant_access_token...")
r = requests.post("https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal",
    json={"app_id": APP_ID, "app_secret": APP_SECRET})
token = r.json()["tenant_access_token"]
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
    {"fields": {"需求标题": "纯软件SLAM空间悬停", "需求类型": "特性", "优先级": "P0", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "基于陀螺仪传感器实现空间悬停，面板弹出时锁定设备朝向为锚点，转动手机时面板保持在空间原位", "验收标准": "开启悬停后转动手机，面板不随手机移动，关闭后恢复跟随", "备注": "useSpatialHover Hook + rAF驱动CSS transform，EMA平滑消抖"}},
    {"fields": {"需求标题": "D-pad新增中间键⊙控制悬停", "需求类型": "特性", "优先级": "P1", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "在上下左右方向键中间新增⊙按钮，点击切换空间悬停开关，激活时显示紫色光晕脉冲动画", "验收标准": "点击⊙按钮可开关悬停，激活态有紫色光晕，H键也可触发", "备注": "ARControls.tsx新增hover-btn，ARControls.css新增hoverPulse动画"}},
    {"fields": {"需求标题": "AndroidManifest传感器权限", "需求类型": "架构优化", "优先级": "P1", "状态": "已完成", "所属版本": f"v{VERSION}", "需求描述": "添加陀螺仪、加速度计、旋转矢量传感器权限声明，支持Capacitor Motion插件和Web API降级", "验收标准": "Android设备可正常读取传感器数据，无权限拒绝报错", "备注": "HIGH_SAMPLING_RATE_SENSORS + sensor.gyroscope + sensor.accelerometer"}},
]
r = requests.post(
    f"https://open.feishu.cn/open-apis/bitable/v1/apps/{BITABLE_APP}/tables/{BITABLE_TABLE}/records/batch_create",
    headers={**headers, "Content-Type": "application/json"},
    json={"records": records})
print(f"   结果: {r.json().get('msg', r.json().get('code', 'ok'))}")

print("\n✅ v{} 发版完成!".format(VERSION))
