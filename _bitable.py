import os
import requests
import json

TOKEN = os.getenv("FEISHU_TENANT_ACCESS_TOKEN", "*****")
APP_TOKEN = os.getenv("FEISHU_BITABLE_APP_TOKEN", "*****")
TABLE_ID = os.getenv("FEISHU_BITABLE_TABLE_ID", "*****")

if any(not value or value == "*****" for value in (TOKEN, APP_TOKEN, TABLE_ID)):
    raise SystemExit("请先设置脚本所需的 FEISHU_* 环境变量")

headers = {
    "Authorization": f"Bearer {TOKEN}",
    "Content-Type": "application/json; charset=utf-8"
}

records = [
    {
        "fields": {
            "需求标题": "Mode App左右键预览选择+上键确认切换模式",
            "需求类型": "缺陷修复",
            "优先级": "P1",
            "状态": "已完成",
            "所属版本": "1.0.28",
            "需求描述": "Dock模式下Mode App打开后，左右键无法选择模式，上键无法确认切换。引入_modePreview预览状态，将选择和确认分离。左右键只改变预览高亮，上键才真正切换模式。",
            "验收标准": "1. Mode App打开后左右键可预览选择模式（虚线边框高亮）；2. 上键确认切换到预览的模式；3. 提示文案显示正确",
            "关联Story": "",
            "备注": ""
        }
    },
    {
        "fields": {
            "需求标题": "删除系统主动推送想了解你xxx通知",
            "需求类型": "缺陷修复",
            "优先级": "P1",
            "状态": "已完成",
            "所属版本": "1.0.28",
            "需求描述": "删除策略7的主动推送代码，不再推送'想了解你现在想要xxx'类型的通知，影响用户体验。",
            "验收标准": "系统不再主动推送'想了解你'类型的通知消息",
            "关联Story": "",
            "备注": ""
        }
    },
    {
        "fields": {
            "需求标题": "删除所有hardcode数据(日程/会议/社交mock)",
            "需求类型": "缺陷修复",
            "优先级": "P1",
            "状态": "已完成",
            "所属版本": "1.0.28",
            "需求描述": "删除user-info-service中的种子数据（团队站会、产品评审会、待办事项等），删除Dock中社交消息mock、日程会议mock、个人数据mock，改为空提示。数据由用户通过Agent对话动态添加。",
            "验收标准": "1. 系统启动后无预设日程/会议/待办数据；2. Dock各App显示空提示而非mock数据",
            "关联Story": "",
            "备注": ""
        }
    },
    {
        "fields": {
            "需求标题": "InfoFlowUpdate Tool - Agent交互后自动更新信息流模型",
            "需求类型": "特性",
            "优先级": "P0",
            "状态": "已完成",
            "所属版本": "1.0.28",
            "需求描述": "实现InfoFlowUpdateTool，让Agent在每次推理/交互后自动推断并更新信息流模型的各个维度（current_activity, emotion, intent, social, preference, health, knowledge, consumption, lifestyle），使系统更人性化、更懂用户。基于规则+关键词提取，不额外调LLM。",
            "验收标准": "1. Agent chat后自动触发信息流更新；2. 视觉扫描后触发环境维度更新；3. 更新结果记录到记忆系统；4. 不增加额外LLM调用开销",
            "关联Story": "",
            "备注": ""
        }
    }
]

url = f"https://open.feishu.cn/open-apis/bitable/v1/apps/{APP_TOKEN}/tables/{TABLE_ID}/records/batch_create"
resp = requests.post(url, headers=headers, json={"records": records})

print(f"Status: {resp.status_code}")
data = resp.json()
print(f"Code: {data.get('code')}, Msg: {data.get('msg')}")
if data.get("code") == 0:
    print(f"Created {len(data['data']['records'])} records successfully!")
else:
    print(f"Failed: {json.dumps(data, ensure_ascii=False, indent=2)}")
