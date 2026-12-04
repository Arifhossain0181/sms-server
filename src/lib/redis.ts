import { createClient, type RedisClientType } from "redis";

class RedisService {
  private client: RedisClientType | null = null;
  private isConnected = false;

  async connect(): Promise<void> {
    if (this.client?.isOpen) {
      return;
    }

    try {
      const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
      const client: RedisClientType = createClient({ url: redisUrl });

      client.on("error", (err) => {
        console.error("Redis Client Error", err);
        this.isConnected = false;
      });

      client.on("connect", () => {
        console.log("Redis connection established");
        this.isConnected = true;
      });

      client.on("ready", () => {
        console.log("Redis client is ready");
        this.isConnected = true;
      });

      client.on("end", () => {
        console.log("Redis client disconnected");
        this.isConnected = false;
      });

      client.on("reconnecting", () => {
        console.log("Redis client reconnecting");
        this.isConnected = false;
      });

      this.client = client;
      await this.client.connect();
      this.isConnected = true;
      console.log("Connected to Redis");
    } catch (error) {
      console.error("Error connecting to Redis:", error);
    }
  }

  private ensureConnected(): RedisClientType {
    if (!this.client || !this.isConnected) {
      throw new Error("Redis client is not connected. Call connect() first.");
    }
    return this.client;
  }

  async get(key: string ,value:any ,ttlInSecound: number): Promise<string | null> {
    try {
      const client = this.ensureConnected();
      const stringavalue = typeof value === "string" ? value : JSON.stringify(value);
      await client.set(key,stringavalue,{EX: ttlInSecound});
      return value;
    } catch (error) {
      console.error("Error getting value from Redis:", error);
      return null;
    }
  }

  async set(key: string, value: string, expirationInSeconds?: number): Promise<void> {
    try {
      const client = this.ensureConnected();
      if (expirationInSeconds !== undefined && expirationInSeconds > 0) {
        await client.setEx(key, expirationInSeconds, value);
      } else {
        await client.set(key, value);
      }
    } catch (error) {
      console.error("Error setting value in Redis:", error);
    }
  }

  async uPdate(key: string, value: string, expirationInSeconds?: number): Promise<void> {
    try {
      await this.set(key, value, expirationInSeconds);
    } catch (error) {
      console.error("Error updating value in Redis:", error);
    }
  }

  async delete(key: string): Promise<void> {
    try {
      const client = this.ensureConnected();
      await client.del(key);
    } catch (error) {
      console.error("Error deleting value from Redis:", error);
    }
  }

  async isAavailable(_key?: string): Promise<boolean> {
    try {
      const client = this.ensureConnected();
      await client.ping();
      return true;
    } catch (error) {
      console.error("Error checking if key is available in Redis:", error);
      return false;
    }
  }

  async disconnectRedis(): Promise<void> {
    try {
      if (this.client && this.isConnected) {
        await this.client.quit();
        this.isConnected = false;
        this.client = null;
        console.log("Disconnected from Redis");
      }
    } catch (error) {
      console.error("Error disconnecting from Redis:", error);
    }
  }
}

export const redisService = new RedisService();
