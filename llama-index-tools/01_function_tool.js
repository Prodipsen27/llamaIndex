import { tool } from "llamaindex";
import { z } from "zod";

/**
 * 1. CREATING A FUNCTION TOOL (Based on tools.js)
 * 
 * A FunctionTool is the most common way to give an agent "hands".
 * It allows the LLM to execute your custom JavaScript code.
 */

// A. Define the logic (The "Action")
// In your code, this receives arguments and a context object.
const calculateRisk = async ({ amount }, context) => {
  const userId = context?.userId || "anonymous";
  console.log(`Calculating risk for ${userId}...`);
  return amount > 1000 ? "High Risk" : "Low Risk";
};

// B. Wrap it as a tool (The "Definition")
// This is what the LLM sees to understand how to use the function.
export const riskTool = tool(calculateRisk, {
  name: "calculateRisk",
  description: "Check the risk level of a specific transaction amount.",
  parameters: z.object({
    amount: z.number().describe("The currency amount to check"),
  }),
});

/**
 * PRO TIP: The 'tool' helper uses Zod to generate the JSON Schema 
 * that OpenAI and other models require for function calling.
 */
