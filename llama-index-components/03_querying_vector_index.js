import { OpenAI } from "@llamaindex/openai";
import { Settings, QueryEngineTool } from "llamaindex";

/**
 * 3. QUERYING, PROMPTS & LLMS (Based on agent.js)
 * 
 * Configures the OpenAI model using the GitHub Models endpoint
 * and prepares the Index as a Tool for the Agent.
 */

// LLM Config (agent.js Section 6)
// This uses gpt-4o-mini hosted on GitHub Models
export const llm = new OpenAI({
  baseURL: "https://models.github.ai/inference",
  apiKey: process.env.GITHUB_TOKEN,
  model: "openai/gpt-4o-mini",
});

Settings.llm = llm;

/**
 * createKnowledgeTool: Wraps the Vector Index into a Tool.
 * This allows the Agent to "decide" when to search the knowledge base.
 */
export function createKnowledgeTool(index) {
  const queryEngine = index.asQueryEngine({ 
    responseMode: "compact" 
  });

  return new QueryEngineTool({
    queryEngine,
    metadata: {
      name: "knowledge_base",
      description: "Search for information about history documents in the knowledge base.",
    },
  });
}
