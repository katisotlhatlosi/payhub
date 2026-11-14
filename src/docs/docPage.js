const { getOpenApiSpec } = require('./openapi');

function renderDocPage() {
  const spec = getOpenApiSpec();

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PayHub Payment Processing REST API</title>
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --card-border: #334155;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --accent: #3b82f6;
      --accent-hover: #2563eb;
      --get: #0ea5e9;
      --post: #10b981;
      --put: #f59e0b;
      --delete: #ef4444;
      --code-bg: #090d16;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background-color: var(--bg);
      color: var(--text);
      line-height: 1.6;
      padding: 0;
    }
    header {
      background: #111827;
      border-bottom: 1px solid var(--card-border);
      padding: 2rem;
      position: sticky;
      top: 0;
      z-index: 100;
    }
    .header-content {
      max-width: 1200px;
      margin: 0 auto;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 1rem;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }
    .badge-hub {
      background: linear-gradient(135deg, #3b82f6, #8b5cf6);
      color: white;
      padding: 0.25rem 0.6rem;
      border-radius: 6px;
      font-weight: 700;
      font-size: 0.9rem;
    }
    .brand h1 {
      font-size: 1.5rem;
      font-weight: 700;
    }
    .links a {
      color: var(--accent);
      text-decoration: none;
      margin-left: 1rem;
      font-weight: 500;
      font-size: 0.9rem;
      background: rgba(59, 130, 246, 0.1);
      padding: 0.4rem 0.8rem;
      border-radius: 6px;
      border: 1px solid rgba(59, 130, 246, 0.3);
      transition: all 0.2s;
    }
    .links a:hover {
      background: var(--accent);
      color: white;
    }
    .container {
      max-width: 1200px;
      margin: 2rem auto;
      padding: 0 1.5rem;
    }
    .hero {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 12px;
      padding: 1.75rem;
      margin-bottom: 2rem;
    }
    .hero p {
      color: var(--text-muted);
      margin-top: 0.5rem;
    }
    .tag-section {
      margin-bottom: 2.5rem;
    }
    .tag-title {
      font-size: 1.3rem;
      font-weight: 700;
      margin-bottom: 0.5rem;
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }
    .tag-desc {
      color: var(--text-muted);
      margin-bottom: 1rem;
      font-size: 0.95rem;
    }
    .endpoint-card {
      background: var(--card-bg);
      border: 1px solid var(--card-border);
      border-radius: 8px;
      margin-bottom: 1rem;
      overflow: hidden;
    }
    .endpoint-header {
      padding: 1rem 1.25rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      user-select: none;
      background: rgba(255, 255, 255, 0.02);
    }
    .endpoint-header:hover {
      background: rgba(255, 255, 255, 0.05);
    }
    .endpoint-left {
      display: flex;
      align-items: center;
      gap: 1rem;
      font-family: monospace;
      font-size: 0.95rem;
    }
    .method {
      padding: 0.25rem 0.6rem;
      border-radius: 4px;
      font-weight: 700;
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .method.get { background: rgba(14, 165, 233, 0.2); color: var(--get); border: 1px solid var(--get); }
    .method.post { background: rgba(16, 185, 129, 0.2); color: var(--post); border: 1px solid var(--post); }
    .method.put { background: rgba(245, 158, 11, 0.2); color: var(--put); border: 1px solid var(--put); }
    .method.delete { background: rgba(239, 68, 68, 0.2); color: var(--delete); border: 1px solid var(--delete); }
    .path { font-weight: 600; color: #e2e8f0; }
    .summary { color: var(--text-muted); font-size: 0.9rem; }
    .endpoint-body {
      padding: 1.25rem;
      border-top: 1px solid var(--card-border);
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 1.5rem;
    }
    @media (max-width: 900px) {
      .endpoint-body { grid-template-columns: 1fr; }
    }
    .section-label {
      font-size: 0.8rem;
      text-transform: uppercase;
      letter-spacing: 1px;
      color: var(--text-muted);
      font-weight: 700;
      margin-bottom: 0.5rem;
    }
    pre {
      background: var(--code-bg);
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 6px;
      padding: 0.85rem;
      overflow-x: auto;
      font-size: 0.85rem;
      color: #38bdf8;
      font-family: Consolas, Monaco, "Courier New", monospace;
    }
    .copy-btn {
      background: #334155;
      color: #cbd5e1;
      border: none;
      padding: 0.3rem 0.6rem;
      border-radius: 4px;
      cursor: pointer;
      font-size: 0.75rem;
      float: right;
      margin-bottom: 0.25rem;
    }
    .copy-btn:hover { background: #475569; color: white; }
    .status-pill {
      font-size: 0.8rem;
      padding: 0.2rem 0.5rem;
      border-radius: 4px;
      background: #1e3a5f;
      color: #60a5fa;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <header>
    <div class="header-content">
      <div class="brand">
        <span class="badge-hub">PayHub</span>
        <h1>PayHub Payment Processing REST API</h1>
      </div>
      <div class="links">
        <a href="/api/openapi.json" target="_blank">Raw OpenAPI JSON</a>
        <a href="/api/analytics/summary" target="_blank">Platform Analytics</a>
      </div>
    </div>
  </header>

  <div class="container">
    <div class="hero">
      <h2>Welcome to PayHub API Engine</h2>
      <p>High-performance REST API powered by Node.js, Express, and SQLite WAL mode. Handles end-to-end customer management, credit card/bank payments, automated ledger accounting, refund operations, and real-time webhook events.</p>
    </div>

    <!-- Tags & Endpoints -->
    ${Object.entries(spec.paths).map(([pathStr, methods]) => {
      return Object.entries(methods).map(([method, info]) => {
        const curlSnippet = generateCurl(method, pathStr, info);
        return `
        <div class="endpoint-card">
          <div class="endpoint-header" onclick="this.nextElementSibling.style.display = this.nextElementSibling.style.display === 'none' ? 'grid' : 'none'">
            <div class="endpoint-left">
              <span class="method ${method}">${method}</span>
              <span class="path">${pathStr}</span>
            </div>
            <div class="summary">${info.summary || ''}</div>
          </div>
          <div class="endpoint-body">
            <div>
              <div class="section-label">Description & Parameters</div>
              <p style="color: var(--text-muted); font-size: 0.9rem; margin-bottom: 1rem;">${info.description || info.summary}</p>
              ${info.parameters ? `
                <div class="section-label">Parameters</div>
                <ul style="list-style: none; font-size: 0.85rem; color: #cbd5e1; margin-bottom: 1rem;">
                  ${info.parameters.map(p => `<li><code>${p.name}</code> (${p.in}${p.required ? ', required' : ''}): ${p.description || ''}</li>`).join('')}
                </ul>
              ` : ''}
              ${info.requestBody ? `
                <div class="section-label">Example Request Body</div>
                <pre><code>${JSON.stringify(getExampleBody(info.requestBody), null, 2)}</code></pre>
              ` : ''}
            </div>
            <div>
              <div style="display:flex; justify-content:space-between; align-items:center;">
                <div class="section-label">cURL Command</div>
                <button class="copy-btn" onclick="navigator.clipboard.writeText(this.parentElement.nextElementSibling.innerText)">Copy</button>
              </div>
              <pre><code>${curlSnippet}</code></pre>
            </div>
          </div>
        </div>
        `;
      }).join('');
    }).join('')}
  </div>
</body>
</html>`;
}

function getExampleBody(requestBody) {
  try {
    const schema = requestBody.content['application/json'].schema;
    if (schema.example) return schema.example;
    const body = {};
    if (schema.properties) {
      for (const [k, v] of Object.entries(schema.properties)) {
        body[k] = v.example !== undefined ? v.example : v.default !== undefined ? v.default : v.type;
      }
    }
    return body;
  } catch (e) {
    return {};
  }
}

function generateCurl(method, pathStr, info) {
  let cmd = `curl -X ${method.toUpperCase()} "http://localhost:3000${pathStr}"`;
  if (info.requestBody) {
    const example = JSON.stringify(getExampleBody(info.requestBody));
    cmd += ` \\\n  -H "Content-Type: application/json" \\\n  -d '${example}'`;
  }
  return cmd;
}

module.exports = {
  renderDocPage,
};
