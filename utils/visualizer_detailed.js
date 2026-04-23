
import fs from "fs";
import path from "path";

/**
 * Generates a detailed Mermaid diagram with both Events and Steps.
 */
export function draw_detailed_flow(filePath, outputHtml = "flow_detailed.html") {
    const code = fs.readFileSync(filePath, "utf-8");

    // 1. Identify Event Definitions
    const eventRegex = /const\s+(\w+)\s*=\s*workflowEvent\(.*?\)/g;
    const eventNames = new Set();
    let match;
    while ((match = eventRegex.exec(code)) !== null) {
        eventNames.add(match[1]);
    }

    // 2. Identify Handlers (Steps)
    const startRegex = /workflow\.handle\(\s*\[\s*([^\]]+?)\s*\]/g;
    const steps = [];
    let stepCount = 0;
    
    while ((match = startRegex.exec(code)) !== null) {
        stepCount++;
        const triggerEvents = match[1].split(",").map(e => e.trim());
        const startPos = match.index;
        
        // Try to find a label in the comment above
        const preCode = code.substring(Math.max(0, startPos - 100), startPos);
        const commentMatch = preCode.match(/\/\/\s*(?:STEP\s*\d+:?\s*)?([^\n\r]+)/i);
        let stepLabel = commentMatch ? commentMatch[1].trim() : `Step ${stepCount}`;
        // Clean label for mermaid
        const stepId = `step_${stepCount}`;
        
        // Find the block
        const blockStart = code.indexOf("{", startPos);
        if (blockStart === -1) continue;
        
        let braceCount = 1;
        let blockEnd = blockStart + 1;
        while (braceCount > 0 && blockEnd < code.length) {
            if (code[blockEnd] === "{") braceCount++;
            else if (code[blockEnd] === "}") braceCount--;
            blockEnd++;
        }
        
        const block = code.substring(blockStart, blockEnd);
        
        // Find emits
        const emitRegex = /(\w+)\.with\(/g;
        let emitMatch;
        const emittedEvents = new Set();
        while ((emitMatch = emitRegex.exec(block)) !== null) {
            if (eventNames.has(emitMatch[1])) {
                emittedEvents.add(emitMatch[1]);
            }
        }
        
        steps.push({
            id: stepId,
            label: stepLabel,
            triggers: triggerEvents,
            emits: Array.from(emittedEvents)
        });
    }

    // 3. Generate Mermaid
    let mermaid = "graph LR\n"; // Left-to-Right layout like in the image
    
    // Style Definitions
    mermaid += "    %% Style Definitions\n";
    mermaid += "    classDef stepStyle fill:#add8e6,stroke:#333,stroke-width:1px,color:#000,rx:5,ry:5\n";
    mermaid += "    classDef startStyle fill:#e0b0ff,stroke:#333,stroke-width:1px,color:#000\n";
    mermaid += "    classDef stopStyle fill:#ffb07c,stroke:#333,stroke-width:1px,color:#000\n";
    mermaid += "    classDef eventStyle fill:#90ee90,stroke:#333,stroke-width:1px,color:#000\n";

    // Add Event Nodes
    for (const event of eventNames) {
        let styleClass = "eventStyle";
        if (event.toLowerCase().includes("start")) styleClass = "startStyle";
        else if (event.toLowerCase().includes("stop")) styleClass = "stopStyle";
        
        mermaid += `    ${event}(["${event}"]):::${styleClass}\n`;
    }

    // Add Step Nodes and Edges
    for (const step of steps) {
        mermaid += `    ${step.id}["${step.label}"]:::stepStyle\n`;
        
        // Edges from triggers to step
        for (const trigger of step.triggers) {
            mermaid += `    ${trigger} --> ${step.id}\n`;
        }
        
        // Edges from step to emits
        for (const emit of step.emits) {
            mermaid += `    ${step.id} --> ${emit}\n`;
        }
    }

    // 4. Create HTML Output
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Detailed Workflow Visualization</title>
    <script src="https://cdn.jsdelivr.net/npm/mermaid/dist/mermaid.min.js"></script>
    <style>
        body { font-family: 'Inter', sans-serif; background: #f8fafc; color: #1e293b; display: flex; flex-direction: column; align-items: center; padding: 2rem; margin: 0; }
        .container { background: white; padding: 3rem; border-radius: 1.5rem; width: 95%; max-width: 1400px; box-shadow: 0 20px 25px -5px rgba(0, 0, 0, 0.1); border: 1px solid #e2e8f0; }
        h1 { font-size: 2.5rem; font-weight: 800; margin-bottom: 0.5rem; color: #0f172a; }
        p { color: #64748b; margin-bottom: 2.5rem; font-size: 1.1rem; }
        .mermaid { display: flex; justify-content: center; }
    </style>
</head>
<body>
    <h1>Detailed Workflow Flow</h1>
    <p>Visualizing Events and Step Handlers for <code>${path.basename(filePath)}</code></p>
    <div class="container">
        <div class="mermaid">
${mermaid}
        </div>
    </div>
    <script>
        mermaid.initialize({ 
            startOnLoad: true, 
            theme: 'base',
            themeVariables: {
                primaryColor: '#add8e6',
                edgeColor: '#64748b',
                fontFamily: 'Inter'
            },
            flowchart: { 
                curve: 'basis',
                padding: 20
            }
        });
    </script>
</body>
</html>
    `;

    fs.writeFileSync(outputHtml, html);
    console.log("✅ Detailed visualization generated: " + outputHtml);
}

if (process.argv[2]) {
    draw_detailed_flow(process.argv[2], process.argv[3] || "flow_detailed.html");
}
