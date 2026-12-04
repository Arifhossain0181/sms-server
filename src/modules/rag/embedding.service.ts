interface EmbeddingApiResponse {
  data: Array<{
    embedding: number[];
  }>;
}

interface GeminiEmbeddingResponse {
  embedding?: {
    values?: unknown;
  };
}

export class EmbeddingService {
  private readonly dimensions = 384;
  private readonly apiUrl = "https://openrouter.ai/api/v1";
  private readonly geminiUrl =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent";
  private readonly apiKey: string;
  private readonly geminiApiKey: string;
  private readonly embeddingModel: string;

  constructor() {
    this.apiKey =
      process.env.OPENROUTER_API_KEY ||
      process.env.OPEN_ROUTER_API_KEY ||
      "";
    this.geminiApiKey = process.env.GEMINI_API_KEY || "";
    this.embeddingModel =
      process.env.OPEN_ROUTER_EMBEDING_MODEL ||
      "nvidia/nemotron-3.5-embed-1b:free";
  }

  private async generateOpenRouterEmbedding(text: string): Promise<number[]> {
    const response = await fetch(`${this.apiUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify({
        model: this.embeddingModel,
        input: text,
        dimensions: this.dimensions,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `OpenRouter embedding request failed (${response.status}): ${errorText}`
      );
    }

    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== "object" ||
      !("data" in data) ||
      !Array.isArray(data.data) ||
      data.data.length === 0 ||
      !data.data[0] ||
      typeof data.data[0] !== "object" ||
      !("embedding" in data.data[0]) ||
      !Array.isArray(data.data[0].embedding) ||
      !data.data[0].embedding.every(
        (value: unknown): value is number =>
          typeof value === "number" && Number.isFinite(value)
      )
    ) {
      throw new Error("Invalid embedding response from OpenRouter.");
    }

    const embedding = (data as EmbeddingApiResponse).data[0].embedding;
    if (embedding.length !== this.dimensions) {
      throw new Error(
        `Embedding model returned ${embedding.length} dimensions; the document_embeddings table requires ${this.dimensions}.`
      );
    }

    return embedding;
  }

  private async generateGeminiEmbedding(text: string): Promise<number[]> {
    const response = await fetch(`${this.geminiUrl}?key=${this.geminiApiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "models/gemini-embedding-001",
        content: { parts: [{ text }] },
        outputDimensionality: this.dimensions,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(
        `Gemini embedding request failed (${response.status}): ${errorText}`
      );
    }

    const data = (await response.json()) as GeminiEmbeddingResponse;
    const values = data.embedding?.values;
    if (
      !Array.isArray(values) ||
      !values.every(
        (value: unknown): value is number =>
          typeof value === "number" && Number.isFinite(value)
      )
    ) {
      throw new Error("Invalid embedding response from Gemini.");
    }

    if (values.length !== this.dimensions) {
      throw new Error(
        `Gemini embedding model returned ${values.length} dimensions; expected ${this.dimensions}.`
      );
    }

    return values;
  }

  async generateEmbedding(text: string): Promise<number[]> {
    if (!this.apiKey && !this.geminiApiKey) {
      throw new Error(
        "OPENROUTER_API_KEY or GEMINI_API_KEY is required to generate embeddings."
      );
    }

    if (this.apiKey) {
      try {
        return await this.generateOpenRouterEmbedding(text);
      } catch (openRouterError) {
        if (!this.geminiApiKey) {
          console.error("Error generating embedding:", openRouterError);
          throw openRouterError;
        }
        console.warn(
          "OpenRouter embedding failed, falling back to Gemini:",
          openRouterError instanceof Error
            ? openRouterError.message
            : openRouterError
        );
      }
    }

    try {
      return await this.generateGeminiEmbedding(text);
    } catch (error) {
      console.error("Error generating embedding:", error);
      throw error;
    }
  }
}
