import React, { useState, useEffect } from 'react';
import { useAppStore } from '../../store';
import './InfoFlowPanel.css';

/**
 * 信息流导航栏 (Information Flow NavBar)
 *
 * 严格按照信息流模型展示所有信息:
 *   1. 物理信息 (地理位置、时钟时区、电池电量、运动状态、空间布局、附近设备)
 *   2. 用户信息 (五大维度: 当前/未来/过去/习惯/生理)
 *   3. 记忆系统 (交互历史、知识图谱、偏好积累)
 *   → Agent决策引擎 → 内容层 → 呈现层
 *
 * 可抽屉侧边栏, 点击展开/收起
 */
export const InfoFlowPanel: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  return <>
    <button className={`infoflow-toggle ${isOpen ? 'open' : ''}`} aria-expanded={isOpen}
      onClick={() => setIsOpen(!isOpen)}>
      <span className="toggle-icon">{isOpen ? '«' : '»'}</span>
      <span className="toggle-label">信息流</span>
    </button>
    {isOpen && <FlowDetails />}
  </>;
};

function FlowDetails() {
  const activePanels = useAppStore(s => s.activePanels);
  const agentReasonings = useAppStore(s => s.agentReasonings);
  const agentHint = useAppStore(s => s.agentHint);
  const agent = useAppStore(s => s.agent);
  const agentChatHistory = useAppStore(s => s.agentChatHistory);
  const [now, setNow] = useState(Date.now());

  // 获取真实的物理和用户上下文
  const contextEngine = agent.getContextEngine();
  const physCtx = contextEngine.getPhysicalContext();
  const userCtx = contextEngine.getUserContext();
  const memorySystem = contextEngine.getMemorySystem();

  // 每秒更新时间
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // 从活跃面板中提取设备信息
  const devices = activePanels
    .filter(p => p.type === 'device')
    .map(p => {
      const payload = p.data.payload as any;
      return payload.device;
    });

  // AI 缓存信息
  const decisionEngine = agent.getDecisionEngine();
  const aiDeviceCache = decisionEngine.getDeviceSuggestionsCache();
  const aiSpatialCache = decisionEngine.getSpatialCache();

  // 记忆系统数据
  const recentInteractions = memorySystem.getRecentInteractions(10);
  const knowledgeGraph = memorySystem.getKnowledgeGraph();
  const memories = memorySystem.getMemoriesByType('interaction');
  const preferenceMemories = memorySystem.getMemoriesByType('preference');
  const eventMemories = memorySystem.getMemoriesByType('event');
  const knowledgeMemories = memorySystem.getMemoriesByType('knowledge');

  // 从记忆中提取最近的对话
  const chatMemories = memories
    .filter(m => m.key.startsWith('chat_') || m.key.startsWith('conversation_'))
    .slice(0, 5);

  const timeStr = new Date(now).toLocaleTimeString('zh-CN', { hour12: false });
  const dateStr = new Date(now).toLocaleDateString('zh-CN');

  return (
    <>
      <div className="infoflow-panel open">
        <div className="infoflow-scroll">

          {/* ========================================= */}
          {/* === 第1层: 物理信息 (地理位置、时钟时区、电池电量、运动状态、空间布局、附近设备) === */}
          {/* ========================================= */}
          <div className="flow-section">
            <div className="flow-section-header">
              <span className="flow-icon">👁️</span>
              <span className="flow-title">感知层 · 物理信息</span>
            </div>
            <div className="flow-items">
              <div className="flow-item">
                <span className="item-label">⏰ 时钟 & 时区</span>
                <span className="item-value">{dateStr} {timeStr}<br/>{physCtx.timezone}</span>
              </div>
              <div className="flow-item">
                <span className="item-label">🔋 电池电量</span>
                <span className="item-value">
                  {physCtx.battery}%{physCtx.isCharging ? ' ⚡充电中' : ''}
                </span>
              </div>
              <div className="flow-item">
                <span className="item-label">📍 地理位置</span>
                <span className="item-value">
                  {physCtx.location
                    ? `${physCtx.location.latitude.toFixed(4)}, ${physCtx.location.longitude.toFixed(4)}`
                    : '获取中...'}
                </span>
              </div>
              <div className="flow-item">
                <span className="item-label">🏃 运动状态</span>
                <span className="item-value">
                  {physCtx.motion.activityType === 'stationary' ? '静止' :
                   physCtx.motion.activityType === 'walking' ? '步行' :
                   physCtx.motion.activityType === 'running' ? '跑步' :
                   physCtx.motion.activityType === 'driving' ? '乘车' : '未知'}
                  {physCtx.motion.stepCount > 0 ? ` · ${physCtx.motion.stepCount}步` : ''}
                </span>
              </div>
              <div className="flow-item">
                <span className="item-label">🏗️ 空间布局</span>
                <span className="item-value">
                  {devices.length}台设备 · {activePanels.filter(p => p.type === 'spatial_message').length}个锚点
                </span>
              </div>
              <div className="flow-item">
                <span className="item-label">📶 网络</span>
                <span className="item-value">{physCtx.networkType}</span>
              </div>
              <div className="flow-item">
                <span className="item-label">🏠 附近设备</span>
                <span className="item-value">
                  {devices.length > 0 ? devices.map((d: any) => d.name).join(', ') : '无'}
                </span>
              </div>
              {devices.map((d: any) => (
                <div key={d.id} className="flow-subitem">
                  <span className="subitem-name">{d.name}</span>
                  <span className={`subitem-status ${d.status.online ? 'online' : 'offline'}`}>
                    {d.status.online ? '✅' : '🔴'} {d.status.alerts.length > 0 ? `${d.status.alerts.length}告警` : '正常'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="flow-arrow">↓</div>

          {/* ========================================= */}
          {/* === 第2层: 用户信息 (五大维度) === */}
          {/* ========================================= */}
          <div className="flow-section">
            <div className="flow-section-header">
              <span className="flow-icon">👤</span>
              <span className="flow-title">感知层 · 用户信息</span>
            </div>

            {/* --- 2.1 当前信息 --- */}
            <div className="flow-subsection">
              <div className="flow-subsection-title">📍 当前信息</div>
              <div className="flow-items">
                <div className="flow-item">
                  <span className="item-label">🎯 正在进行的活动</span>
                  <span className="item-value">{userCtx.currentActivity.description} ({Math.round(userCtx.currentActivity.confidence * 100)}%)</span>
                </div>
                <div className="flow-item">
                  <span className="item-label">🔍 注意力 & 任务焦点</span>
                  <span className="item-value">
                    {userCtx.attentionFocus
                      ? `${userCtx.attentionFocus.targetType === 'device' ? '设备' : userCtx.attentionFocus.targetType === 'spatial' ? '空间' : '通知'} ${userCtx.attentionFocus.targetId} (${Math.round(userCtx.attentionFocus.duration / 1000)}s)`
                      : '无焦点'}
                  </span>
                </div>
                <div className="flow-item">
                  <span className="item-label">😊 情绪线索</span>
                  <span className="item-value">
                    {userCtx.emotionHint.primary === 'neutral' ? '平静' :
                     userCtx.emotionHint.primary === 'curious' ? '好奇' :
                     userCtx.emotionHint.primary === 'stressed' ? '紧张' :
                     userCtx.emotionHint.primary === 'relaxed' ? '放松' :
                     userCtx.emotionHint.primary === 'happy' ? '开心' : '沮丧'}
                    {` (${Math.round(userCtx.emotionHint.confidence * 100)}% · ${userCtx.emotionHint.source === 'interaction_pattern' ? '交互推断' : userCtx.emotionHint.source === 'time_based' ? '时间推断' : '手动'})`}
                  </span>
                </div>
              </div>
            </div>

            {/* --- 2.2 未来信息 --- */}
            <div className="flow-subsection">
              <div className="flow-subsection-title">🔮 未来信息</div>
              <div className="flow-items">
                {userCtx.schedule.filter(s => s.startTime > Date.now()).slice(0, 3).map(s => (
                  <div key={s.id} className="flow-subitem">
                    <span className="subitem-name">📅 {s.title}</span>
                    <span className="subitem-status">
                      {Math.round((s.startTime - Date.now()) / 60000)}分钟后{s.location ? ` · ${s.location}` : ''}
                    </span>
                  </div>
                ))}
                {userCtx.schedule.filter(s => s.startTime > Date.now()).length === 0 && (
                  <div className="flow-item dim"><span className="item-value">暂无即将到来的日程</span></div>
                )}
                {userCtx.todos.filter(t => !t.completed).slice(0, 3).map(t => (
                  <div key={t.id} className="flow-subitem">
                    <span className="subitem-name">
                      {t.priority === 'high' ? '🔴' : t.priority === 'medium' ? '🟡' : '🟢'} {t.title}
                    </span>
                    <span className="subitem-status">{t.priority === 'high' ? '紧急' : t.priority === 'medium' ? '中等' : '低'}</span>
                  </div>
                ))}
                <div className="flow-item">
                  <span className="item-label">🎯 意图</span>
                  <span className="item-value">{userCtx.inferredIntent || '待推断'}</span>
                </div>
              </div>
            </div>

            {/* --- 2.3 过去信息 --- */}
            <div className="flow-subsection">
              <div className="flow-subsection-title">📚 过去信息</div>
              <div className="flow-items">
                <div className="flow-item">
                  <span className="item-label">📝 交互历史</span>
                  <span className="item-value">{userCtx.interactionHistory.length}条记录</span>
                </div>
                <div className="flow-item">
                  <span className="item-label">❤️ 偏好积累</span>
                  <span className="item-value">
                    温度{userCtx.preferences.preferredTemperature}°C · 通知{userCtx.preferences.notificationFrequency === 'normal' ? '正常' : userCtx.preferences.notificationFrequency}
                  </span>
                </div>
                <div className="flow-item">
                  <span className="item-label">🕸️ 知识图谱</span>
                  <span className="item-value">{userCtx.knowledgeGraph.length}条知识</span>
                </div>
                {userCtx.knowledgeGraph.slice(0, 3).map((k, i) => (
                  <div key={i} className="flow-subitem">
                    <span className="subitem-name">{k.entityType === 'device' ? '🏠' : k.entityType === 'location' ? '📍' : k.entityType === 'person' ? '👤' : '⚡'} {k.entityId}</span>
                    <span className="subitem-status">×{k.weight} · {k.relation}</span>
                  </div>
                ))}
                <div className="flow-item">
                  <span className="item-label">📖 事件回溯</span>
                  <span className="item-value">{eventMemories.length}条事件</span>
                </div>
              </div>
            </div>

            {/* --- 2.4 习惯信息 --- */}
            <div className="flow-subsection">
              <div className="flow-subsection-title">🔁 习惯信息</div>
              <div className="flow-items">
                <div className="flow-item">
                  <span className="item-label">🕐 日常节奏</span>
                  <span className="item-value">
                    {userCtx.dailyRhythm.currentPeriod === 'morning' ? '☀️ 早晨' :
                     userCtx.dailyRhythm.currentPeriod === 'work_am' ? '💼 上午工作' :
                     userCtx.dailyRhythm.currentPeriod === 'lunch' ? '🍚 午休' :
                     userCtx.dailyRhythm.currentPeriod === 'work_pm' ? '💼 下午工作' :
                     userCtx.dailyRhythm.currentPeriod === 'evening' ? '🌆 傍晚' :
                     userCtx.dailyRhythm.currentPeriod === 'night' ? '🌙 夜间' : '💤 深夜'}
                  </span>
                </div>
                <div className="flow-item">
                  <span className="item-label">⏰ 作息</span>
                  <span className="item-value">
                    起床{userCtx.dailyRhythm.wakeUpHour}:00 · 睡觉{userCtx.dailyRhythm.sleepHour}:00
                  </span>
                </div>
                <div className="flow-item">
                  <span className="item-label">💼 工作时间</span>
                  <span className="item-value">
                    {userCtx.dailyRhythm.workHours.start}:00 - {userCtx.dailyRhythm.workHours.end}:00
                  </span>
                </div>
                <div className="flow-item">
                  <span className="item-label">🛒 消费偏好</span>
                  <span className="item-value">{preferenceMemories.length > 0 ? `${preferenceMemories.length}条记录` : '暂无数据'}</span>
                </div>
                <div className="flow-item">
                  <span className="item-label">👥 社交模式</span>
                  <span className="item-value">
                    {knowledgeGraph.filter(k => k.entityType === 'person').length > 0
                      ? `${knowledgeGraph.filter(k => k.entityType === 'person').length}条社交记录`
                      : '暂无数据'}
                  </span>
                </div>
              </div>
            </div>

            {/* --- 2.5 生理信息 --- */}
            <div className="flow-subsection">
              <div className="flow-subsection-title">🫀 生理信息</div>
              <div className="flow-items">
                <div className="flow-item">
                  <span className="item-label">📋 病史</span>
                  <span className="item-value">{userCtx.healthProfile.hasData ? '已录入' : '未录入'}</span>
                </div>
                <div className="flow-item">
                  <span className="item-label">🧘 久坐提醒</span>
                  <span className="item-value">
                    {userCtx.healthProfile.sedentaryReminderMinutes > 0
                      ? `${userCtx.healthProfile.sedentaryReminderMinutes}分钟`
                      : '已关闭'}
                  </span>
                </div>
                <div className="flow-item">
                  <span className="item-label">💧 饮水提醒</span>
                  <span className="item-value">{userCtx.healthProfile.waterReminderEnabled ? '开启' : '关闭'}</span>
                </div>
                <div className="flow-item">
                  <span className="item-label">🏷️ 生活态度</span>
                  <span className="item-value">
                    {userCtx.healthProfile.lifestyleTags.length > 0
                      ? userCtx.healthProfile.lifestyleTags.join(', ')
                      : '未设置'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flow-arrow">↓</div>

          {/* ========================================= */}
          {/* === 第3层: 记忆系统 === */}
          {/* ========================================= */}
          <div className="flow-section memory-section">
            <div className="flow-section-header">
              <span className="flow-icon">🧠</span>
              <span className="flow-title">记忆系统</span>
            </div>
            <div className="flow-items">
              <div className="flow-item">
                <span className="item-label">💬 对话记忆</span>
                <span className="item-value">{chatMemories.length}条 / {agentChatHistory.length}条对话</span>
              </div>
              {chatMemories.slice(0, 3).map((m, i) => {
                let text = '';
                try {
                  const val = JSON.parse(m.value);
                  text = val.role === 'user'
                    ? `👤 ${(val.text || val.userMessage || '').slice(0, 30)}`
                    : val.role === 'agent'
                    ? `🤖 ${(val.text || val.agentReply || '').slice(0, 30)}`
                    : `${(val.userMessage || val.text || '').slice(0, 30)}`;
                } catch { text = m.key; }
                return (
                  <div key={i} className="flow-subitem">
                    <span className="subitem-name">{text}</span>
                    <span className="subitem-status">{new Date(m.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                );
              })}
              <div className="flow-item">
                <span className="item-label">📊 交互记录</span>
                <span className="item-value">{recentInteractions.length}条(近20)</span>
              </div>
              {recentInteractions.slice(-3).reverse().map((r, i) => (
                <div key={i} className="flow-subitem">
                  <span className="subitem-name">
                    {r.type === 'chat_user_message' ? '💬' : r.type === 'chat_agent_reply' ? '🤖' :
                     r.type === 'device_detected' ? '🏠' : r.type === 'spatial_detected' ? '📍' : '⚡'}
                    {' '}{r.type.replace(/_/g, ' ')} → {r.targetId}
                  </span>
                  <span className="subitem-status">{Math.round((Date.now() - r.timestamp) / 60000)}分钟前</span>
                </div>
              ))}
              <div className="flow-item">
                <span className="item-label">🕸️ 知识图谱</span>
                <span className="item-value">{knowledgeGraph.length}条实体</span>
              </div>
              {knowledgeGraph
                .sort((a, b) => b.weight - a.weight)
                .slice(0, 4)
                .map((k, i) => (
                  <div key={i} className="flow-subitem">
                    <span className="subitem-name">
                      {k.entityType === 'device' ? '🏠' : k.entityType === 'location' ? '📍' : k.entityType === 'person' ? '👤' : '⚡'}
                      {' '}{k.entityId}
                    </span>
                    <span className="subitem-status">{k.relation} ×{k.weight}</span>
                  </div>
                ))}
              <div className="flow-item">
                <span className="item-label">🗃️ 总记忆</span>
                <span className="item-value">
                  {memories.length}交互 / {preferenceMemories.length}偏好 / {knowledgeMemories.length}知识 / {eventMemories.length}事件
                </span>
              </div>
            </div>
          </div>

          <div className="flow-arrow">↓</div>

          {/* === 第4层: Agent 决策引擎 === */}
          <div className="flow-section agent-section">
            <div className="flow-section-header">
              <span className="flow-icon">🧠</span>
              <span className="flow-title">Agent 决策引擎</span>
            </div>
            <div className="flow-items">
              {agentReasonings.length > 0 && agentReasonings.map((r) => (
                <div key={r.sourceId} className="flow-item agent-reasoning">
                  <span className="item-label">💭 推理</span>
                  <span className="item-value">{r.text}</span>
                </div>
              ))}
              {agentHint && (
                <div className="flow-item">
                  <span className="item-label">💡 建议</span>
                  <span className="item-value">{agentHint}</span>
                </div>
              )}
              <div className="flow-item">
                <span className="item-label">🤖 AI缓存</span>
                <span className="item-value">
                  {aiDeviceCache.size}设备 / {aiSpatialCache.size}空间
                </span>
              </div>
              {agentReasonings.length === 0 && !agentHint && (
                <div className="flow-item dim">
                  <span className="item-label">☕</span>
                  <span className="item-value">待机中，等待检测输入...</span>
                </div>
              )}
            </div>
          </div>

          <div className="flow-arrow">↓</div>

          {/* === 第5层: 内容层 === */}
          <div className="flow-section">
            <div className="flow-section-header">
              <span className="flow-icon">📋</span>
              <span className="flow-title">内容层</span>
            </div>
            <div className="flow-items">
              {activePanels.length === 0 ? (
                <div className="flow-item dim">
                  <span className="item-value">暂无内容</span>
                </div>
              ) : (
                activePanels.map(p => (
                  <div key={p.id} className="flow-subitem">
                    <span className="subitem-name">
                      {p.type === 'device' ? '🏠' : p.type === 'spatial_message' ? '💬' : '🔔'} {p.data.reasoning.slice(0, 30)}
                    </span>
                    <span className="subitem-status">
                      P{p.data.priority} {p.expanded ? '展开' : '折叠'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="flow-arrow">↓</div>

          {/* === 第6层: 呈现层 === */}
          <div className="flow-section">
            <div className="flow-section-header">
              <span className="flow-icon">✨</span>
              <span className="flow-title">呈现层</span>
            </div>
            <div className="flow-items">
              <div className="flow-item">
                <span className="item-label">📱 渲染</span>
                <span className="item-value">{activePanels.length} 个毛玻璃面板</span>
              </div>
              <div className="flow-item">
                <span className="item-label">🎬 状态</span>
                <span className="item-value">
                  {activePanels.filter(p => p.animationState === 'entering').length}进入 /
                  {activePanels.filter(p => p.animationState === 'idle').length}稳定 /
                  {activePanels.filter(p => p.animationState === 'exiting').length}退出
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
