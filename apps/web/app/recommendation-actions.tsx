"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function RecommendationActions({ id, status }: { id: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [current, setCurrent] = useState(status);

  async function set(next: "accepted" | "dismissed") {
    setBusy(true);
    try {
      const res = await fetch(`/api/recommendations/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      if (res.ok) {
        setCurrent(next);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  if (current !== "proposed") return <span className="badge">{current}</span>;
  return (
    <span className="actions">
      <button className="accept" disabled={busy} onClick={() => set("accepted")}>
        Accept
      </button>
      <button className="dismiss" disabled={busy} onClick={() => set("dismissed")}>
        Dismiss
      </button>
    </span>
  );
}
