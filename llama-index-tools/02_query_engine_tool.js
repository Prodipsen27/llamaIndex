import { QueryEngineTool } from "llamaindex";

/**
 * 2. CREATING A QUERY ENGINE TOOL (Based on agent.js)
 * 
 * This tool allows the agent to search your Vector Index (Qdrant).
 * It turns a "Search Engine" into a "Tool" the AI can choose to use.
 */

export function createSearchTool(queryEngine) {
  // agent.js Section 7
  return new QueryEngineTool({
    queryEngine: queryEngine,
    metadata: {
      name: "company_docs",
      description: "Search internal company documents for specific facts.",
    },
  });
}

/**
 * WHY USE THIS?
 * Instead of searching the index every time, the agent only searches 
 * when it determines the user's question requires information from the docs.
 */
