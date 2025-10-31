// api/voicechat-stream.js
export const config = { runtime: "edge" };

export default async function handler(req) {
  if (req.method !== "POST") return new Response("Method Not Allowed", { status: 405 });

  let body;
  try { body = await req.json(); } catch { return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 }); }
  const { message, contextIndex } = body || {};
  if (!message) return new Response(JSON.stringify({ error: "No message" }), { status: 400 });

  const OPENAI_KEY = process.env.OPENAI_API_KEY;
  if (!OPENAI_KEY) return new Response(JSON.stringify({ error: "Missing OPENAI_API_KEY" }), { status: 500 });

  const QUESTIONS = ["Chào bạn, hôm nay bạn thế nào?","Tôi thấy bạn thường đến họp hơi trễ vài phút. Bạn nghĩ sao về điều này?","Tôi đã giúp bạn hoàn thành phần bài của bạn rồi đó.","Cảm ơn bạn vì cuộc trao đổi hôm nay." ];
  const currentContext = QUESTIONS[Math.min(contextIndex || 0, QUESTIONS.length - 1)];
  const systemPrompt = `Bạn là Mỹ Tiên — chuyên viên nhân sự thân thiện, nói giọng nữ nhẹ nhàng. Phản hồi ngắn (1–2 câu).`;
  const userPrompt = `Câu hỏi: "${currentContext}"\nỨng viên: "${message}"\nHãy trả lời tự nhiên.`;

  try {
    const streamResp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { "Authorization": `Bearer ${OPENAI_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "gpt-4o-mini", stream: true, temperature: 0.7, messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }] })
    });
    return new Response(streamResp.body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" } });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500 });
  }
}
