import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";

const app = express();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/status", (_req, res) => {
  res.json({ configured: Boolean(process.env.OPENAI_API_KEY) });
});

app.post("/api/chat", async (req, res) => {
  const { message, code = "", history = [] } = req.body ?? {};
  if (!process.env.OPENAI_API_KEY) {
    return res.status(503).json({ error: "أضف مفتاح API في ملف .env على الخادم أولاً." });
  }
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ error: "اكتب طلبك أولاً." });
  }
  if (message.length > 12000 || String(code).length > 30000) {
    return res.status(413).json({ error: "النص طويل جدًا. اختصر الطلب أو السكربت." });
  }

  const prior = Array.isArray(history) ? history.slice(-8).map(m => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: String(m.content ?? "").slice(0, 5000)
  })) : [];

  const prompt = [
    "أنت ZXR Studio AI، مساعد متخصص في Roblox Studio ولغة Luau.",
    "أجب بالعربية بشكل واضح. عند طلب سكربت، أعط كود Luau كاملاً قابلاً للنسخ.",
    "اذكر هل الكود Script أو LocalScript أو ModuleScript وأين يوضع داخل Explorer.",
    "لا تدّعِ أنك شغّلت الكود داخل Roblox Studio. نبّه إلى متطلبات الاختبار الفعلي عند الحاجة.",
    code ? `السكربت الحالي للمراجعة:\n${String(code).slice(0, 30000)}` : ""
  ].filter(Boolean).join("\n\n");

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.3-codex",
        instructions: prompt,
        input: [...prior, { role: "user", content: message }]
      })
    });
    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "تعذر الاتصال بخدمة OpenAI."
      });
    }
    const output = data.output_text || (data.output || [])
      .flatMap(item => item.content || [])
      .filter(part => part.type === "output_text")
      .map(part => part.text).join("\n");
    res.json({ reply: output || "لم يصل رد نصي. جرّب مرة أخرى." });
  } catch (err) {
    res.status(500).json({ error: "تعذر الاتصال بالخادم. تحقق من الإنترنت وإعدادات الخادم." });
  }
});

app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`ZXR Studio AI running on http://localhost:${port}`));
