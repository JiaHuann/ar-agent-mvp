import React, { useState, useEffect } from 'react';
import { useAppStore } from '../store';
import { getApiConfig, hasApiKey, updateTextApiConfig, updateVisionApiConfig, resetApiConfig, type ApiConfig } from '../agent/api-config';
import './Settings.css';

/** Debug 面板折叠区 */
const DebugSection: React.FC<{ title: string; icon: string; defaultOpen?: boolean; children: React.ReactNode }> = ({
  title, icon, defaultOpen = false, children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="debug-section">
      <div className="debug-section-header" onClick={() => setOpen(!open)}>
        <span className="debug-section-icon">{icon}</span>
        <span className="debug-section-title">{title}</span>
        <span className="debug-section-arrow">{open ? '▾' : '▸'}</span>
      </div>
      {open && <div className="debug-section-body">{children}</div>}
    </div>
  );
};

/** KV 行 */
const KV: React.FC<{ label: string; value: string | number | boolean | null | undefined; highlight?: boolean }> = ({ label, value, highlight }) => (
  <div className={`debug-kv ${highlight ? 'debug-kv-highlight' : ''}`}>
    <span className="debug-kv-label">{label}</span>
    <span className="debug-kv-value">{value === null || value === undefined ? '—' : String(value)}</span>
  </div>
);

/** Skills 管理区域（设置 tab） */
const SettingsSkillsSection: React.FC<{ agent: any }> = ({ agent }) => {
  const [skillUrl, setSkillUrl] = useState('');
  const [installStatus, setInstallStatus] = useState('');
  const [installedSkills, setInstalledSkills] = useState<Array<{ id: string; name: string; description: string; version: string; status: 'active' | 'disabled' | 'error'; toolCount: number }>>([]);

  useEffect(() => {
    // 从 agent 的 skill manager 读取已安装 skills
    const skills = agent.getInstalledSkills?.() || [];
    setInstalledSkills(skills);
  }, [agent, installStatus]);

  const handleInstallSkill = async () => {
    if (!skillUrl.trim()) return;
    setInstallStatus('🔄 正在解析 Skill...');
    try {
      const result = await agent.installSkill?.(skillUrl.trim());
      if (result?.success) {
        setInstallStatus(`✅ 已安装: ${result.name} (${result.toolCount} 个工具)`);
        setSkillUrl('');
        setInstalledSkills(agent.getInstalledSkills?.() || []);
      } else {
        setInstallStatus(`❌ 安装失败: ${result?.error || '未知错误'}`);
      }
    } catch (e: any) {
      setInstallStatus(`❌ 解析失败: ${e.message}`);
    }
  };

  return (
    <div className="settings-section">
      <h3>🧩 Skills 技能管理</h3>
      <div className="settings-card">
        <div className="settings-row">
          <span className="settings-label">已安装 Skills</span>
          <span className="debug-kv-value">{installedSkills.length} 个</span>
        </div>
        {installedSkills.map((skill) => (
          <div key={skill.id} className="debug-kv">
            <span className="debug-kv-label">{skill.name} v{skill.version}</span>
            <span className="debug-kv-value" style={{ color: skill.status === 'active' ? '#2ecc71' : skill.status === 'error' ? '#ff6b6b' : 'rgba(255,255,255,0.4)' }}>
              {skill.status === 'active' ? '✅ 运行中' : skill.status === 'error' ? '❌ 错误' : '⏸ 已禁用'} ({skill.toolCount} Tools)
            </span>
          </div>
        ))}
        {installedSkills.length === 0 && (
          <div className="debug-kv">
            <span className="debug-kv-label" style={{ color: 'rgba(255,255,255,0.3)', fontStyle: 'italic' }}>暂无已安装的 Skill</span>
          </div>
        )}
        <div style={{ marginTop: 10 }}>
          <div className="settings-row">
            <span className="settings-label">安装 Skill</span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input className="settings-input" style={{ flex: 1 }} value={skillUrl}
              onChange={(e) => setSkillUrl(e.target.value)}
              placeholder="输入 Skill 链接 (URL/JSON)" 
              onKeyDown={(e) => { if (e.key === 'Enter') handleInstallSkill(); }} />
            <button onClick={handleInstallSkill} className="debug-btn" style={{ background: 'rgba(84,160,255,0.3)', whiteSpace: 'nowrap' }}>
              📦 安装
            </button>
          </div>
        </div>
        {installStatus && (
          <pre className={`debug-result ${installStatus.startsWith('✅') ? 'ok' : installStatus.startsWith('🔄') ? 'pending' : 'err'}`}>
            {installStatus}
          </pre>
        )}
      </div>
    </div>
  );
};

/** Debug Skills 查看（Debug tab） */
const DebugSkillsView: React.FC<{ agent: any }> = ({ agent }) => {
  const skills = agent.getInstalledSkills?.() || [];
  const builtinTools = agent.getToolRegistry?.().getAll?.() || [];
  
  return (
    <>
      <KV label="已安装 Skills" value={skills.length} highlight />
      <KV label="已注册 Tools (含内置)" value={builtinTools.length} />
      {skills.map((skill: any) => (
        <KV key={skill.id} 
          label={`🧩 ${skill.name}`} 
          value={`v${skill.version} · ${skill.status} · ${skill.toolCount} Tools · ${skill.description?.slice(0, 30) || ''}...`} 
          highlight={skill.status === 'active'} />
      ))}
      {skills.length === 0 && <KV label="(空)" value="暂无已安装 Skill，可在设置中添加" />}
      <div className="debug-kv" style={{ paddingTop: 6 }}>
        <span className="debug-kv-label" style={{ fontSize: 9, color: 'rgba(255,255,255,0.2)' }}>
          Skill 系统支持通过 URL 解析安装，Agent 自动识别工具并注册
        </span>
      </div>
    </>
  );
};

export const Settings: React.FC = () => {
  const [locationStatus, setLocationStatus] = useState('请求定位权限');
  const [testResult, setTestResult] = useState<string>('');
  const [testing, setTesting] = useState(false);
  const [tab, setTab] = useState<'settings' | 'debug'>('settings');
  const interactionSettings = useAppStore((s) => s.interactionSettings);
  const updateInteractionSettings = useAppStore((s) => s.updateInteractionSettings);
  const agent = useAppStore((s) => s.agent);
  const agentMode = useAppStore((s) => s.agentMode);
  const interactionMode = useAppStore((s) => s.interactionMode);
  const sidePanels = useAppStore((s) => s.sidePanels);
  const activePanels = useAppStore((s) => s.activePanels);

  // 🔥 API 配置状态
  const [apiCfg, setApiCfg] = useState<ApiConfig>(getApiConfig());
  const [apiDirty, setApiDirty] = useState(false);

  // 实时刷新 debug 数据（_tick 仅用于触发 re-render）
  const [, setTick] = useState(0);
  useEffect(() => {
    if (tab !== 'debug') return;
    const timer = setInterval(() => setTick(t => t + 1), 3000);
    return () => clearInterval(timer);
  }, [tab]);

  // 🔥 API 配置更新辅助
  const handleTextCfgChange = (field: string, value: string) => {
    setApiCfg(prev => ({ ...prev, text: { ...prev.text, [field]: value } }));
    setApiDirty(true);
  };
  const handleVisionCfgChange = (field: string, value: string) => {
    setApiCfg(prev => ({ ...prev, vision: { ...prev.vision, [field]: value } }));
    setApiDirty(true);
  };
  const saveApiCfg = () => {
    updateTextApiConfig(apiCfg.text);
    updateVisionApiConfig(apiCfg.vision);
    setApiDirty(false);
    setTestResult('✅ API 配置已保存');
  };
  const handleResetApiCfg = () => {
    resetApiConfig();
    setApiCfg(getApiConfig());
    setApiDirty(false);
    setTestResult('✅ 已重置为默认配置');
  };

  const testAPIConnection = async () => {
    if (!hasApiKey(apiCfg.text.apiKey)) {
      setTestResult('请先填写文本 API Token');
      return;
    }
    setTesting(true);
    setTestResult('🔄 测试中...');
    // 先保存最新配置
    if (apiDirty) {
      updateTextApiConfig(apiCfg.text);
      updateVisionApiConfig(apiCfg.vision);
      setApiDirty(false);
    }
    const cfg = apiCfg.text;
    const startTime = Date.now();
    try {
      const response = await fetch(`${cfg.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${cfg.apiKey}`,
        },
        body: JSON.stringify({ model: cfg.model, messages: [{ role: 'user', content: '你好' }], max_tokens: 16 }),
      });
      const elapsed = Date.now() - startTime;
      if (response.ok) {
        const data = await response.json();
        const reply = data.choices?.[0]?.message?.content?.trim() || '(空回复)';
        setTestResult(`✅ API 正常！(${elapsed}ms)\n回复: ${reply.slice(0, 50)}`);
      } else {
        const errorText = await response.text().catch(() => '');
        setTestResult(`❌ API 返回 ${response.status} (${elapsed}ms)\n${errorText.slice(0, 100)}`);
      }
    } catch (err: any) {
      const elapsed = Date.now() - startTime;
      setTestResult(`❌ 网络错误 (${elapsed}ms)\n${err?.message || err}`);
    } finally { setTesting(false); }
  };

  // Debug 数据采集
  const contextEngine = agent.getContextEngine();
  const memorySystem = contextEngine.getMemorySystem();
  const physCtx = contextEngine.getPhysicalContext();
  const userCtx = contextEngine.getUserContext();
  const toolRegistry = agent.getToolRegistry();
  const clawRegistry = agent.getClawRegistry();
  const clawStatus = clawRegistry.getStatusSummary();

  return (
    <div className="settings-page">
      <div className="settings-header">
        <h1>⚙️ 设置 & Debug</h1>
        <div className="settings-tabs">
          <button className={`tab-btn ${tab === 'settings' ? 'tab-active' : ''}`} onClick={() => setTab('settings')}>设置</button>
          <button className={`tab-btn ${tab === 'debug' ? 'tab-active' : ''}`} onClick={() => setTab('debug')}>Debug</button>
        </div>
      </div>

      {tab === 'settings' ? (
        <>
          {/* === 原有设置 === */}
          <div className="settings-section">
            <h3>关于</h3>
            <div className="settings-card">
              <KV label="应用名称" value="AR-Claw MVP" />
              <KV label="版本" value="1.2.0" />
              <KV label="架构" value="Capacitor + React" />
              <KV label="Agent 模式" value={agentMode === 'normal' ? '✦ Agent' : agentMode === 'interest' ? '🔭 兴趣' : '🔇 静默'} />
            </div>
          </div>

          <div className="settings-section">
            <h3>🎮 交互设置</h3>
            <div className="settings-card">
              <div className="settings-row">
                <span className="settings-label">长按▼呼出Agent</span>
                <div className="settings-control">
                  <select className="settings-select" value={interactionSettings.longPressDurationMs}
                    onChange={(e) => updateInteractionSettings({ longPressDurationMs: Number(e.target.value) })}>
                    <option value={500}>0.5秒</option>
                    <option value={800}>0.8秒</option>
                    <option value={1000}>1.0秒</option>
                    <option value={1500}>1.5秒</option>
                    <option value={2000}>2.0秒</option>
                  </select>
                </div>
              </div>
              <div className="settings-row">
                <div className="settings-label-group">
                  <span className="settings-label">非待机推送静默</span>
                  <span className="settings-sublabel">Dock/选择/聚焦模式下不弹窗</span>
                </div>
                <label className="settings-toggle">
                  <input type="checkbox" checked={interactionSettings.silentPushInNonIdle}
                    onChange={(e) => updateInteractionSettings({ silentPushInNonIdle: e.target.checked })} />
                  <span className="toggle-slider" />
                </label>
              </div>
              <div className="settings-row">
                <div className="settings-label-group">
                  <span className="settings-label">退出后恢复弹窗</span>
                  <span className="settings-sublabel">退出Dock/聚焦后弹出缓存推送</span>
                </div>
                <label className="settings-toggle">
                  <input type="checkbox" checked={interactionSettings.resumePushAfterExit}
                    onChange={(e) => updateInteractionSettings({ resumePushAfterExit: e.target.checked })} />
                  <span className="toggle-slider" />
                </label>
              </div>
              <div className="settings-row">
                <div className="settings-label-group">
                  <span className="settings-label">Dock浏览时隐藏推送</span>
                  <span className="settings-sublabel">浏览Dock时推送气泡不显示</span>
                </div>
                <label className="settings-toggle">
                  <input type="checkbox" checked={interactionSettings.hidePushInDockBrowse}
                    onChange={(e) => updateInteractionSettings({ hidePushInDockBrowse: e.target.checked })} />
                  <span className="toggle-slider" />
                </label>
              </div>
            </div>
          </div>

          <div className="settings-section">
            <h3>🤖 文本 API 配置</h3>
            <div className="settings-card">
              <div className="settings-row">
                <span className="settings-label">端点 URL</span>
              </div>
              <input className="settings-input" value={apiCfg.text.baseUrl}
                onChange={(e) => handleTextCfgChange('baseUrl', e.target.value)}
                placeholder="https://coding.dashscope.aliyuncs.com/v1" />
              <div className="settings-row" style={{ marginTop: 8 }}>
                <span className="settings-label">Token</span>
              </div>
              <input className="settings-input" value={apiCfg.text.apiKey}
                onChange={(e) => handleTextCfgChange('apiKey', e.target.value)}
                placeholder="sk-..." type="password" />
              <div className="settings-row" style={{ marginTop: 8 }}>
                <span className="settings-label">模型</span>
              </div>
              <input className="settings-input" value={apiCfg.text.model}
                onChange={(e) => handleTextCfgChange('model', e.target.value)}
                placeholder="qwen3.5-plus" />
            </div>
          </div>

          <div className="settings-section">
            <h3>👁️ 视觉 API 配置</h3>
            <div className="settings-card">
              <div className="settings-row">
                <span className="settings-label">端点 URL</span>
              </div>
              <input className="settings-input" value={apiCfg.vision.baseUrl}
                onChange={(e) => handleVisionCfgChange('baseUrl', e.target.value)}
                placeholder="https://coding.dashscope.aliyuncs.com/v1" />
              <div className="settings-row" style={{ marginTop: 8 }}>
                <span className="settings-label">Token</span>
              </div>
              <input className="settings-input" value={apiCfg.vision.apiKey}
                onChange={(e) => handleVisionCfgChange('apiKey', e.target.value)}
                placeholder="sk-..." type="password" />
              <div className="settings-row" style={{ marginTop: 8 }}>
                <span className="settings-label">模型</span>
              </div>
              <input className="settings-input" value={apiCfg.vision.model}
                onChange={(e) => handleVisionCfgChange('model', e.target.value)}
                placeholder="qwen3.5-plus" />
            </div>
          </div>

          <div className="settings-section">
            <h3>🔍 网络诊断</h3>
            <div className="settings-card" style={{ padding: '12px 16px' }}>
              <KV label="文本 API" value={apiCfg.text.baseUrl.replace(/^https?:\/\//, '').split('/')[0]} />
              <KV label="视觉 API" value={apiCfg.vision.baseUrl.replace(/^https?:\/\//, '').split('/')[0]} />
              <KV label="CapacitorHttp" value="✅ 已启用" highlight />
              <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
                {apiDirty && (
                  <button onClick={saveApiCfg} className="debug-btn" style={{ background: 'rgba(84,160,255,0.3)' }}>
                    💾 保存配置
                  </button>
                )}
                <button onClick={handleResetApiCfg} className="debug-btn">
                  🔄 重置默认
                </button>
                <button onClick={testAPIConnection} disabled={testing} className="debug-btn">
                  {testing ? '🔄 测试中...' : '🧪 测试连通性'}
                </button>
              </div>
              {testResult && (
                <pre className={`debug-result ${testResult.startsWith('✅') ? 'ok' : testResult.startsWith('🔄') ? 'pending' : 'err'}`}>
                  {testResult}
                </pre>
              )}
            </div>
          </div>
          <SettingsSkillsSection agent={agent} />
        </>
      ) : (
        <>
          {/* === Debug Dashboard === */}

          <DebugSection title="运行状态" icon="⚡" defaultOpen>
            <KV label="交互模式" value={interactionMode} highlight />
            <KV label="Agent 模式" value={agentMode} />
            <KV label="活跃面板" value={activePanels.length} />
            <KV label="侧边面板" value={sidePanels.length} />
            <KV label="Agent 初始化" value={agent.isInitialized ? '✅ 就绪' : '⏳ 初始化中'} />
            <KV label="注册 Tools" value={toolRegistry.size} />
          </DebugSection>

          <DebugSection title="物理上下文 (PhysicalContext)" icon="🌍">
            <KV label="GPS" value={physCtx.location ? `${physCtx.location.latitude.toFixed(4)}, ${physCtx.location.longitude.toFixed(4)}` : '无'} />
            {!physCtx.location && <button className="location-opt-in" disabled={locationStatus === '定位中…'}
              onClick={async () => {
                setLocationStatus('定位中…');
                const located = await contextEngine.requestLocation();
                setLocationStatus(located ? '已授权' : '定位不可用，点此重试');
              }}>{locationStatus}</button>}
            <KV label="地址" value={physCtx.location?.address || '—'} />
            <KV label="时段" value={physCtx.timeOfDay} />
            <KV label="时区" value={physCtx.timezone} />
            <KV label="电量" value={`${physCtx.battery}%${physCtx.isCharging ? ' ⚡充电中' : ''}`} highlight={physCtx.battery < 20} />
            <KV label="运动类型" value={physCtx.motion.activityType} />
            <KV label="步数" value={physCtx.motion.stepCount} />
            <KV label="网络" value={physCtx.networkType} />
            <KV label="环境光" value={physCtx.ambientLight !== null ? `${physCtx.ambientLight} lux` : '—'} />
            <KV label="附近设备" value={physCtx.nearbyDevices.length} />
          </DebugSection>

          <DebugSection title="用户上下文 - 当前" icon="👤">
            <KV label="当前活动" value={`${userCtx.currentActivity.description} (${userCtx.currentActivity.type})`} />
            <KV label="活动置信度" value={`${(userCtx.currentActivity.confidence * 100).toFixed(0)}%`} />
            <KV label="注意力焦点" value={userCtx.attentionFocus ? `${userCtx.attentionFocus.targetType}: ${userCtx.attentionFocus.targetId}` : '无'} />
            <KV label="情绪" value={`${userCtx.emotionHint.primary} (${(userCtx.emotionHint.confidence * 100).toFixed(0)}% via ${userCtx.emotionHint.source})`} />
            <KV label="推断意图" value={userCtx.inferredIntent || '—'} />
            <KV label="用户模式" value={userCtx.mode} />
          </DebugSection>

          <DebugSection title="用户上下文 - 未来" icon="📅">
            <KV label="日程数" value={userCtx.schedule.length} />
            {userCtx.schedule.slice(0, 3).map((s) => (
              <KV key={s.id} label={`  ${s.title}`} value={`${new Date(s.startTime).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })} ${s.reminded ? '✓已提醒' : ''}`} />
            ))}
            <KV label="待办数" value={userCtx.todos.length} />
            {userCtx.todos.filter(t => !t.completed).slice(0, 3).map((t) => (
              <KV key={t.id} label={`  ${t.title}`} value={`${t.priority} ${t.completed ? '✓' : ''}`} highlight={t.priority === 'high'} />
            ))}
          </DebugSection>

          <DebugSection title="用户上下文 - 过去/习惯" icon="🧠">
            <KV label="日常节奏" value={`起${userCtx.dailyRhythm.wakeUpHour}:00 睡${userCtx.dailyRhythm.sleepHour}:00 当前${userCtx.dailyRhythm.currentPeriod}`} />
            <KV label="社交模式" value={userCtx.socialPatterns?.sociability || 'unknown'} />
            <KV label="常联系人" value={userCtx.socialPatterns?.frequentContacts?.length || 0} />
            <KV label="消费风格" value={userCtx.consumptionPreferences?.style || 'unknown'} />
            <KV label="品类兴趣" value={userCtx.consumptionPreferences?.categoryInterests?.join(', ') || '—'} />
            <KV label="事件回顾" value={userCtx.eventRetrospection?.length || 0} />
            <KV label="温度偏好" value={`${userCtx.preferences.preferredTemperature}°C`} />
            <KV label="通知偏好" value={userCtx.preferences.notificationFrequency} />
          </DebugSection>

          <DebugSection title="用户上下文 - 生理" icon="❤️">
            <KV label="有数据" value={userCtx.healthProfile.hasData ? '是' : '否'} />
            <KV label="久坐提醒" value={`${userCtx.healthProfile.sedentaryReminderMinutes}分钟`} />
            <KV label="喝水提醒" value={userCtx.healthProfile.waterReminderEnabled ? '开' : '关'} />
            <KV label="睡眠偏好" value={userCtx.healthProfile.sleepPreference || '—'} />
            <KV label="运动偏好" value={userCtx.healthProfile.exercisePreference?.join(', ') || '—'} />
            <KV label="医疗备注" value={userCtx.healthProfile.medicalNotes?.join(', ') || '—'} />
            <KV label="饮食备注" value={userCtx.healthProfile.dietaryNotes?.join(', ') || '—'} />
            <KV label="生活态度" value={userCtx.healthProfile.lifestyleTags?.join(', ') || '—'} />
          </DebugSection>

          <DebugSection title="记忆系统" icon="💾">
            <KV label="记忆摘要" value={memorySystem.getMemorySummary().slice(0, 80)} />
            <KV label="交互记录数" value={memorySystem.getRecentInteractions(999).length} />
            <KV label="知识图谱条目" value={memorySystem.getKnowledgeGraph().length} />
            {memorySystem.getTopEntities('device', 3).map((e) => (
              <KV key={e.entityId} label={`  设备:${e.entityId}`} value={`权重${e.weight}`} />
            ))}
            {memorySystem.getTopEntities('location', 3).map((e) => (
              <KV key={e.entityId} label={`  地点:${e.entityId}`} value={`${e.relation} (${e.weight})`} />
            ))}
            {memorySystem.getTopEntities('person', 3).map((e) => (
              <KV key={e.entityId} label={`  人物:${e.entityId}`} value={`${e.relation}`} />
            ))}
          </DebugSection>

          <DebugSection title="Tool 注册表" icon="🔧">
            {toolRegistry.getAll().map((tool) => (
              <KV key={tool.name} label={tool.name} value={`[${tool.category}] ${tool.description.slice(0, 40)}...`} />
            ))}
            {toolRegistry.size === 0 && <KV label="(空)" value="暂无 Tool 注册" />}
          </DebugSection>

          <DebugSection title="兴趣图谱" icon="🎯">
            {Object.entries(userCtx.interests).slice(0, 10).map(([k, v]) => (
              <KV key={k} label={k} value={v} />
            ))}
            {Object.keys(userCtx.interests).length === 0 && <KV label="(空)" value="暂无交互数据" />}
          </DebugSection>

          <DebugSection title="OpenClaw 多端协作" icon="🦀">
            <KV label="已注册 Claw" value={clawStatus.totalClaws} />
            <KV label="已连接 Claw" value={clawStatus.connectedClaws} highlight />
            <KV label="总能力数" value={clawStatus.totalCapabilities} />
            {clawStatus.claws.map((c) => (
              <KV key={c.id} label={`${c.type === 'ar' ? '🥽' : c.type === 'phone' ? '📱' : '☁️'} ${c.name}`}
                value={`${c.state} (${c.capabilities}能力)`}
                highlight={c.state === 'connected'} />
            ))}
            <div className="debug-kv" style={{ paddingTop: 8 }}>
              <span className="debug-kv-label" style={{ fontSize: 10, color: 'rgba(255,255,255,0.25)' }}>
                预留接口：Phone Claw / Cloud Claw 待接入
              </span>
            </div>
          </DebugSection>

          <DebugSection title="Skills 技能" icon="🧩">
            <DebugSkillsView agent={agent} />
          </DebugSection>
        </>
      )}
    </div>
  );
};
