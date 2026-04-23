import { OpenAI, OpenAIAgent } from "@llamaindex/openai";
import dotenv from "dotenv";
import { QdrantVectorStore } from "@llamaindex/qdrant";
import { SimpleDirectoryReader } from "@llamaindex/readers/directory";
import {
  SentenceSplitter,
  IngestionPipeline,
  VectorStoreIndex,
  Settings,
  FaithfulnessEvaluator,
  QueryEngineTool
} from "llamaindex";
import { HuggingFaceEmbedding } from "@llamaindex/huggingface";
import { 
  register, 
  traceChain, 
  withSpan,
  OpenInferenceSpanKind,
  getLLMAttributes,
  getRetrieverAttributes,
  getInputAttributes,
  trace
} from "@arizeai/phoenix-otel";
import { weatherTool, privateSearchTool } from "./tools.js";



/* ===================== 1. ENV SETUP ===================== */

// Load environment variables from .env
dotenv.config();

// Initialize Phoenix/LlamaTrace registration
const provider = register({
  projectName: "llamaindex-js-agent",
});

// GitHub-hosted LLM configuration
const token = process.env.GITHUB_TOKEN;
const endpoint = "https://models.github.ai/inference";
const model = "openai/gpt-4o-mini";

if (!token) {
  throw new Error("❌ GITHUB_TOKEN is missing in .env file");
}

console.log("✅ Environment variables loaded");

/* ===================== 2. INSTRUMENTATION ===================== */

/**
 * Custom instrumentation to bridge LlamaIndex events to Arize Phoenix (OpenTelemetry)
 */
function instrumentLlamaIndex() {
  const tracer = trace.getTracer("llamaindex-js-agent");
  const spanMap = new Map();

  // 1. Retrieval Instrumentation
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

  // 2. LLM Instrumentation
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

  // 3. Tool/Function Instrumentation
  Settings.callbackManager.on("function-call-start", (event) => {
    const { tool, input } = event.detail;
    const span = tracer.startSpan(`tool-${tool.name}`, {
      attributes: {
        "openinference.span.kind": OpenInferenceSpanKind.TOOL,
        "tool.name": tool.name,
        "tool.description": tool.description,
        ...getInputAttributes(input),
      }
    });
    spanMap.set(event.detail.id, span);
  });

  Settings.callbackManager.on("function-call-end", (event) => {
    const { output } = event.detail;
    const span = spanMap.get(event.detail.id);
    if (span) {
      span.setAttributes({
        "tool.output": typeof output === "string" ? output : JSON.stringify(output)
      });
      span.end();
      spanMap.delete(event.detail.id);
    }
  });
}

// Start LlamaIndex instrumentation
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

console.log("✅ Embedding + chunking configuration set");

/* ===================== 4. VECTOR DB (QDRANT) ===================== */

const vectorStore = new QdrantVectorStore({
  url: "http://localhost:6333",
  collectionName: "my_history_collection",
});

console.log("🔗 Connected to Qdrant at http://localhost:6333");

/* ===================== 5. DATA INGESTION ===================== */

const ingestDocuments = traceChain(async () => {
  console.log("📂 Loading documents from ./data ...");
  const reader = new SimpleDirectoryReader();
  const documents = await reader.loadData({ directoryPath: "./data" });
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
  console.log(`✅ Ingestion complete: ${nodes.length} chunks stored in Qdrant`);
  return nodes;
}, { name: "ingestion" });

// Only ingest if the collection is empty or for first run
await ingestDocuments();

/* ===================== 6. INDEX + LLM SETUP ===================== */

const index = await VectorStoreIndex.fromVectorStore(vectorStore);

const llm = new OpenAI({
  baseURL: endpoint,
  apiKey: token,
  model: model,
});

Settings.llm = llm;
const evaluator = new FaithfulnessEvaluator();

/* ===================== 7. QUERY ENGINE TOOL ===================== */

const queryEngine = index.asQueryEngine({
  responseMode: "compact",
});

const queryEngineTool = new QueryEngineTool({
  queryEngine: queryEngine,
  metadata: {
    name: "knowledge_base",
    description: "Search for information about the meaning of life and history documents in the knowledge base.",
  },
});

console.log("🔍 Query engine tool initialized");

/* ===================== 8. AGENT SETUP ===================== */

const agent = new OpenAIAgent({
  tools: [weatherTool, privateSearchTool, queryEngineTool],
  llm: llm,
});

console.log("🤖 Agent initialized");


/* ===================== 9. AGENT EXECUTION ===================== */

const runAgent = traceChain(
  async (message, userId) => {
    console.log(`\n🧠 User Message: "${message}"`);

    // Run agent with toolContext to satisfy privateSearchTool
    const response = await agent.chat({ 
      message, 
      toolContext: { 'userId': 'user_99' } 
    });

    // If the response used retrieval, we can evaluate it
    // Note: In a real agent, you'd extract sources from response.sourceNodes
    if (response.sourceNodes && response.sourceNodes.length > 0) {
      const evaluation = await evaluator.evaluateResponse({ 
        query: message, 
        response 
      });
      console.log(`⚖️  Faithfulness: ${evaluation.passing ? "✅ PASS" : "❌ FAIL"}`);
    }

    return response;
  },
  { name: "agent-loop" }
);

// Complex query that triggers multiple tools
const complexQuery = "What is the weather in Paris, check my private docs (user_99) for travel plans, and what does our knowledge base say about the meaning of life?";
const agentResult = await runAgent(complexQuery, "user_99");

// Output result
console.log("\n--- ✅ FINAL AGENT RESPONSE ---");
console.log(agentResult.response);
console.log("-------------------------------");

// Shutdown provider to ensure all traces are sent
await provider.shutdown();
console.log("👋 Traces sent, shutting down.");