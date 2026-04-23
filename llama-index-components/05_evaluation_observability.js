import { FaithfulnessEvaluator } from "llamaindex";
import { provider } from "./00_setup.js";

/**
 * 5. EVALUATION AND OBSERVABILITY (Based on agent.js)
 * 
 * Uses the FaithfulnessEvaluator to check for hallucinations.
 * Tracing is handled globally via 00_setup.js.
 */

// B. Evaluator Setup (agent.js Section 6)
const evaluator = new FaithfulnessEvaluator();

/**
 * evaluateResponse: Checks if the AI's answer actually matches 
 * the retrieved source documents.
 */
export async function evaluateResponse(query, response) {
  if (response.sourceNodes && response.sourceNodes.length > 0) {
    console.log("⚖️ Starting Faithfulness Evaluation...");
    const evaluation = await evaluator.evaluateResponse({ 
      query, 
      response 
      // Note: In some versions, you might need to pass the llm explicitly if Settings.llm isn't used
    });
    
    console.log(`Result: ${evaluation.passing ? "✅ PASS" : "❌ FAIL"}`);
    if (evaluation.feedback) console.log(`Feedback: ${evaluation.feedback}`);
    
    return evaluation;
  }
  console.log("⚠️ No sources found to evaluate.");
}

export { provider };
