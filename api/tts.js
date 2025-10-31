// api/tts.js
const FPT_TTS_ENDPOINT = "https://api.fpt.ai/hmi/tts/v5";
const sleep = (ms) => new Promise((res) => setTimeout(res, ms));

export default async function handler(req, res) {
  if (req.method === "OPTIONS") { res.setHeader("Access-Control-Allow-Origin","*"); res.setHeader("Access-Control-Allow-Methods","POST,OPTIONS"); res.setHeader("Access-Control-Allow-Headers","Content-Type"); return res.status(200).end(); }
  if (req.method !== "POST") return res.status(405).send("Method Not Allowed");

  const { text } = req.body || {};
  if (!text) return res.status(400).json({ error: "No text provided" });
  const API_KEY = process.env.FPT_API_KEY;
  if (!API_KEY) return res.status(500).json({ error: "FPT_API_KEY not configured" });

  try {
    const ttsResp = await fetch(FPT_TTS_ENDPOINT, {
      method: "POST",
      headers: { "api_key": API_KEY, "voice":"banmai", "speed":"0", "format":"mp3" },
      body: text
    });
    if (!ttsResp.ok) {
      const t = await ttsResp.text().catch(()=>"");
      console.error("FPT TTS failed:", t);
      return res.status(502).json({ error: "FPT request failed", detail: t });
    }
    const ttsJson = await ttsResp.json().catch(()=>null);
    const asyncUrl = ttsJson?.async || ttsJson?.message;
    if (!asyncUrl) return res.status(500).json({ error: "No async URL from FPT", data: ttsJson });

    let audioResp = null;
    for (let i=0;i<12;i++){
      audioResp = await fetch(asyncUrl);
      if (audioResp.ok) break;
      await sleep(700);
    }
    if (!audioResp || !audioResp.ok) return res.status(202).json({ message: "Audio not ready", asyncUrl });

    const buf = Buffer.from(await audioResp.arrayBuffer());
    res.setHeader("Content-Type","audio/mpeg");
    res.send(buf);
  } catch (err) {
    console.error("tts error:", err);
    res.status(500).json({ error: err.message || String(err) });
  }
}
