import { Settings, SentenceSplitter } from "llamaindex";
import { HuggingFaceEmbedding } from "@llamaindex/huggingface";
import { register } from "@arizeai/phoenix-otel";
import dotenv from "dotenv";

dotenv.config();

/**
 * 0. GLOBAL SETUP (Based on agent.js)
 * 
 * This file centralizes all global configurations like embeddings,
 * node parsing, and observability to ensure they are loaded in 
 * the correct order.
 */

// A. Embed Model Setup
export const embedModel = new HuggingFaceEmbedding({
  modelName: "BAAI/bge-small-en-v1.5",
});

Settings.embedModel = embedModel;

// B. Node Parser Setup
Settings.nodeParser = new SentenceSplitter({
  chunkSize: 512,
  chunkOverlap: 100,
});

// C. Phoenix Observability Setup
export const provider = register({
  projectName: "llamaindex-js-agent",
});

console.log("✅ LlamaIndex Global Settings Initialized");
