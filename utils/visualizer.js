
import fs from "fs";
import path from "path";

/**
 * Parses a LlamaIndex workflow file and generates a Mermaid diagram.
 */
export function draw_all_possible_flows(filePath, outputHtml = "flow.html") {
    const code = fs.readFileSync(filePath, "utf-8");

    // 1. Identify Event Definitions
    const eventRegex = /const\s+(\w+)\s*=\s*workflowEvent\(.*?\)/g;
    const eventNames = new Set();
    let match;
    while ((match = eventRegex.exec(code)) !== null) {
        eventNames.add(match[1]);
    }

    // 2. Identify Handlers and their Connections
    const startRegex = /workflow\.handle\(\s*\[\s*([^\]]+?)\s*\]/g;
    const edges = [];
    
    while ((match = startRegex.exec(code)) !== null) {
        const triggerEvents = match[1].split(",").map(e => e.trim());
        const startPos = match.index + match[0].length;
        
        // Find the start of the handler function block {
        const blockStart = code.indexOf("{", startPos);
        if (blockStart === -1) continue;
        
        // Find the matching closing brace }
        let braceCount = 1;
        let blockEnd = blockStart + 1;
        while (braceCount > 0 && blockEnd < code.length) {
            if (code[blockEnd] === "{") braceCount++;
            else if (code[blockEnd] === "}") braceCount--;
            blockEnd++;
        }
        
        const block = code.substring(blockStart, blockEnd);
        
        // Find emits inside the block: .with(
        const emitRegex = /(\w+)\.with\(/g;
        let emitMatch;
        while ((emitMatch = emitRegex.exec(block)) !== null) {
            const emitted = emitMatch[1];
            // Only add if it's a known event
            if (eventNames.has(emitted)) {
                for (const trigger of triggerEvents) {
                    edges.push({ from: trigger, to: emitted });
                }
            }
        }
    }

    // 3. Generate Mermaid Diagram
    let mermaid = "graph TD\n";
    
    for (const event of eventNames) {
        if (event.toLowerCase().includes("start")) {
            mermaid += "    " + event + "([<b>" + event + "</b>])\n";
            mermaid += "    style " + event + " fill:#f9f,stroke:#333,stroke-width:2px\n";
        } else if (event.toLowerCase().includes("stop")) {
            mermaid += "    " + event + "([<b>" + event + "</b>])\n";
            mermaid += "    style " + event + " fill:#00ff00,stroke:#333,stroke-width:2px\n";
        } else {
            mermaid += "    " + event + "[" + event + "]\n";
        }
    }

    // Remove duplicates
    const uniqueEdges = Array.from(new Set(edges.map(e => `${e.from}->${e.to}`))).map(s => {
        const [from, to] = s.split("->");
        return { from, to };
    });

    for (const edge of uniqueEdges) {
        mermaid += "    " + edge.from + " --> " + edge.to + "\n";
    }

    // 4. Create HTML Output
    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Workflow Visualization</title>
    <script src="https://cdn.jsdelivr.net/npm/mermaid/dist/mermaid.min.js"></script>
    <style>
        body { font-family: sans-serif; background: #0f172a; color: white; display: flex; flex-direction: column; align-items: center; padding: 2rem; }
        .container { background: #1e293b; padding: 2rem; border-radius: 1rem; width: 90%; max-width: 1200px; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
        .mermaid { background: white; padding: 2rem; border-radius: 0.5rem; display: flex; justify-content: center; }
        h1 { background: linear-gradient(to right, #60a5fa, #a855f7); -webkit-background-clip: text; -webkit-text-fill-color: transparent; font-size: 2rem; margin-bottom: 2rem; }
    </style>
</head>
<body>
    <h1>Workflow Visualization</h1>
    <div class="container">
        <div class="mermaid">
${mermaid}
        </div>
    </div>
    <script>
        mermaid.initialize({ startOnLoad: true, theme: 'default', flowchart: { useMaxWidth: true, htmlLabels: true } });
    </script>
</body>
</html>
    `;

    fs.writeFileSync(outputHtml, html);
    console.log("✅ Visualization generated: " + outputHtml);
}

if (process.argv[2]) {
    draw_all_possible_flows(process.argv[2], process.argv[3] || "flow.html");
}
