import { multiAgent, agent } from "@llamaindex/workflow";
import dotenv from "dotenv";
import { OpenAI } from "@llamaindex/openai";
import { getQueryEngineTool } from "./queryengine.js";
import { tool } from "llamaindex";
import { z } from "zod";



dotenv.config();

const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN is missing in .env file");
  }

  const llm = new OpenAI({
    baseURL: "https://models.github.ai/inference",
    apiKey: token,
    model: "openai/gpt-4o-mini",
  });

const add = tool(
    async ({ a, b }) => {
      return a + b;
    },
    {
      name: "add",
      description: "Add two numbers and return the result.",
      parameters: z.object({
        a: z.number().describe("First number"),
        b: z.number().describe("Second number"),
      }),
    }
  );
  const sub = tool(
    async ({ a, b }) => {
      return a - b;
    },
    {
      name: "sub",
      description: "substract two numbers and return the result.",
      parameters: z.object({
        a: z.number().describe("First number"),
        b: z.number().describe("Second number"),
      }),
    }
  );

const query_engine_tool = await getQueryEngineTool();

const calculatorAgent = agent({
    name: "calculator",
    description: "Performs basic arithmetic operations",
    systemPrompt: "You are a calculator assistant. Use your tools for any math operation. If you need information about XYZ or history, hand off to the knowledge_base agent.",
    tools: [add, sub],
    llm: llm,
    canHandoffTo: ["knowledge_base"],
});

const queryAgent = agent({
  name: "knowledge_base",
  description: "Looks up information about XYZ",
  systemPrompt: "Use your tool to query a RAG system to answer information about XYZ. If you need math operations, hand off to the calculator agent.",
  tools: [query_engine_tool],
  llm: llm,
  canHandoffTo: ["calculator"],
});

const MultiAgent = multiAgent({
  agents: [calculatorAgent, queryAgent],
  rootAgent: calculatorAgent,
});

const res = await MultiAgent.run("Can you add 1 + 6?");
console.log("Response:", res.data.result);

const res2 = await MultiAgent.run("What does the knowledge base say about the meaning of life?");
console.log("Response 2:", res2.data.result);