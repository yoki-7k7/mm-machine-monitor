/* The chatbot runs inside the same FastAPI server at /assistant/api/chat.
   Gemini credentials are strictly server-side, never embed keys in JavaScript. */
window.MM_CHAT_CONFIG = {
  endpoint: '/assistant/api/chat',
  timeoutMs: 120000,
  createPayload: ({message, history, page}) => {
    const msgs=history.filter(m=>m && (m.role==='user'||m.role==='assistant') && typeof m.content==='string')
      .slice(-11).map(m=>({role:m.role,content:m.content.slice(0,2000)}));
    msgs.push({role:'user',content:message});
    return {messages:msgs,lang:/[\u0600-\u06FF]/.test(message)?'ar':'en'};
  },
  getReply: (data) => data?.reply ?? null
};
