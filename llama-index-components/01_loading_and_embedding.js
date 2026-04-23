import { IngestionPipeline } from "llamaindex";
import { SimpleDirectoryReader } from "@llamaindex/readers/directory";
import { traceChain } from "@arizeai/phoenix-otel";
import { embedModel } from "./00_setup.js";
import { Settings } from "llamaindex";

/**
 * 1. LOADING AND EMBEDDING (Based on agent.js)
 * 
 * Uses the IngestionPipeline to transform raw documents 
 * into vector-ready nodes.
 */

/**
 * ingestDocuments: Bridges loading and storing.
 * Wrapped in traceChain for Phoenix Observability.
 */
export const ingestDocuments = traceChain(async (vectorStore) => {
  console.log("📂 Loading documents from ./data...");
  const reader = new SimpleDirectoryReader();
  const documents = await reader.loadData({ directoryPath: "./data" });

  const pipeline = new IngestionPipeline({
    transformations: [Settings.nodeParser, embedModel],
    vectorStore, 
  });

  console.log("🚀 Running Ingestion Pipeline...");
  const nodes = await pipeline.run({ documents });
  console.log(`✅ Ingested ${nodes.length} nodes.`);
  return nodes;
}, { name: "ingestion" });
