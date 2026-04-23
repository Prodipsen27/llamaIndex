import "./00_setup.js"; // Initialize settings first
import { QdrantVectorStore } from "@llamaindex/qdrant";
import { VectorStoreIndex } from "llamaindex";

/**
 * 2. STORING AND INDEXING (Based on agent.js)
 * 
 * Instead of simple local files, we use Qdrant as the Vector Database
 * to store and search our embeddings.
 */

// Connection Setup (agent.js Section 4)
export const vectorStore = new QdrantVectorStore({
  url: "http://localhost:6333",
  collectionName: "my_history_collection",
});

/**
 * getIndex: Connects LlamaIndex to the Qdrant collection.
 */
export async function getIndex() {
  console.log("🔗 Connecting to Qdrant collection...");
  const index = await VectorStoreIndex.fromVectorStore(vectorStore);
  return index;
}
