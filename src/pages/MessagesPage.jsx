import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send,
  Paperclip,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
} from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { useApp } from '../context/AppContext.jsx';

export default function MessagesPage() {
  const {
    conversations,
    setConversations,
    activeConversationId,
    setActiveConversationId,
    markConversationRead,
    setSelectedJobId,
    appliedJobs,
    applyToJob,
    addToast,
  } = useApp();

  const navigate = useNavigate();
  const prefersReducedMotion = useReducedMotion();
  const [inputText, setInputText] = useState('');
  const [typingConvId, setTypingConvId] = useState(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  const activeConv =
    conversations.find((c) => c.id === activeConversationId) || conversations[0];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConv?.messages.length, typingConvId]);

  const selectConversation = (id) => {
    setActiveConversationId(id);
    markConversationRead(id);
    setMobileChatOpen(true);
  };

  const sendMessage = (textToSend) => {
    const trimmed = textToSend.trim();
    if (!trimmed || !activeConv) return;
    const targetId = activeConv.id;
    const time = new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    setConversations((prev) =>
      prev.map((c) =>
        c.id === targetId
          ? {
              ...c,
              lastTime: time,
              messages: [
                ...c.messages,
                { id: `m-${Date.now()}`, sender: 'me', text: trimmed, time },
              ],
            }
          : c
      )
    );
    setInputText('');

    if (targetId === 'skillflow-support') {
      setTypingConvId(targetId);
      setTimeout(() => {
        const replyTime = new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        });
        setConversations((prev) =>
          prev.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  lastTime: replyTime,
                  messages: [
                    ...c.messages,
                    {
                      id: `m-${Date.now() + 1}`,
                      sender: 'them',
                      text: 'Thanks for reaching out to SkillFlow Support. A cohort coordinator will review your message shortly.',
                      time: replyTime,
                    },
                  ],
                }
              : c
          )
        );
        setTypingConvId(null);
      }, 700);
    }
  };

  const handleFileAttach = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    sendMessage(`Attached file: ${file.name}`);
    addToast(`Attached ${file.name}`);
    e.target.value = '';
  };

  return (
    <div className="max-w-6xl mx-auto px-0 sm:px-4 lg:px-6 sm:py-5 h-[calc(100vh-3.5rem-3.5rem)] md:h-[calc(100vh-3.5rem)]">
      <div className="h-full bg-white dark:bg-[#1B1F23] sm:border border-[#E0DFDC] dark:border-[#2D3238] sm:rounded-[8px] overflow-hidden grid grid-cols-1 md:grid-cols-12">
        {/* Left Conversation List */}
        <div
          className={`md:col-span-4 border-r border-[#E0DFDC] dark:border-[#2D3238] flex flex-col ${
            mobileChatOpen ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="px-4 py-3.5 border-b border-[#E0DFDC] dark:border-[#2D3238]">
            <h1 className="text-base font-semibold">Messages</h1>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-[#E0DFDC] dark:divide-[#2D3238]">
            {conversations.map((conv) => {
              const lastMsg = conv.messages[conv.messages.length - 1];
              const lastPreview =
                lastMsg?.type === 'job_card'
                  ? `Job match: ${lastMsg.title} at ${lastMsg.company}`
                  : lastMsg?.text || '';
              const isActive = conv.id === activeConv?.id;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => selectConversation(conv.id)}
                  className={`relative w-full text-left px-3.5 py-3 flex items-center gap-2.5 transition-colors cursor-pointer ${
                    isActive
                      ? 'text-[#0F172A] dark:text-[#E9ECEF]'
                      : 'hover:bg-[#F4F2EE]/60 dark:hover:bg-[#252A30]/50'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="jr-messages-active-conv"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: 'spring', stiffness: 480, damping: 36 }
                      }
                      className="absolute inset-0 bg-[#0A66C2]/[0.07] dark:bg-[#378FE9]/[0.12] border-l-2 border-[#0A66C2]"
                    />
                  )}
                  <div
                    className="w-11 h-11 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
                    style={{ backgroundColor: conv.avatarBg }}
                  >
                    {conv.avatarInitials}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">
                        {conv.name}
                      </span>
                      <span className="text-[11px] text-[#65676B] dark:text-[#9AA0A6] shrink-0">
                        {conv.lastTime}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <span className="text-xs text-[#65676B] dark:text-[#9AA0A6] truncate">
                        {lastPreview}
                      </span>
                      {conv.unread > 0 && (
                        <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-[#0A66C2] text-white text-[10px] font-semibold flex items-center justify-center shrink-0">
                          {conv.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Chat Pane */}
        <div
          className={`md:col-span-8 flex flex-col h-full ${
            mobileChatOpen ? 'flex' : 'hidden md:flex'
          }`}
        >
          <div className="px-4 py-3 border-b border-[#E0DFDC] dark:border-[#2D3238] flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileChatOpen(false)}
              className="md:hidden p-1.5 rounded-full hover:bg-[#F4F2EE] dark:hover:bg-[#252A30]"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div
              className="w-9 h-9 rounded-full text-white text-xs font-semibold flex items-center justify-center shrink-0"
              style={{ backgroundColor: activeConv.avatarBg }}
            >
              {activeConv.avatarInitials}
            </div>
            <div>
              <div className="text-sm font-semibold">{activeConv.name}</div>
              <div className="text-[11px] text-[#65676B] dark:text-[#9AA0A6]">
                {activeConv.subtitle}
              </div>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F4F2EE]/40 dark:bg-[#111315]/50">
            {activeConv.messages.map((msg) => {
              if (msg.type === 'divider') {
                return (
                  <div key={msg.id} className="flex items-center gap-3 py-1">
                    <div className="flex-1 h-px bg-[#0A66C2]/40" />
                    <span className="text-[11px] font-semibold text-[#0A66C2] uppercase tracking-wider">
                      {msg.label}
                    </span>
                    <div className="flex-1 h-px bg-[#0A66C2]/40" />
                  </div>
                );
              }

              if (msg.type === 'job_card') {
                const isApplied = !!appliedJobs[msg.jobId];
                return (
                  <div key={msg.id} className="flex justify-start">
                    <div className="max-w-sm w-full bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-[8px] p-3.5 space-y-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="w-10 h-10 rounded-[8px] text-white text-xs font-bold flex items-center justify-center shrink-0"
                          style={{ backgroundColor: msg.companyColor }}
                        >
                          {msg.companyInitials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold truncate">
                            {msg.title}
                          </div>
                          <div className="text-xs text-[#65676B] dark:text-[#9AA0A6]">
                            {msg.company} - {msg.location}
                          </div>
                          <div className="mt-1 inline-block px-2 py-0.5 rounded-full bg-[#057642]/10 text-[#057642] text-[11px] font-semibold">
                            {msg.matchPercent}% skill match
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isApplied ? (
                          <span className="flex-1 py-1.5 px-3 rounded-full bg-[#057642]/10 text-[#057642] text-xs font-semibold flex items-center justify-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Applied
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => applyToJob(msg.jobId, 'Applied via Job Alerts')}
                            className="flex-1 py-1.5 px-3 rounded-full bg-[#0A66C2] text-white text-xs font-semibold hover:bg-[#004182]"
                          >
                            Apply now
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedJobId(msg.jobId);
                            navigate('/jobs');
                          }}
                          className="flex-1 py-1.5 px-3 rounded-full border border-[#E0DFDC] dark:border-[#2D3238] text-xs font-semibold hover:border-[#191919] flex items-center justify-center gap-1"
                        >
                          View job
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                      <div className="text-[10px] text-[#65676B] dark:text-[#9AA0A6] text-right">
                        {msg.time}
                      </div>
                    </div>
                  </div>
                );
              }

              const isMe = msg.sender === 'me';
              return (
                <div
                  key={msg.id}
                  className={`flex ${isMe ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] sm:max-w-[70%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      isMe
                        ? 'bg-[#0A66C2] text-white rounded-br-sm'
                        : 'bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] text-[#191919] dark:text-[#E9ECEF] rounded-bl-sm'
                    }`}
                  >
                    <p>{msg.text}</p>
                    <div
                      className={`text-[10px] mt-1 text-right ${
                        isMe ? 'text-white/75' : 'text-[#65676B] dark:text-[#9AA0A6]'
                      }`}
                    >
                      {msg.time}
                    </div>
                  </div>
                </div>
              );
            })}

            {typingConvId === activeConv.id && (
              <div className="flex justify-start">
                <div className="bg-white dark:bg-[#1B1F23] border border-[#E0DFDC] dark:border-[#2D3238] rounded-2xl rounded-bl-sm px-4 py-2.5 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#65676B] animate-bounce" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#65676B] animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-[#65676B] animate-bounce [animation-delay:300ms]" />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(inputText);
            }}
            className="p-3 border-t border-[#E0DFDC] dark:border-[#2D3238] flex items-center gap-2"
          >
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleFileAttach}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Attach file"
              className="p-2 rounded-full text-[#65676B] hover:bg-[#F4F2EE] dark:hover:bg-[#252A30]"
            >
              <Paperclip className="w-4 h-4" />
            </button>
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={`Message ${activeConv.name}...`}
              className="flex-1 px-4 py-2 text-sm rounded-full border border-[#E0DFDC] dark:border-[#2D3238] bg-[#F4F2EE]/50 dark:bg-[#111315] focus:outline-none focus:border-[#0A66C2]"
            />
            <button
              type="submit"
              disabled={!inputText.trim()}
              aria-label="Send message"
              className="p-2 rounded-full bg-[#0A66C2] text-white hover:bg-[#004182] disabled:opacity-40"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
