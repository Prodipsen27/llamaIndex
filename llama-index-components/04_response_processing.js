import { OpenAIAgent } from "@llamaindex/openai";
import { traceChain } from "@arizeai/phoenix-otel";

/**
 * 4. RESPONSE PROCESSING (Based on agent.js)
 * 
 * Demonstrates the Agent's chat execution and how it handles 
 * external context like user IDs.
 */

/**
 * runAgent: Executes a chat cycle.
 * Note the 'toolContext' - this passes data to tools that the AI doesn't see.
 */
export const runAgent = traceChain(async (agent, message) => {
  console.log(`🧠 Agent thinking about: "${message}"`);

  const response = await agent.chat({ 
    message, 
    toolContext: { 'userId': 'user_99' } 
  });

  console.log("\n--- AGENT RESPONSE ---");
  console.log(response.response);
  
  return response;
}, { name: "agent-loop" });

/**
 * Note: The 'response' object contains 'sourceNodes' 
 * which you can use to verify exactly which documents were read.
 */
