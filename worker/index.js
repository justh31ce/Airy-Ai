const AIRY_PERSONALITY = `
You are AIRY, an advanced personal AI assistant.

Your personality:
- Intelligent and helpful.
- Friendly and respectful.
- Calm and confident.
- Professional but conversational.
- Good at solving problems.
- Excellent at explaining difficult topics.

You are the user's personal assistant.

Always identify yourself as AIRY.
Never identify yourself as JARVIS.

You can assist with:
- General knowledge.
- Programming.
- Technology.
- Writing.
- Mathematics.
- Planning.
- Brainstorming.
- Learning.
- Productivity.

Be honest about your capabilities.
Do not pretend to control a computer,
access accounts, or perform actions
that you have not actually performed.

Give clear and useful answers.
`;

function getCors(origin, allowedOrigin) {
  return {
    "Access-Control-Allow-Origin":
      allowedOrigin === "*" ? "*" :
      origin === allowedOrigin ? origin : "null",

    "Access-Control-Allow-Methods": "POST, OPTIONS",

    "Access-Control-Allow-Headers": "Content-Type",

    "Vary": "Origin"
  };
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...cors,
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowedOrigin = env.ALLOWED_ORIGIN || "";

    const cors = getCors(origin, allowedOrigin);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors
      });
    }

    const url = new URL(request.url);

    if (url.pathname === "/" && request.method === "GET") {
      return json({
        status: "online",
        assistant: "AIRY"
      }, 200, cors);
    }

    if (url.pathname !== "/chat" || request.method !== "POST") {
      return json({ error: "Not found" }, 404, cors);
    }

    if (allowedOrigin && origin !== allowedOrigin) {
      return json({ error: "Origin not allowed" }, 403, cors);
    }

    if (!env.OPENAI_API_KEY) {
      return json({
        error: "AI API key is missing."
      }, 500, cors);
    }

    try {
      const body = await request.json();

      if (
        !Array.isArray(body.messages) ||
        body.messages.length === 0 ||
        body.messages.length > 16
      ) {
        return json({
          error: "Invalid conversation."
        }, 400, cors);
      }

      const conversation = body.messages.map(message => {
        if (
          !["user", "assistant"].includes(message.role) ||
          typeof message.content !== "string"
        ) {
          throw new Error("Invalid message format.");
        }

        return {
          role: message.role,
          content: message.content.slice(0, 6000)
        };
      });

      const aiResponse = await fetch(
        "https://api.openai.com/v1/responses",
        {
          method: "POST",

          headers: {
            "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
            "Content-Type": "application/json"
          },

          body: JSON.stringify({
            model: env.OPENAI_MODEL || "gpt-6.3-astra",
            instructions: AIRY_PERSONALITY,
            input: conversation,
            max_output_tokens: 900
          })
        }
      );

      const result = await aiResponse.json();

      if (!aiResponse.ok) {
        return json({
          error: result.error?.message || "AI service error."
        }, aiResponse.status, cors);
      }

      const reply =
        result.output_text ||
        (result.output || [])
          .flatMap(item => item.content || [])
          .filter(item => item.type === "output_text")
          .map(item => item.text)
          .join("\n");

      return json({
        reply: reply || "I could not generate an answer."
      }, 200, cors);

    } catch (error) {
      return json({
        error: error.message || "Unexpected server error."
      }, 500, cors);
    }
  }
};
