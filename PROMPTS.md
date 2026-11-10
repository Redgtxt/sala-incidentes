# AI prompts

I used Claude (Claude Code) as a **tutor**, not as a code generator: it explains concepts, points to docs and reviews my work, and I write the application code myself. Each entry records what I asked and what I did with the answer.

---

## 2026-11-10 — Step 0: setup

**Asked:**
1. Read my project plan and the repository (generated with `npm create cloudflare`) and tell me where I am.
2. Explain the stack from scratch — I had never used Cloudflare Workers, Durable Objects or Wrangler.
3. Write a local study guide (not committed) with those concepts, using examples unrelated to this project.
4. Check the expected filename/format for this prompts file.

**Used / changed / rejected:**
- Used the explanations to understand the Worker (stateless) vs. Durable Object (one instance per ID, own SQLite storage) split. Checked my understanding by answering questions (e.g. `getByName("foo")` vs `getByName("bar")` → two different objects; one class, many instances) and got corrected where I mixed up the class with its instances.
- Ran the template locally with `wrangler dev` and edited it myself to see hot reload.
- The original job posting with the assignment rules is offline, so the `PROMPTS.md` / `cf_ai_` conventions could not be re-checked; kept them anyway.
- Asked Claude to write this file itself, since it is documentation rather than code.
