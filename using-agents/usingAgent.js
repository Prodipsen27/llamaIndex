import dotenv from "dotenv";
import { AgentWorkflow } from "@llamaindex/workflow";

// 1. Setup Environment and Global Config
import "../llama-index-components/00_setup.js"; 

// 2. Import Component logic
import { getIndex } from "../llama-index-components/02_storing_and_indexing.js";
import { createKnowledgeTool, llm } from "../llama-index-components/03_querying_vector_index.js";

// 3. Import Custom Tools
import { riskTool } from "../llama-index-tools/01_function_tool.js";

dotenv.config();

async function runModularAgent() {
  console.log("🤖 Initializing Modular Agent Workflow...");

  // A. Connect to the Knowledge Base (Qdrant)
  const index = await getIndex();
  const knowledgeTool = createKnowledgeTool(index);

  // B. Assemble the Agent
  // fromTools is the recommended pattern for single-agent workflows
  const agent = AgentWorkflow.fromTools({
    tools: [knowledgeTool, riskTool],
    llm: llm,
    systemPrompt: `You are a professional historian and risk analyst.
    - Use 'knowledge_base' to answer history questions.
    - Use 'calculateRisk' to evaluate transaction risks.
    - If you don't know the answer, say you don't know.`
  });

  // C. Execute a complex query that uses both tools
  const query = "Who was the main figure in the Industrial Revolution documents, and what is the risk of a $1200 payment?";
  
  console.log(`\n💬 User: ${query}`);
  const res = await agent.run(query);

  console.log("\n--- AGENT RESPONSE ---");
  console.log(res.data.result);
}

runModularAgent().catch((err) => {
  console.error("❌ Fatal Error:", err);
});
