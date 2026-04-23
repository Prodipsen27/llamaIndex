import { OpenAI } from "@llamaindex/openai";
import { tool } from "llamaindex";
import { z } from "zod";
import { weatherTool } from "../tools.js";
import dotenv from "dotenv";
import { AgentWorkflow } from "@llamaindex/workflow";
import { QueryEngineTool } from "llamaindex";


// Load environment variables
dotenv.config();

/**
 * USING AGENTS IN LLAMAINDEX (Based on agent.js)
 * 
 * An Agent is a reasoning engine that uses an LLM to decide 
 * which actions to take and in what order.
 */

async function exampleAgentUsage() {
  // 1. LLM CONFIGURATION
  // Matching your agent.js GitHub Models setup
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is missing in .env file");
  }

  const llm = new OpenAI({
    baseURL: "https://models.github.ai/inference",
    apiKey: token,
    model: "openai/gpt-4o-mini",
  });

  /**
   * Multiplies two integers and returns the resulting integer
   */
  const multiplyTool = tool(
    async ({ a, b }) => {
      return a * b;
    },
    {
      name: "multiply",
      description: "Multiply two numbers and return the result.",
      parameters: z.object({
        a: z.number().describe("First number"),
        b: z.number().describe("Second number"),
      }),
    }
  );

  // Initialize AgentWorkflow correctly using the static fromTools method
  const agent = AgentWorkflow.fromTools({
    tools: [multiplyTool, weatherTool],
    llm,
    systemPrompt:
      "Use the provided tools when helpful. Use `multiply` for multiplication and `getWeather` for weather questions. Return a concise final answer.",
  });

  console.log("Agent Workflow initialized...");
let ctx = await agent.createContext();

  // Use .run() to execute the query
  let response = await agent.run("My name is Bob.", ctx);
  console.log(response.data.result);

  response = await agent.run("What was my name again?", ctx);
  console.log(response.data.result);

}


import { getQueryEngineTool } from "./queryengine.js";

async function ragAgentExample() {
  console.log("\n--- RAG AGENT EXAMPLE ---");
  
  const token = process.env.GITHUB_TOKEN;
  const llm = new OpenAI({
    baseURL: "https://models.github.ai/inference",
    apiKey: token,
    model: "openai/gpt-4o-mini",
  });

  // 1. Get the tool from our new modular file
  const knowledgeTool = new QueryEngineTool({
  
    queryEngine: await getQueryEngineTool(),
    name: "knowledge_base",
    description: "Search for information about history documents and the meaning of life in the knowledge base.",
  });

  // 2. Initialize Agent with the knowledge tool
  const agent = AgentWorkflow.fromTools({
    tools: [knowledgeTool, weatherTool],
    llm,
  });

  const query = "What does the knowledge base say about the meaning of life, and what is the weather in London?";
  console.log(`💬 User: ${query}`);
  
  const response = await agent.run(query);
  console.log("\n🤖 Agent Response:");
  console.log(response.data.result);
}

exampleAgentUsage()
  .then(() => ragAgentExample())
  .catch(console.error);
