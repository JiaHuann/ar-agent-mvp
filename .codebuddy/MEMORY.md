# AR Agent MVP 长期记忆

## 飞书多维表格 - 产品需求管理
- **多维表格链接**: https://gcn8vkmgw8ef.feishu.cn/base/MIdmbdTlhamuRCsqBrScfqVbnub
- **app_token**: MIdmbdTlhamuRCsqBrScfqVbnub
- **table_id**: tblchCNr4Nb0klRy
- 表名: "需求看板"，视图: "需求总览"
- 字段: 需求标题(文本)、需求类型(单选: Story/缺陷修复/特性/优化/技术债)、优先级(单选: P0~P3)、状态(单选: 待排期/开发中/已完成/已验证/已取消)、所属版本、需求描述、验收标准、关联Story、创建日期、完成日期、备注
- **重要**: 每次发版后必须将新需求写入多维表格！不要遗漏！

## 发版完整流程（每次必须全部执行）
1. 升级版本号 (package.json + build.gradle + Settings.tsx)
2. vite build → cap sync android → gradlew assembleDebug
3. 飞书发送 APK + 更新说明文本
4. **飞书多维表格写入新需求记录**（不要忘记！）
5. 更新工作日志 (.codebuddy/memory/日期.md)

*最后更新: 2026-03-10*
