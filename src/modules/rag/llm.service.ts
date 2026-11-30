import { response } from "express";

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class LLmService {
  private readonly apiUrl = "https://openrouter.ai/api/v1";
  private readonly apiKey: string;
  private readonly model: string;

  constructor() {
    this.apiKey = process.env.OPENROUTER_API_KEY || "";
    this.model =
      process.env.OPEN_ROUTER_LLM_MODEL ||
      "nvidia/nemotron-3-ultra-550b-a55b:free";

  }

  async generateAnswer(
    question: string,
    context: string,
    asJson = false
  ): Promise<string> {
    if (!this.apiKey) {
      throw new Error("OPENROUTER_API_KEY is required to generate answers.");
    }

    const systemMessage = context
      ? "You are a school information assistant. Answer using only the supplied school records. Do not invent or infer missing facts. If the records do not answer the question, say so. Reply in the same language as the question. When asked for the best or top teachers, explain that the records contain no teacher ratings; rank by recorded years of experience and mention relevant qualifications or subject specialization, clearly stating this basis."
      : "You are a school information assistant. No matching school records were found. Do not invent school-specific facts; say that the information could not be found. Reply in the same language as the question.";
    const userMessage = [
      `School records:\n${context || "(No matching records found.)"}`,
      `Question: ${question}`,
      asJson
        ? 'Return valid JSON with this shape: {"answer": "string"}.'
        : "Answer:",
    ].join("\n\n");
    const payload: {
      model: string;
      messages: Array<{ role: "system" | "user"; content: string }>;
      temperature: number;
      max_tokens: number;
      response_format?: { type: "json_object" };
    } = {
      model: this.model,
      messages: [
        { role: "system", content: systemMessage },
        { role: "user", content: userMessage },
      ],
      temperature: 0.1,
      max_tokens: 1500,
    };

    if (asJson && /openai|gpt-4/i.test(this.model)) {
      payload.response_format = { type: "json_object" };
    }

    try {
      const response = await fetch(`${this.apiUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://sms-backend.vercel.app",
          "X-Title": "SMS Backend",
        },
        body: JSON.stringify(payload),
      });

      const responseBody: unknown = await response.json();
      if (!response.ok) {
        const errorMessage =
          responseBody &&
          typeof responseBody === "object" &&
          "error" in responseBody &&
          responseBody.error &&
          typeof responseBody.error === "object" &&
          "message" in responseBody.error &&
          typeof responseBody.error.message === "string"
            ? responseBody.error.message
            : response.statusText;
        throw new Error(
          `OpenRouter request failed (${response.status}): ${errorMessage}`
        );
      }

      const completion = responseBody as ChatCompletionResponse;
      const answer = completion.choices?.[0]?.message?.content;
      if (typeof answer !== "string" || !answer.trim()) {
        throw new Error("OpenRouter returned no answer content.");
      }
     const data :any = await response.json();
      return data.choices?.[0]?.message?.content || "";
    } catch (error) {
      console.error("Error generating answer from OpenRouter:", error);
      throw error;
    }
  }
}
