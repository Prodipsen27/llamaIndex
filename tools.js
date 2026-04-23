import { tool } from "llamaindex";
import { z } from "zod";

// 1. Define the logic
const getWeather = async ({ location }) => {
  // Replace with actual API call
  return `The weather in ${location} is 22°C and sunny.`;
};

// 2. Wrap it as a tool
export const weatherTool = tool(getWeather, {
  name: "getWeather",
  description: "Use this tool to get the current weather for a specific location.",
  parameters: z.object({
    location: z.string().describe("The city and state, e.g. San Francisco, CA"),
  }),
});


const searchPrivateDocs = async ({ query }, context) => {
  console.log(`DEBUG: searchPrivateDocs called with query: "${query}" and context:`, context);
  const userId = context?.userId;
  if (!userId) {
    console.error("DEBUG: userId is missing in context!");
    return "Error: No userId provided. Please specify who you are.";
  }
  return `Results for "${query}" specific to user ${userId}...`;
};

export const privateSearchTool = tool(searchPrivateDocs, {
  name: "searchPrivateDocs",
  description: "Search the user's private document vault.",
  parameters: z.object({
    query: z.string().describe("The search terms"),
  }),
});
