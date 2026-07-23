"use client";

import { useState } from "react";

const SUGGESTIONS = [
  "Why is churn increasing?",
  "What should we build next?",
  "Which complaints affect enterprise customers?",
  "Summarize this week's pain points.",
];

export function Copilot() {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [citations, setCitations] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  async function ask(q: string) {
    if (!q.trim() || loading) return;
    setLoading(true);
    setAnswer(null);
    try {
      const res = await fetch("/api/copilot", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setAnswer(data.answer ?? "No answer.");
      setCitations(data.citations ?? []);
    } catch {
      setAnswer("Could not reach the copilot API.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="copilot">
      <div className="copilot-row">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && ask(question)}
          placeholder="Ask Claude about your customers…"
          aria-label="Ask Claude about your customers"
        />
        <button onClick={() => ask(question)} disabled={loading}>
          {loading ? "Thinking…" : "Ask"}
        </button>
      </div>
      <div className="chips">
        {SUGGESTIONS.map((s) => (
          <button
            key={s}
            className="chip"
            onClick={() => {
              setQuestion(s);
              ask(s);
            }}
          >
            {s}
          </button>
        ))}
      </div>
      {answer && (
        <div className="answer">
          <p style={{ whiteSpace: "pre-wrap" }}>{answer}</p>
          {citations.length > 0 && (
            <p className="cites">Cited {citations.length} feedback item(s).</p>
          )}
        </div>
      )}
    </div>
  );
}
