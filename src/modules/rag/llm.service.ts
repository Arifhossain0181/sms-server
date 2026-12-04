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

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{
        text?: string;
      }>;
    };
  }>;
  error?: {
    message?: string;
  };
}

export class LLmService {
  private readonly apiUrl = "https://openrouter.ai/api/v1";
  private readonly geminiUrl =
    "https://generativelanguage.googleapis.com/v1beta/models";
  private readonly apiKey: string;
  private readonly geminiApiKey: string;
  private readonly model: string;
  private readonly geminiModel: string;

  constructor() {
    this.apiKey =
      process.env.OPENROUTER_API_KEY ||
      process.env.OPEN_ROUTER_API_KEY ||
      "";
    this.geminiApiKey = process.env.GEMINI_API_KEY || "";
    this.model =
      process.env.OPEN_ROUTER_LLM_MODEL ||
      "nvidia/nemotron-3-ultra-550b-a55b:free";
    this.geminiModel = (
      process.env.GEMINI_RAG_MODEL || "gemini-3.5-flash-lite"
    ).replace(/^models\//, "");
  }

  private async generateWithOpenRouter(
    systemMessage: string,
    userMessage: string,
    asJson: boolean
  ): Promise<string> {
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
    return answer;
  }

  private async generateWithGemini(
    systemMessage: string,
    userMessage: string,
    asJson: boolean
  ): Promise<string> {
    const response = await fetch(
      `${this.geminiUrl}/${this.geminiModel}:generateContent?key=${this.geminiApiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemMessage }],
          },
          contents: [
            {
              parts: [{ text: userMessage }],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1500,
            ...(asJson ? { responseMimeType: "application/json" } : {}),
          },
        }),
      }
    );

    const body = (await response.json()) as GeminiGenerateResponse;
    if (!response.ok) {
      throw new Error(
        `Gemini request failed (${response.status}): ${body.error?.message || response.statusText}`
      );
    }

    const answer = body.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("")
      .trim();
    if (!answer) {
      throw new Error("Gemini returned no answer content.");
    }

    return answer;
  }

  async generateAnswer(
    question: string,
    context: string,
    asJson = false
  ): Promise<string> {
    if (!this.apiKey && !this.geminiApiKey) {
      throw new Error(
        "OPENROUTER_API_KEY or GEMINI_API_KEY is required to generate answers."
      );
    }

    const systemMessage = context
      ? "You are a school information assistant. Answer using only the supplied school records. Do not invent or infer missing facts. If the records do not answer the question, say so. Reply in the same language as the question. When asked about a specific student, teacher, or exam, present all available details clearly from the matching record(s) (such as Name, ID, Class, Section, Roll Number, Email, Phone, Parent/Guardian, Address, Date of Birth, Gender, Blood Group, Religion, School, Status, Attendance, Exam Marks, or Schedules) without mixing details between people. When asked for the best or top teachers, explain that the records contain no teacher ratings; rank by recorded years of experience and mention relevant qualifications or subject specialization, clearly stating this basis."
      : "You are a school information assistant. No matching school records were found. Do not invent school-specific facts; say that the information could not be found. Reply in the same language as the question.";
    const userMessage = [
      `School records:\n${context || "(No matching records found.)"}`,
      `Question: ${question}`,
      asJson
        ? 'Return valid JSON with this shape: {"answer": "string"}.'
        : "Answer:",
    ].join("\n\n");

    if (this.apiKey) {
      try {
        return await this.generateWithOpenRouter(
          systemMessage,
          userMessage,
          asJson
        );
      } catch (openRouterError) {
        if (!this.geminiApiKey) {
          console.error(
            "Error generating answer from OpenRouter:",
            openRouterError
          );
          throw openRouterError;
        }
        console.warn(
          "OpenRouter LLM failed, falling back to Gemini:",
          openRouterError instanceof Error
            ? openRouterError.message
            : openRouterError
        );
      }
    }

    try {
      return await this.generateWithGemini(systemMessage, userMessage, asJson);
    } catch (error) {
      console.error("Error generating answer from Gemini:", error);
      throw error;
    }
  }
}
