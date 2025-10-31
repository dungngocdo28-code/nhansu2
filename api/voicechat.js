// api/voicechat.js
const FPT_TTS_ENDPOINT = "https://api.fpt.ai/hmi/tts/v5";
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");

  const { message, contextIndex } = req.body || {};
  if (!message) return res.status(400).json({ error: "No message" });

  const OPENAI_KEY = process.env.OPENAI_API_KEY;
  const FPT_API_KEY = process.env.FPT_API_KEY;
  if (!OPENAI_KEY || !FPT_API_KEY)
    return res.status(500).json({ error: "Missing API keys" });

  const QUESTIONS = [
    "Chào bạn, hôm nay bạn thế nào?",
    "Tôi thấy bạn thường đến họp hơi trễ vài phút. Bạn nghĩ sao về điều này?",
    "Tôi đã giúp bạn hoàn thành phần bài của bạn rồi đó.",
    "Cảm ơn bạn vì cuộc trao đổi hôm nay."
  ];
  const currentContext = QUESTIONS[Math.min(contextIndex || 0, QUESTIONS.length - 1)];

  const systemPrompt = `Bạn là Mỹ Tiên — chuyên viên nhân sự thân thiện, giọng nữ nhẹ nhàng. Trả lời ngắn, tự nhiên.`;
  const userPrompt = `Câu hỏi: "${currentContext}"\nỨng viên: "${message}"\nPhản hồi:`;

  try {
    // 1. gọi OpenAI
    const gptResp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${OPENAI_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt }
        ],
        max_tokens: 120,
        temperature: 0.7
      })
    });

    if (!gptResp.ok) {
      const t = await gptResp.text().catch(()=>"");
      console.error("OpenAI error:", t);
      return res.status(502).json({ error: "OpenAI failed", detail: t });
    }

    const gptJson = await gptResp.json();
    const reply = gptJson?.choices?.[0]?.message?.content?.trim() || "Cảm ơn bạn nhé!";

    // 2. gọi FPT TTS -> lấy async URL
    const ttsResp = await fetch(FPT_TTS_ENDPOINT, {
      method: "POST",
      headers: { "api_key": FPT_API_KEY, "voice": "banmai", "speed": "0", "format": "mp3" },
      body: reply
    });

    if (!ttsResp.ok) {
      const t = await ttsResp.text().catch(()=>"");
      console.error("FPT TTS request failed:", t);
      return res.status(502).json({ error: "FPT request failed", detail: t });
    }

    const ttsJson = await ttsResp.json().catch(()=>null);
    const asyncUrl = ttsJson?.async || ttsJson?.message;
    if (!asyncUrl) return res.status(500).json({ error: "No async URL", data: ttsJson });

    // 3. poll audio
    let audioResp = null;
    for (let i=0;i<12;i++){
      audioResp = await fetch(asyncUrl);
      if (audioResp.ok) break;
      await sleep(700);
    }
    if (!audioResp || !audioResp.ok) return res.status(202).json({ message: "Audio not ready", asyncUrl });

    const buf = Buffer.from(await audioResp.arrayBuffer());
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("X-Reply-Text", encodeURIComponent(reply));
    res.send(buf);
  } catch (err) {
    console.error("voicechat error:", err);
    res.status(500).json({ error: err.message || String(err) });
  }
}
