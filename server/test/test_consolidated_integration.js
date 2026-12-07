/**
 * AgriCycle Consolidated Integration Test Suite
 * 
 * Verifies all requirements specified in user prompt:
 * 1. Two independent users connecting to the same backend.
 * 2. Both receiving actual Gemini-generated responses.
 * 3. No individual API key required on either frontend.
 * 4. Conversation isolation between sessions.
 * 5. Streaming and cancellation without cross-user disruption.
 * 6. Correct configuration error handling (actionable instructions, no fake responses).
 * 7. Correct Markdown and code-block rendering (zero CODE_BLOCK_0, INLINE_CODE_0, or malformed entities).
 * 8. No API key exposed in frontend code or browser network responses.
 */

import assert from 'node:assert/strict';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import app from '../src/server.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let server;
let baseUrl;
let passed = 0;
let failed = 0;

function httpRequest(urlStr, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(options.path || '/', urlStr);
    const postData = options.body ? JSON.stringify(options.body) : null;

    const reqOptions = {
      method: options.method || 'GET',
      headers: {
        'Content-Type': 'application/json',
        ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {}),
        ...(options.headers || {}),
      },
    };

    const req = http.request(url, reqOptions, (res) => {
      let rawData = '';
      res.on('data', (chunk) => { rawData += chunk; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(rawData); } catch (_) { parsed = rawData; }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          data: parsed,
          raw: rawData,
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

function sseRequest(urlStr, options = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(options.path || '/api/ai/chat/stream', urlStr);
    const postData = options.body ? JSON.stringify(options.body) : null;

    const req = http.request(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'text/event-stream',
        ...(postData ? { 'Content-Length': Buffer.byteLength(postData) } : {}),
        ...(options.headers || {}),
      },
    }, (res) => {
      let totalText = '';
      let chunkCount = 0;
      let isDone = false;
      let aborted = false;

      res.on('data', (buf) => {
        const text = buf.toString();
        const lines = text.split('\n');
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const raw = line.slice(6).trim();
            if (raw === '[DONE]') {
              isDone = true;
              continue;
            }
            try {
              const parsed = JSON.parse(raw);
              if (parsed.chunk) {
                totalText += parsed.chunk;
                chunkCount++;
              }
              if (parsed.done) isDone = true;
            } catch (_) {}
          }
        }
      });

      res.on('end', () => {
        resolve({ status: res.statusCode, totalText, chunkCount, isDone, aborted });
      });

      if (options.signal) {
        options.signal.addEventListener('abort', () => {
          aborted = true;
          req.destroy();
          resolve({ status: res.statusCode, totalText, chunkCount, isDone: false, aborted: true });
        });
      }
    });

    req.on('error', (err) => {
      if (options.signal?.aborted) {
        resolve({ status: 0, totalText: '', chunkCount: 0, isDone: false, aborted: true });
      } else {
        reject(err);
      }
    });

    if (postData) req.write(postData);
    req.end();
  });
}

async function test(name, fn) {
  process.stdout.write(`  ⏳ ${name}... `);
  try {
    await fn();
    console.log('✓ PASS');
    passed++;
  } catch (err) {
    console.log('✗ FAIL');
    console.error(`     Error: ${err.message}`);
    failed++;
  }
}

async function startServer() {
  return new Promise((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
}

async function stopServer() {
  return new Promise((resolve) => {
    if (server) server.close(resolve);
    else resolve();
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN CONSOLIDATED SUITE
// ─────────────────────────────────────────────────────────────────────────────
async function runConsolidatedSuite() {
  console.log('\n===========================================================================');
  console.log('🧪 AGRICYCLE CONSOLIDATED INTEGRATION TEST SUITE');
  console.log('===========================================================================\n');

  await startServer();
  console.log(`📡 Local Test Gateway running on ${baseUrl}\n`);

  try {
    // ── TEST 1: Two Independent Users & Zero Individual API Key Required ──
    await test('1. Two independent users connect without individual API keys and receive genuine Gemini responses', async () => {
      const [res1, res2] = await Promise.all([
        httpRequest(baseUrl, {
          method: 'POST',
          path: '/api/ai/chat',
          headers: { 'X-Session-Id': 'user_1_thanush' },
          body: {
            message: 'In one sentence, how can paddy straw be valorized for mushroom cultivation?',
            sessionId: 'user_1_thanush',
            // Notice: ZERO API key provided by user 1
          },
        }),
        httpRequest(baseUrl, {
          method: 'POST',
          path: '/api/ai/chat',
          headers: { 'X-Session-Id': 'user_2_teammate' },
          body: {
            message: 'In one sentence, what industrial product is made from sugarcane bagasse?',
            sessionId: 'user_2_teammate',
            // Notice: ZERO API key provided by user 2
          },
        }),
      ]);

      assert.equal(res1.status, 200, 'User 1 should get 200 OK');
      assert.equal(res2.status, 200, 'User 2 should get 200 OK');
      assert.equal(res1.data.success, true, 'User 1 should succeed');
      assert.equal(res2.data.success, true, 'User 2 should succeed');

      assert.equal(res1.data.sessionId, 'user_1_thanush');
      assert.equal(res2.data.sessionId, 'user_2_teammate');

      // Verify authentic generative content
      assert.ok(res1.data.reply.length > 15, 'User 1 should receive substantial reply');
      assert.ok(res2.data.reply.length > 15, 'User 2 should receive substantial reply');
      assert.ok(
        res1.data.reply.toLowerCase().includes('straw') || res1.data.reply.toLowerCase().includes('mushroom') || res1.data.reply.toLowerCase().includes('substrate'),
        `User 1 response should mention straw or mushrooms: ${res1.data.reply}`
      );
      assert.ok(
        res2.data.reply.toLowerCase().includes('bagasse') || res2.data.reply.toLowerCase().includes('paper') || res2.data.reply.toLowerCase().includes('fuel') || res2.data.reply.toLowerCase().includes('bio'),
        `User 2 response should mention bagasse or paper/fuel: ${res2.data.reply}`
      );
    });

    // ── TEST 2: Multi-Turn Conversation History Isolation ──
    await test('2. Conversation history remains isolated between independent user sessions', async () => {
      const [followUp1, followUp2] = await Promise.all([
        httpRequest(baseUrl, {
          method: 'POST',
          path: '/api/ai/chat',
          headers: { 'X-Session-Id': 'user_1_thanush' },
          body: {
            message: 'What was the specific agricultural residue we just discussed? Name only the material.',
            history: [
              { role: 'user', content: 'How can paddy straw be valorized for mushroom cultivation?' },
              { role: 'assistant', content: 'Paddy straw is ideal substrate for oyster mushroom cultivation.' },
            ],
            sessionId: 'user_1_thanush',
          },
        }),
        httpRequest(baseUrl, {
          method: 'POST',
          path: '/api/ai/chat',
          headers: { 'X-Session-Id': 'user_2_teammate' },
          body: {
            message: 'What was the specific agricultural residue we just discussed? Name only the material.',
            history: [
              { role: 'user', content: 'What industrial product is made from sugarcane bagasse?' },
              { role: 'assistant', content: 'Sugarcane bagasse is converted into molded biodegradable packaging and boiler fuel.' },
            ],
            sessionId: 'user_2_teammate',
          },
        }),
      ]);

      assert.equal(followUp1.status, 200);
      assert.equal(followUp2.status, 200);

      const text1 = followUp1.data.reply.toLowerCase();
      const text2 = followUp2.data.reply.toLowerCase();

      assert.ok(text1.includes('paddy') || text1.includes('straw'), `User 1 history must isolate to straw: ${text1}`);
      assert.ok(text2.includes('bagasse') || text2.includes('sugarcane'), `User 2 history must isolate to bagasse: ${text2}`);
      assert.ok(!text1.includes('bagasse'), 'User 1 context must NOT leak User 2 bagasse topic');
      assert.ok(!text2.includes('paddy straw'), 'User 2 context must NOT leak User 1 straw topic');
    });

    // ── TEST 3: SSE Progressive Streaming & Client Cancellation ──
    await test('3. Streaming works progressively and cancelling User A does not disrupt User B', async () => {
      const abortA = new AbortController();

      // User A starts streaming a long text and gets cancelled after 250ms
      const streamPromiseA = sseRequest(baseUrl, {
        headers: { 'X-Session-Id': 'stream_cancel_user_a' },
        body: {
          message: 'Write a 300-word essay explaining the circular bio-economy in detail.',
          sessionId: 'stream_cancel_user_a',
        },
        signal: abortA.signal,
      });

      setTimeout(() => {
        abortA.abort();
      }, 250);

      // Concurrently, User B requests a normal arithmetic stream
      const streamPromiseB = sseRequest(baseUrl, {
        headers: { 'X-Session-Id': 'stream_healthy_user_b' },
        body: {
          message: 'What is 50 plus 25? Reply with only the number.',
          sessionId: 'stream_healthy_user_b',
        },
      });

      const [resA, resB] = await Promise.all([streamPromiseA, streamPromiseB]);

      // User A was aborted
      assert.ok(resA.aborted || !resA.isDone, 'User A stream must register abort/interruption');

      // User B must complete successfully with answer 75
      assert.ok(resB.isDone, 'User B stream must finish completely');
      assert.ok(resB.chunkCount > 0, 'User B must receive progressive chunks');
      assert.ok(resB.totalText.includes('75'), `User B must receive answer 75: ${resB.totalText}`);
    });

    // ── TEST 4: Actionable Configuration Error Handling ──
    await test('4. Unconfigured local backend returns actionable configuration error without crashing', async () => {
      const origKey = process.env.GEMINI_API_KEY;
      const origShared = process.env.SHARED_BACKEND_URL;
      try {
        process.env.GEMINI_API_KEY = '';
        delete process.env.SHARED_BACKEND_URL;

        const res = await httpRequest(baseUrl, {
          method: 'POST',
          path: '/api/ai/chat',
          body: { message: 'Can you help me?', sessionId: 'test_unconfigured_session' },
        });

        assert.equal(res.status, 200);
        assert.equal(res.data.success, false);
        assert.equal(res.data.code, 'MISSING_API_KEY');
        assert.ok(res.data.reply.includes('AI Configuration Required'));
        assert.ok(res.data.reply.includes('server/.env'));
        assert.ok(res.data.reply.includes('GEMINI_API_KEY'));

        // Verify streaming unconfigured handling
        const sseRes = await sseRequest(baseUrl, {
          body: { message: 'Stream unconfigured test', sessionId: 'test_unconfigured_stream' },
        });
        assert.ok(sseRes.totalText.includes('AI Configuration Required'));
      } finally {
        process.env.GEMINI_API_KEY = origKey;
        if (origShared) process.env.SHARED_BACKEND_URL = origShared;
      }
    });

    // ── TEST 5: Markdown & Code-Block Formatting with Zero Placeholders ──
    await test('5. Markdown formatter renders code blocks, inline code, and clean HTML entities with ZERO placeholders', async () => {
      const scriptPath = path.resolve(__dirname, '../../AgriCycle-Multipage/script.js');
      const scriptCode = fs.readFileSync(scriptPath, 'utf8');

      // Extract formatChatMarkdown from script.js
      const fnMatch = scriptCode.match(/function escapeHtml[\s\S]*?function formatChatMarkdown[\s\S]*?return text;\s*\}/);
      assert.ok(fnMatch, 'formatChatMarkdown must exist in script.js');

      const formatChatMarkdown = new Function(fnMatch[0] + '\nreturn formatChatMarkdown;')();

      // Test configuration message formatting
      const configMsg = `⚠️ **AI Configuration Required**

The AgriCycle backend requires a Google Gemini API key to generate live generative AI responses.

**Setup Instructions for Team Members:**
1. Open \`server/.env\` on your computer (copied from \`server/.env.example\`).
2. Add your Gemini API key:
\`\`\`env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-3-flash-preview
\`\`\`
*(Get a free key in 30 seconds at [Google AI Studio](https://aistudio.google.com/app/apikey))*
3. Restart the backend:
\`\`\`bash
npm start
\`\`\`

*Using Shared Team Service (Mode B)?*
Ensure your frontend points to the team backend URL (e.g. set \`window.AGRICYCLE_API_BASE\` or \`localStorage.setItem('agricycle_backend_url', 'http://<team-host>:5000')\`).`;

      const renderedHtml = formatChatMarkdown(configMsg);

      // Assertions on rendered output
      assert.ok(!renderedHtml.includes('CODE_BLOCK_0'), 'Must NOT contain raw CODE_BLOCK_0');
      assert.ok(!renderedHtml.includes('INLINE_CODE_0'), 'Must NOT contain raw INLINE_CODE_0');
      assert.ok(!renderedHtml.includes('@@AGRI_'), 'Must NOT contain internal tokens');
      assert.ok(!renderedHtml.includes('__CODE_BLOCK_'), 'Must NOT contain legacy __CODE_BLOCK_ tokens');
      assert.ok(!renderedHtml.includes('__INLINE_CODE_'), 'Must NOT contain legacy __INLINE_CODE_ tokens');

      // Assert NO double-escaped entities (&amp;#039; or &amp;lt;)
      assert.ok(!renderedHtml.includes('&amp;#039;'), 'Must NOT double-escape quotes into &amp;#039;');
      assert.ok(!renderedHtml.includes('&amp;lt;'), 'Must NOT double-escape brackets into &amp;lt;');
      assert.ok(!renderedHtml.includes('&amp;gt;'), 'Must NOT double-escape brackets into &amp;gt;');

      // Assert code blocks are properly wrapped
      assert.ok(renderedHtml.includes('class="code-block-wrap"'), 'Must render code block wrap');
      assert.ok(renderedHtml.includes('class="language-env"'), 'Must render language-env code element');
      assert.ok(renderedHtml.includes('class="language-bash"'), 'Must render language-bash code element');
      assert.ok(renderedHtml.includes('<code>server/.env</code>'), 'Must render inline code for server/.env');
      assert.ok(renderedHtml.includes('<ol><li>'), 'Must render ordered lists');
      assert.ok(renderedHtml.includes('<strong>AI Configuration Required</strong>'), 'Must render bold heading');

      // Also test a markdown table
      const tableMd = `| Category | Price/Kg |\n|---|---|\n| Paddy Straw | ₹1.50 |\n| Bagasse | ₹2.20 |`;
      const tableHtml = formatChatMarkdown(tableMd);
      assert.ok(tableHtml.includes('<table class="chat-table">'), 'Must render markdown tables');
      assert.ok(tableHtml.includes('<th>Category</th>'), 'Must render table headers');
    });

    // ── TEST 6: Zero Client Secrets & No Exposed API Keys ──
    await test('6. No API keys or server credentials exist in frontend code or network responses', async () => {
      const configPath = path.resolve(__dirname, '../../AgriCycle-Multipage/config.js');
      const scriptPath = path.resolve(__dirname, '../../AgriCycle-Multipage/script.js');
      const configContent = fs.readFileSync(configPath, 'utf8');
      const scriptContent = fs.readFileSync(scriptPath, 'utf8');

      // Verify no raw Google API key in frontend
      assert.ok(!configContent.includes('AIzaSy'), 'config.js must contain NO Gemini API key');
      assert.ok(!scriptContent.includes('AIzaSy'), 'script.js must contain NO Gemini API key');

      // Verify network health response does not leak key
      const healthRes = await httpRequest(baseUrl, { path: '/api/ai/health' });
      assert.equal(healthRes.status, 200);
      assert.ok(!JSON.stringify(healthRes.data).includes('AIzaSy'), 'Health endpoint must not expose API key');
      assert.equal(healthRes.data.gemini_configured, true);

      // Verify chat response does not leak key
      const chatRes = await httpRequest(baseUrl, {
        method: 'POST',
        path: '/api/ai/chat',
        body: { message: 'Hello', sessionId: 'test_leak_check' },
      });
      assert.ok(!JSON.stringify(chatRes.data).includes('AIzaSy'), 'Chat endpoint must not expose API key');
    });

    // ── TEST 7: Frontend Same-Origin & Local AI Routing Isolation ──
    await test('7. Frontend resolvers route core and AgriBot AI calls cleanly without hardcoded Render URL', async () => {
      const configPath = path.resolve(__dirname, '../../AgriCycle-Multipage/config.js');
      const configCode = fs.readFileSync(configPath, 'utf8');
      assert.ok(!configCode.includes('agricycle-backend-4sp5.onrender.com'), 'config.js must not hardcode the legacy Render URL');

      // Mock browser window served from local backend on port 5000
      const mockWindowPort5000 = {
        location: { port: "5000", hostname: "localhost" },
        localStorage: {
          getItem: () => null,
        },
      };

      const evalFn = new Function('window', configCode);
      evalFn(mockWindowPort5000);

      assert.ok(typeof mockWindowPort5000.getAgriCycleApiBase === 'function', 'getAgriCycleApiBase must be defined');
      assert.ok(typeof mockWindowPort5000.getAgriCycleAiApiBase === 'function', 'getAgriCycleAiApiBase must be defined');
      assert.equal(mockWindowPort5000.AGRICYCLE_CONFIG.USE_SHARED_BACKEND, false, 'USE_SHARED_BACKEND must default to false');

      // Core and AI routes on port 5000 MUST stay same-origin ("")
      assert.equal(
        mockWindowPort5000.getAgriCycleApiBase(),
        '',
        'Core backend resolver on port 5000 must stay same-origin ("")'
      );
      assert.equal(
        mockWindowPort5000.getAgriCycleAiApiBase(),
        '',
        'AI chatbot resolver on port 5000 must stay same-origin ("")'
      );

      // When served from Live Server / static server on port 5500, both MUST use local backend port 5000
      const mockWindowPort5500 = {
        location: { port: "5500", hostname: "localhost" },
        localStorage: { getItem: () => null },
      };
      evalFn(mockWindowPort5500);
      assert.equal(
        mockWindowPort5500.getAgriCycleApiBase(),
        'http://localhost:5000',
        'Core backend resolver on localhost:5500 must target http://localhost:5000'
      );
      assert.equal(
        mockWindowPort5500.getAgriCycleAiApiBase(),
        'http://localhost:5000',
        'AI chatbot resolver on localhost:5500 must target http://localhost:5000'
      );

      // When deployed on any production host (e.g. Render), both MUST resolve same-origin ("")
      const mockWindowProd = {
        location: { port: "", hostname: "my-agricycle-deploy.onrender.com" },
        localStorage: { getItem: () => null },
      };
      evalFn(mockWindowProd);
      assert.equal(mockWindowProd.getAgriCycleApiBase(), '', 'Core resolver in production must stay same-origin ("")');
      assert.equal(mockWindowProd.getAgriCycleAiApiBase(), '', 'AI resolver in production must stay same-origin ("")');

      // Explicit localStorage overrides still take precedence
      mockWindowPort5000.localStorage.getItem = (key) => key === 'agricycle_ai_backend_url' ? 'http://localhost:5000' : null;
      assert.equal(mockWindowPort5000.getAgriCycleAiApiBase(), 'http://localhost:5000');
      assert.equal(mockWindowPort5000.getAgriCycleApiBase(), '');

      mockWindowPort5000.localStorage.getItem = (key) => key === 'agricycle_backend_url' ? 'http://127.0.0.1:5000' : null;
      assert.equal(mockWindowPort5000.getAgriCycleApiBase(), 'http://127.0.0.1:5000');
      assert.equal(mockWindowPort5000.getAgriCycleAiApiBase(), 'http://127.0.0.1:5000');
    });

  } finally {
    await stopServer();
  }

  console.log('\n===========================================================================');
  console.log(`📊 Consolidated Integration Test Results: ${passed} passed, ${failed} failed`);
  console.log('===========================================================================\n');

  if (failed > 0) {
    process.exit(1);
  } else {
    console.log('🎉 ALL CONSOLIDATED INTEGRATION TESTS PASSED CLEANLY!\n');
  }
}

runConsolidatedSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
