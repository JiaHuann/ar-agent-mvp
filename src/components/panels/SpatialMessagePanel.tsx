import React, { useState } from 'react';
import type { SpatialMessagePayload, SpatialMessage } from '../../types';
import { useAppStore } from '../../store';
import './panels.css';

interface SpatialMessagePanelProps {
  payload: SpatialMessagePayload;
  expanded: boolean;
  onToggleExpand: () => void;
  onDismiss: () => void;
}

const EMOTION_COLORS: Record<string, string> = {
  warm: '#ff9f43',
  funny: '#feca57',
  nostalgic: '#c8a8e9',
  informative: '#54a0ff',
  neutral: '#a0a0a0',
};

/**
 * 空间留言面板
 * 
 * 对应计划书 Story1 - 空间留言 "现实世界的弹幕":
 * 
 * 💬 23条留言 · 最近: 2小时前
 * 墙壁上："这家肠粉 06 年就在了，老板娘还认得我妈" — @陈小鱼 · 3天前 ❤️ 47
 */
export const SpatialMessagePanel: React.FC<SpatialMessagePanelProps> = ({
  payload,
  expanded,
  onToggleExpand,
  onDismiss,
}) => {
  const { messages, anchorQrId, totalCount } = payload;
  const [showCompose, setShowCompose] = useState(false);
  const [newMessage, setNewMessage] = useState('');
  const [authorName, setAuthorName] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyContent, setReplyContent] = useState('');

  const addSpatialMessage = useAppStore((s) => s.addSpatialMessage);
  const likeMessage = useAppStore((s) => s.likeMessage);
  const replyToMessage = useAppStore((s) => s.replyToMessage);

  const latestTime = messages.length > 0
    ? formatTimeAgo(Math.max(...messages.map((m) => m.createdAt)))
    : '暂无';

  const handleSubmit = () => {
    if (!newMessage.trim()) return;
    addSpatialMessage(
      anchorQrId,
      newMessage.trim(),
      authorName || '路人',
      isAnonymous
    );
    setNewMessage('');
    setShowCompose(false);
  };

  const handleReply = (messageId: string) => {
    if (!replyContent.trim()) return;
    replyToMessage(anchorQrId, messageId, replyContent.trim(), authorName || '路人');
    setReplyContent('');
    setReplyingTo(null);
  };

  return (
    <div
      className={`glass-panel spatial-panel ${expanded ? 'expanded' : ''}`}
      onClick={!expanded ? onToggleExpand : undefined}
    >
      {/* 关闭按钮 */}
      <button aria-label="关闭留言" className="panel-close" onClick={(e) => { e.stopPropagation(); onDismiss(); }}>
        ✕
      </button>

      {/* 折叠状态: 气泡预览 */}
      <div className="spatial-header">
        <span className="spatial-icon" aria-hidden="true">⌖</span>
        <div className="spatial-summary">
          <span className="spatial-count">{totalCount} 条留言</span>
          <span className="spatial-latest">最新留言 · {latestTime}</span>
        </div>
      </div>

      {/* AI 氛围分析 */}
      {payload.aiSummary && (
        <div className="ai-summary-bar">
          <span className="ai-badge">🤖 AI</span>
          <span className="ai-atmosphere">{payload.aiSummary.atmosphere}</span>
        </div>
      )}

      {/* 展开状态: 留言列表 */}
      {expanded && (
        <div className="spatial-expanded" onClick={(e) => e.stopPropagation()}>
          {/* AI 点评 */}
          {payload.aiSummary?.comment && (
            <div className="ai-comment-section">
              <span className="ai-comment-icon">🤖</span>
              <span className="ai-comment-text">{payload.aiSummary.comment}</span>
            </div>
          )}

          <div className="messages-list">
            {messages.map((msg) => (
              <MessageCard
                key={msg.id}
                message={msg}
                isRecommended={payload.aiSummary?.recommendedIds?.includes(msg.id) || false}
                onLike={() => likeMessage(anchorQrId, msg.id)}
                onReply={() => setReplyingTo(replyingTo === msg.id ? null : msg.id)}
                isReplying={replyingTo === msg.id}
                replyContent={replyContent}
                onReplyContentChange={setReplyContent}
                onSubmitReply={() => handleReply(msg.id)}
              />
            ))}
          </div>

          {/* 写留言按钮 */}
          {!showCompose ? (
            <button
              className="compose-btn"
              onClick={() => setShowCompose(true)}
            >
              ✍️ 留下你的足迹
            </button>
          ) : (
            <div className="compose-area">
              <textarea
                className="compose-input"
                placeholder="在这里留下你的记忆..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                rows={3}
                autoFocus
              />
              <div className="compose-options">
                <input
                  type="text"
                  className="author-input"
                  placeholder="你的名字"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  disabled={isAnonymous}
                />
                <label className="anon-toggle">
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                  />
                  <span>匿名</span>
                </label>
              </div>
              <div className="compose-actions">
                <button className="cancel-btn" onClick={() => setShowCompose(false)}>取消</button>
                <button className="submit-btn" onClick={handleSubmit} disabled={!newMessage.trim()}>
                  发布留言
                </button>
              </div>
            </div>
          )}

          {/* 折叠按钮 */}
          <button className="collapse-btn" onClick={onToggleExpand}>
            收起
          </button>
        </div>
      )}

      {/* 折叠提示 */}
      {!expanded && messages.length > 0 && (
        <div className="spatial-preview">
          <span className="preview-text">
            "{messages[0].content.slice(0, 30)}{messages[0].content.length > 30 ? '...' : ''}"
          </span>
          <span className="preview-author">— @{messages[0].author.name}</span>
        </div>
      )}
    </div>
  );
};

// ---- 单条留言卡片 ----

interface MessageCardProps {
  message: SpatialMessage;
  isRecommended: boolean;
  onLike: () => void;
  onReply: () => void;
  isReplying: boolean;
  replyContent: string;
  onReplyContentChange: (v: string) => void;
  onSubmitReply: () => void;
}

const MessageCard: React.FC<MessageCardProps> = ({
  message,
  isRecommended,
  onLike,
  onReply,
  isReplying,
  replyContent,
  onReplyContentChange,
  onSubmitReply,
}) => {
  const emotionColor = EMOTION_COLORS[message.emotion] || EMOTION_COLORS.neutral;

  return (
    <div
      className={`message-card ${isRecommended ? 'ai-recommended' : ''}`}
      style={{ borderLeftColor: emotionColor }}
    >
      {isRecommended && <span className="ai-rec-badge">🤖 推荐</span>}
      {message.pinned && <span className="pin-badge">📌 置顶</span>}
      <div className="message-content">{message.content}</div>
      <div className="message-meta">
        <span className="message-author">
          {message.author.anonymous ? '🎭' : '👤'} @{message.author.name}
        </span>
        <span className="message-time">{formatTimeAgo(message.createdAt)}</span>
      </div>
      <div className="message-actions">
        <button className="action-btn" onClick={onLike}>
          ❤️ {message.likes}
        </button>
        <button className="action-btn" onClick={onReply}>
          💬 {message.replies.length}
        </button>
      </div>

      {/* 回复列表 */}
      {message.replies.length > 0 && (
        <div className="replies-list">
          {message.replies.map((reply) => (
            <div key={reply.id} className="reply-item">
              <span className="reply-content">{reply.content}</span>
              <span className="reply-meta">
                — @{reply.author.name} · {formatTimeAgo(reply.createdAt)} · ❤️ {reply.likes}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 回复输入 */}
      {isReplying && (
        <div className="reply-compose">
          <input
            type="text"
            className="reply-input"
            placeholder="写下你的回复..."
            value={replyContent}
            onChange={(e) => onReplyContentChange(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onSubmitReply()}
            autoFocus
          />
          <button className="reply-submit" onClick={onSubmitReply}>
            发送
          </button>
        </div>
      )}
    </div>
  );
};

// ---- Helpers ----

function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const minutes = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  const months = Math.floor(diff / (30 * 86400000));
  const years = Math.floor(diff / (365 * 86400000));

  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days < 30) return `${days}天前`;
  if (months < 12) return `${months}月前`;
  return `${years}年前`;
}
