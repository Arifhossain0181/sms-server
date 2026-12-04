interface EmbeddingApiResponse {
  data: Array<{
    embedding: number[];
  }>;
}

export class EmbeddingService {
  private readonly dimensions = 384;
  private readonly apiUrl = "https://openrouter.ai/api/v1";
  private readonly apiKey: string;
  private readonly embeddingModel: string;

  constructor() {
    this.apiKey =
      process.env.OPENROUTER_API_KEY ||
      process.env.OPEN_ROUTER_API_KEY ||
      "";
    this.embeddingModel =
      process.env.OPEN_ROUTER_EMBEDING_MODEL ||
      "nvidia/nemotron-3.5-embed-1b:free";

  }

  async generateEmbedding(text: string): Promise<number[]> {
    if (!this.apiKey) {
      throw new Error(
        "OPENROUTER_API_KEY is required to generate embeddings. Set it in the backend environment."
      );
    }

    try {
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
    } catch (error) {
      console.error("Error generating embedding:", error);
      throw error;
    }
  }
}
