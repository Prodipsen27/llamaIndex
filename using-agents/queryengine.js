import { OpenAI } from "@llamaindex/openai";
import dotenv from "dotenv";
import { QdrantVectorStore } from "@llamaindex/qdrant";
import { SimpleDirectoryReader } from "@llamaindex/readers/directory";
import {
  SentenceSplitter,
  IngestionPipeline,
  VectorStoreIndex,
  Settings,
  QueryEngineTool,
} from "llamaindex";
import { HuggingFaceEmbedding } from "@llamaindex/huggingface";
import { 
  register, 
  traceChain 
} from "@arizeai/phoenix-otel";

/* ===================== 1. ENV SETUP ===================== */

// Load environment variables
dotenv.config();

// Initialize Phoenix for tracing
const provider = register({
  projectName: "llamaindex-query-engine",
});

const token = process.env.GITHUB_TOKEN;
const endpoint = "https://models.github.ai/inference";
const model = "openai/gpt-4o-mini";

if (!token) {
  throw new Error("❌ GITHUB_TOKEN is missing in .env file");
}

console.log("✅ Environment and Tracing initialized");

/* ===================== 2. INSTRUMENTATION ===================== */

import { 
  OpenInferenceSpanKind,
  getLLMAttributes,
  getRetrieverAttributes,
  getInputAttributes,
  trace
} from "@arizeai/phoenix-otel";

/**
 * Custom instrumentation to bridge LlamaIndex events to Arize Phoenix (OpenTelemetry)
 * Copied from agent.js for consistency.
 */
function instrumentLlamaIndex() {
  const tracer = trace.getTracer("llamaindex-query-engine");
  const spanMap = new Map();

  Settings.callbackManager.on("retrieve-start", (event) => {
    const { query } = event.detail;
    const queryText = typeof query === "string" ? query : JSON.stringify(query);
    const span = tracer.startSpan("retrieve", {
      attributes: {
        "openinference.span.kind": OpenInferenceSpanKind.RETRIEVER,
        ...getInputAttributes(queryText),
      }
    });
    spanMap.set(event.detail.id, span);
  });

  Settings.callbackManager.on("retrieve-end", (event) => {
    const { nodes } = event.detail;
    const span = spanMap.get(event.detail.id);
    if (span) {
      span.setAttributes(getRetrieverAttributes({
        documents: nodes.map(n => ({
          id: n.id_,
          content: n.text,
          metadata: n.metadata
        }))
      }));
      span.end();
      spanMap.delete(event.detail.id);
    }
  });

  Settings.callbackManager.on("llm-start", (event) => {
    const { messages } = event.detail;
    const span = tracer.startSpan("llm", {
      attributes: {
        "openinference.span.kind": OpenInferenceSpanKind.LLM,
        ...getLLMAttributes({
          modelName: model,
          inputMessages: (messages || []).map(m => ({ 
            role: m.role, 
            content: typeof m.content === "string" ? m.content : JSON.stringify(m.content) 
          }))
        })
      }
    });
    spanMap.set(event.detail.id, span);
  });

  Settings.callbackManager.on("llm-end", (event) => {
    const { response } = event.detail;
    const span = spanMap.get(event.detail.id);
    if (span) {
      span.setAttributes(getLLMAttributes({
        outputMessages: [{ role: "assistant", content: response.message.content }]
      }));
      span.end();
      spanMap.delete(event.detail.id);
    }
  });
}

// Start instrumentation
instrumentLlamaIndex();

/* ===================== 3. GLOBAL CONFIG ===================== */

const embedModel = new HuggingFaceEmbedding({
  modelName: "BAAI/bge-small-en-v1.5",
});

Settings.embedModel = embedModel;
Settings.nodeParser = new SentenceSplitter({
  chunkSize: 512,
  chunkOverlap: 100,
});

const llm = new OpenAI({
  baseURL: endpoint,
  apiKey: token,
  model: model,
});
Settings.llm = llm;

console.log("✅ Model configuration set");

/* ===================== 3. VECTOR DB (QDRANT) ===================== */

const vectorStore = new QdrantVectorStore({
  url: "http://localhost:6333",
  collectionName: "my_history_collection", // Reusing the same collection as agent.js
});

console.log("🔗 Connected to Qdrant");

/* ===================== 4. DATA INGESTION ===================== */

/**
 * Ingests documents from the ./data folder into Qdrant.
 * This matches the ingestion logic in agent.js
 */
const ingestDocuments = traceChain(async () => {
  console.log("📂 Loading documents from ../data ...");
  const reader = new SimpleDirectoryReader();
  // Note: Path is ../data because this file is inside using-agents/
  const documents = await reader.loadData({ directoryPath: "../data" });
  console.log(`📄 Loaded ${documents.length} documents`);

  const pipeline = new IngestionPipeline({
    transformations: [
      Settings.nodeParser,
      embedModel,
    ],
    vectorStore,
  });

  console.log("🚀 Starting ingestion into Qdrant...");
  const nodes = await pipeline.run({ documents });
  console.log(`✅ Ingestion complete: ${nodes.length} chunks stored`);
  return nodes;
}, { name: "ingestion" });

/* ===================== 5. EXPORTED COMPONENTS/TOOLS ===================== */

/**
 * getQueryEngine: Initializes and returns the Query Engine.
 */
export async function getQueryEngine() {
  const index = await VectorStoreIndex.fromVectorStore(vectorStore);
  return index.asQueryEngine({
    responseMode: "compact",
  });
}

/**
 * getQueryEngineTool: Wraps the Query Engine into a Tool for Agent use.
 */
export async function getQueryEngineTool() {
  const queryEngine = await getQueryEngine();
  
  return new QueryEngineTool({
    queryEngine,
    metadata: {
      name: "knowledge_base",
      description: "Search for information about history documents and the meaning of life in the knowledge base.",
    },
  });
}

/* ===================== 6. EXECUTION ===================== */

async function main() {
  // Only run if this file is executed directly
  if (process.argv[1] && (process.argv[1].endsWith('queryengine.js'))) {
    // Uncomment the line below to ingest data if it's your first time or if Qdrant is empty
    // await ingestDocuments();

    console.log("🔍 Initializing Query Engine...");
    const queryEngine = await getQueryEngine();

    const query = "What does the knowledge base say about the meaning of life?";
    console.log(`\n💬 Query: "${query}"`);

    // Execute query with tracing
    const response = await traceChain(
      async () => {
        return await queryEngine.query({ query });
      },
      { name: "query-engine-task" }
    );

    // Output result
    console.log("\n--- ✅ QUERY ENGINE RESPONSE ---");
    console.log(response.toString());
    console.log("-------------------------------");

    // Shutdown provider to flush traces
    await provider.shutdown();
    console.log("👋 Traces sent, process finished.");
  }
}

main().catch((err) => {
  console.error("❌ Error running Query Engine:", err);
});
