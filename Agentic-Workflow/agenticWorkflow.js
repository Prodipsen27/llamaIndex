import { OpenAI } from "@llamaindex/openai";
import { createWorkflow, workflowEvent, createStatefulMiddleware } from "@llamaindex/workflow";
import dotenv from "dotenv";
import { register } from "@arizeai/phoenix-otel";

// 1. Setup Environment and Tracing
dotenv.config();

register({
  projectName: "agentic-workflow-demo",
});

const token = process.env.GITHUB_TOKEN;
if (!token) {
  throw new Error("GITHUB_TOKEN is missing in .env file");
}

const main = async () => {
  // 2. LLM Configuration (GitHub Models)
  const llm = new OpenAI({
    baseURL: "https://models.github.ai/inference",
    apiKey: token,
    model: "openai/gpt-4o-mini",
  });

  // 3. Define Workflow Events
  const startEvent = workflowEvent();
  const jokeIdeaEvent = workflowEvent(); 
  const refinedJokeEvent = workflowEvent(); // Intermediate: The joke is drafted
  const stopEvent = workflowEvent();

  // 4. Create Workflow with State Support
  const stateful = createStatefulMiddleware(() => ({}));
  const workflow = stateful.withState(createWorkflow());

  // 5. Define Step Handlers
  
  // STEP 1: Generate a raw joke idea
  workflow.handle([startEvent], async (context, event) => {
    console.log("🎨 Step 1 (Brainstorming): Generating joke idea for:", event.data);
    const response = await llm.chat({
      messages: [{ role: "user", content: `Generate a raw, one-sentence joke idea about: ${event.data}` }],
    });
    return jokeIdeaEvent.with(response.message.content);
  });

  // STEP 2: Refine and polish the joke
  workflow.handle([jokeIdeaEvent], async (context, event) => {
    // We use context.state to track how many times we've refined this specific joke
    const { state } = context;
    state.numRefinements = (state.numRefinements || 0) + 1;
    
    console.log(`✍️ Step 2 (Refining): Polishing attempt #${state.numRefinements}...`);
    
    const response = await llm.chat({
      messages: [{ role: "user", content: `Turn this idea into a high-quality joke. ${state.critique ? `Apply this critique: ${state.critique}` : ""}\nIdea: ${event.data}` }],
    });

    return refinedJokeEvent.with(response.message.content);
  });

  // STEP 3: Critique (Looping & Branching)
  workflow.handle([refinedJokeEvent], async (context, event) => {
    console.log("🧐 Step 3 (Critique): Evaluating quality...");
    const { state } = context;

    // Simulate a quality check / "Thinking" step
    const response = await llm.chat({
      messages: [{ role: "user", content: `Is this joke funny and well-structured? Answer with 'YES' or a short critique.\nJoke: ${event.data}` }],
    });

    const evaluation = response.message.content.toUpperCase();

    // BRANCHING & LOOPING LOGIC
    if (evaluation.includes("YES") || state.numRefinements >= 2) {
      console.log("✅ Quality check passed (or max attempts reached).");
      return stopEvent.with(event.data);
    } else {
      console.log("❌ Quality check failed. Looping back for refinement...");
      state.critique = response.message.content; // Save critique in state for the next loop
      return jokeIdeaEvent.with(event.data); // LOOP BACK to Step 2
    }
  });

  // FINAL STEP
  workflow.handle([stopEvent], (context, event) => {
    console.log("\n✨ Final Polished Result:\n", event.data);
  });

  // 6. Run Workflow
  console.log("🚀 Starting Agentic Workflow with Reflection Loop...");
  const context = workflow.createContext();
  context.sendEvent(startEvent.with("Artificial Intelligence"));
};



main().catch(console.error);
