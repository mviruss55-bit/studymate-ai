import test from "node:test";
import assert from "node:assert/strict";
import handler, { buildMessages, MODEL } from "../src/index.ts";

test("uses the upgraded reasoning model and system role", () => {
  const messages = buildMessages({ courseTitle: "ENG101", message: "What is a thesis?" });
  assert.equal(MODEL, "@cf/qwen/qwen3.8-27b");
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /ENG101/);
  assert.equal(messages.at(-1).content, "What is a thesis?");
});

test("keeps the shared website/plugin request contract and supports all academic tasks", () => {
  const messages = buildMessages({ task: "research", courseTitle: "Marketing", courseCode: "MKT101", message: "Compare the evidence." });
  assert.match(messages[0].content, /Selected task: research/);
  assert.match(messages[0].content, /website and its plugin/);
  assert.equal(messages.at(-1).content, "Compare the evidence.");
});

test("automatically identifies complex calculations and research requests", () => {
  const calculation = buildMessages({ message: "Calculate price elasticity from these values." })[0].content;
  const research = buildMessages({ message: "Prepare a literature review using recent studies." })[0].content;
  assert.match(calculation, /Selected task: calculate/);
  assert.match(calculation, /Show the formula/);
  assert.match(research, /Selected task: research/);
  assert.match(research, /Compare source quality/);
});

test("limits history and preserves lecturer source excerpts as readable context", () => {
  const messages = buildMessages({
    message: "Summarise",
    history: Array.from({ length: 14 }, (_, i) => ({ role: "user", content: String(i) })),
    sections: [{ title: "Week 1", content: "Definition from lecturer" }],
  });
  assert.equal(messages.length, 12);
  assert.match(messages[0].content, /Definition from lecturer/);
  assert.equal(messages[1].content, "4");
});

test("applies undergraduate programme, course, academic writing and APA 7 safeguards", () => {
  const system = buildMessages({ courseTitle: "Human Resource Development", courseCode: "HRM101", task: "assignment", message: "Help me structure my report." })[0].content;
  assert.match(system, /BHRM25/);
  assert.match(system, /undergraduate study/);
  assert.match(system, /APA 7TH EDITION/);
  assert.match(system, /Never invent authors/);
  assert.match(system, /rubric.*when provided/i);
  assert.match(system, /weekly source refresh/i);
});

test("preserves lecturer source framing and distinguishes evidence from general knowledge", () => {
  const system = buildMessages({ message: "Explain this", sections: [{ title: "Lecture 3", content: "Lecturer definition" }] })[0].content;
  assert.match(system, /primary authority/);
  assert.match(system, /Do not silently replace/);
  assert.match(system, /general academic explanation or inference/);
});

test("does not claim current research was refreshed without dated source records", () => {
  const system = buildMessages({ message: "What changed this week?" })[0].content;
  assert.match(system, /unless source records confirm it/);
  assert.match(system, /older than 7 days/);
});

test("rejects unauthenticated requests and accepts authenticated requests", async () => {
  let calls = 0;
  const env = {
    STUDYMATE_MINI_AI_KEY: "test-secret-key-which-is-long-enough",
    AI: { run: async (model: string, input: any) => {
      calls++;
      assert.equal(model, MODEL);
      assert.equal(input.max_tokens, 4096);
      assert.equal(input.messages.at(-1).content, "Hello");
      return { response: "Hello from the test model." };
    } },
  };
  const denied = await handler.fetch(new Request("https://mini.test/api/mini-ai/chat", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ message: "Hello" }),
  }), env);
  assert.equal(denied.status, 401);
  assert.equal(calls, 0);

  const allowed = await handler.fetch(new Request("https://mini.test/api/mini-ai/chat", {
    method: "POST",
    headers: { "content-type": "application/json", "x-studymate-mini-key": env.STUDYMATE_MINI_AI_KEY },
    body: JSON.stringify({ message: "Hello" }),
  }), env);
  assert.equal(allowed.status, 200);
  assert.equal((await allowed.json()).answer, "Hello from the test model.");
  assert.equal(calls, 1);
});

test("validates methods, paths and empty questions", async () => {
  const env = { STUDYMATE_MINI_AI_KEY: "secret", AI: { run: async () => ({ response: "ok" }) } };
  assert.equal((await handler.fetch(new Request("https://mini.test/unknown"), env)).status, 404);
  assert.equal((await handler.fetch(new Request("https://mini.test/api/mini-ai/chat"), env)).status, 405);
  const empty = await handler.fetch(new Request("https://mini.test/api/mini-ai/chat", {
    method: "POST", headers: { "content-type": "application/json", "x-studymate-mini-key": "secret" },
    body: JSON.stringify({ message: " " }),
  }), env);
  assert.equal(empty.status, 400);
});

test("returns a safe temporary-unavailable error when inference fails", async () => {
  const env = { STUDYMATE_MINI_AI_KEY: "secret", AI: { run: async () => { throw new Error("private provider detail"); } } };
  const result = await handler.fetch(new Request("https://mini.test/api/mini-ai/chat", {
    method: "POST", headers: { "content-type": "application/json", "x-studymate-mini-key": "secret" },
    body: JSON.stringify({ message: "Hello" }),
  }), env);
  assert.equal(result.status, 503);
  assert.doesNotMatch(await result.text(), /private provider detail/);
});

test("health route exposes the upgraded model and academic capability metadata", async () => {
  const env = { STUDYMATE_MINI_AI_KEY: "secret", AI: { run: async () => ({ response: "ok" }) } };
  const result = await handler.fetch(new Request("https://mini.test/health"), env);
  const data = await result.json() as any;
  assert.equal(data.model, MODEL);
  assert.ok(data.capabilities.includes("academic-reasoning"));
});


test("greets students naturally without assuming their academic intent", () => {
  const system = buildMessages({ courseTitle: "Academic Writing Skills", courseCode: "ENG101", message: "Hi" })[0].content;
  assert.match(system, /This is only a greeting/);
  assert.match(system, /do not assume the student wants course help/);
  assert.match(system, /Do not mention the course name\/code unless it is relevant/);
});
