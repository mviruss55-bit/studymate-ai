import test from "node:test";
import assert from "node:assert/strict";
import handler, { buildMessages, MODEL } from "../src/index.ts";

test("uses the pinned Workers AI model and system role", () => {
  const messages = buildMessages({ courseTitle: "ENG101", message: "What is a thesis?" });
  assert.equal(MODEL, "@cf/meta/llama-3.1-8b-instruct-fast");
  assert.equal(messages[0].role, "system");
  assert.match(messages[0].content, /ENG101/);
  assert.equal(messages.at(-1).content, "What is a thesis?");
});

test("limits history and treats lecturer excerpts as source context", () => {
  const messages = buildMessages({
    message: "Summarise",
    history: Array.from({ length: 12 }, (_, i) => ({ role: "user", content: String(i) })),
    sections: [{ title: "Week 1", content: "Definition from lecturer" }],
  });
  assert.equal(messages.length, 10); // system + last 8 history + current question
  assert.match(messages[0].content, /Definition from lecturer/);
  assert.equal(messages[1].content, "4");
});

test("rejects unauthenticated requests and accepts authenticated requests", async () => {
  let calls = 0;
  const env = {
    STUDYMATE_MINI_AI_KEY: "test-secret-key-which-is-long-enough",
    AI: { run: async (_model: string, input: any) => {
      calls++;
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


test("applies undergraduate programme, academic writing and APA 7 safeguards", () => {
  const messages = buildMessages({ courseTitle: "Human Resource Development", courseCode: "HRM101", task: "assignment", message: "Help me structure my report." });
  const system = messages[0].content;
  assert.match(system, /BHRM25/);
  assert.match(system, /undergraduate study/);
  assert.match(system, /APA 7TH EDITION/);
  assert.match(system, /Never invent authors/);
  assert.match(system, /rubric.*when provided/i);
  assert.match(system, /weekly source refresh/i);
});

test("does not claim current research was refreshed without dated source records", () => {
  const system = buildMessages({ message: "What changed this week?" })[0].content;
  assert.match(system, /unless verified source records are included/i);
  assert.match(system, /older than 7 days/i);
});
