import { useEffect, useState } from "react";

const API = "http://127.0.0.1:8000";

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [cards, setCards] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);

  async function loadDocuments() {
    try {
      const r = await fetch(`${API}/documents`);
      if (!r.ok) throw new Error(`Server returned ${r.status}`);
      setDocuments(await r.json());
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function openDocument(doc) {
    setSelected(doc);
    setCards([]);
    setSearch("");
    try {
      const r = await fetch(`${API}/documents/${doc.id}/cards`);
      if (!r.ok) throw new Error(`Server returned ${r.status}`);
      setCards(await r.json());
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveCard(card, newAnswer) {
    try {
      const r = await fetch(`${API}/cards/${card.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: newAnswer }),
      });
      if (!r.ok) throw new Error(`Edit failed (${r.status})`);
      const updated = await r.json();
      setCards((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function removeCard(card) {
    if (!window.confirm("Delete this card? This cannot be undone.")) return;
    try {
      const r = await fetch(`${API}/cards/${card.id}`, { method: "DELETE" });
      if (!r.ok) throw new Error(`Delete failed (${r.status})`);
      setCards((prev) => prev.filter((c) => c.id !== card.id));
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  async function handleUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    setUploading(true);
    setError("");
    try {
      const r = await fetch(`${API}/documents`, { method: "POST", body: form });
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error(body.detail || `Upload failed (${r.status})`);
      }
      await loadDocuments();
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  const visibleCards = cards.filter((c) =>
    (c.question + " " + c.answer).toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div style={{ padding: 24, fontFamily: "sans-serif", maxWidth: 800, textAlign: "left" }}>
      <h1>Study Assistant</h1>

      <input
        type="file"
        accept=".pdf,.docx,.txt,.md"
        onChange={handleUpload}
        disabled={uploading}
      />
      {uploading && <p>Uploading...</p>}
      {error && <p style={{ color: "crimson" }}>Error: {error}</p>}

      <h2>Your documents</h2>
      <ul>
        {documents.map((d) => (
          <li key={d.id} style={{ marginBottom: 6 }}>
            <button onClick={() => openDocument(d)}>
              {d.filename} — {d.status} ({d.processed_chunks}/{d.total_chunks})
            </button>
          </li>
        ))}
      </ul>
      {!error && documents.length === 0 && <p>No documents yet.</p>}

      {selected && (
        <>
          <h2>Cards from {selected.filename}</h2>
          <p>{cards.length} cards</p>
          <input
            placeholder="Search cards..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ marginBottom: 10 }}
          />

          {visibleCards.slice(0, 50).map((c) => (
            <div
              key={c.id}
              style={{ border: "1px solid #666", borderRadius: 8, padding: 12, marginBottom: 10 }}
            >
              <strong>{c.question}</strong>
              <p style={{ margin: "6px 0" }}>{c.answer}</p>
              <small>Source: {c.source_quote}</small>

              <div style={{ marginTop: 8 }}>
                <button
                  onClick={() => {
                    const text = window.prompt("Edit answer:", c.answer);
                    if (text && text.trim()) saveCard(c, text.trim());
                  }}
                >
                  Edit
                </button>{" "}
                <button onClick={() => removeCard(c)}>Delete</button>
                {c.edited_at && <small> (edited)</small>}
              </div>

              {c.flags.map((f, i) => (
                <div
                  key={i}
                  style={{
                    marginTop: 6,
                    padding: "4px 8px",
                    borderRadius: 6,
                    fontSize: 13,
                    background: f.severity === "warning" ? "#5a3b00" : "#1f3b57",
                  }}
                >
                  {f.severity === "warning" ? "Check: " : "Note: "}
                  {f.message} (page {f.page})
                </div>
              ))}
            </div>
          ))}
          {visibleCards.length > 50 && (
            <p>Showing the first 50 of {visibleCards.length} matching cards. Use search to narrow down.</p>
          )}
        </>
      )}
    </div>
  );
}