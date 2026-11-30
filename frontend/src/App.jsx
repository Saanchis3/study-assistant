import { useEffect, useState } from "react";

const API = "http://127.0.0.1:8000";

export default function App() {
  const [documents, setDocuments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [cards, setCards] = useState([]);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [reviewHistory, setReviewHistory] = useState([]);

  // Study session statistics
  const [sessionStats, setSessionStats] = useState({
    studied: 0,
    correct: 0,
    incorrect: 0,
  });

  // Study mode state
  const [studying, setStudying] = useState(false);
  const [studyCards, setStudyCards] = useState([]);
  const [studyIndex, setStudyIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [studyFinished, setStudyFinished] = useState(false);
  const [userAnswer, setUserAnswer] = useState("");
  const [answerSubmitted, setAnswerSubmitted] = useState(false);
  const [isCorrect, setIsCorrect] = useState(null);

  // Due cards
  const [dueCards, setDueCards] = useState([]);
  const [loadingDueCards, setLoadingDueCards] = useState(false);
  const [dueCount, setDueCount] = useState(0);

  // Dashboard statistics
  const [dashboardStats, setDashboardStats] = useState({
    totalDocuments: 0,
    totalCards: 0,
    dueCards: 0,
    totalReviews: 0,
    goodEasy: 0,
    againHard: 0,
    reviewSuccessRate: 0,
  });

  async function loadDocuments() {
    try {
      const r = await fetch(`${API}/documents`, {
        cache: "no-store",
      });

      if (!r.ok) {
        throw new Error(`Server returned ${r.status}`);
      }

      setDocuments(await r.json());

      // Load the current number of due cards.
      const dueResponse = await fetch(
        `${API}/cards/due?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      if (dueResponse.ok) {
        const dueData = await dueResponse.json();

        setDueCards(dueData);
        setDueCount(dueData.length);
      }

      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadReviewHistory() {
    try {
      const r = await fetch(
        `${API}/cards/reviews/history?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      if (!r.ok) {
        throw new Error(
          `Could not load review history (${r.status})`
        );
      }

      setReviewHistory(await r.json());
    } catch (e) {
      setError(e.message);
    }
  }

  async function loadDashboardStats() {
    try {
      const documentsResponse = await fetch(
        `${API}/documents?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      const reviewsResponse = await fetch(
        `${API}/cards/reviews/history?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      const dueResponse = await fetch(
        `${API}/cards/due?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      if (
        !documentsResponse.ok ||
        !reviewsResponse.ok ||
        !dueResponse.ok
      ) {
        throw new Error(
          "Could not load dashboard statistics."
        );
      }

      const documentsData =
        await documentsResponse.json();

      const reviewsData =
        await reviewsResponse.json();

      const dueData =
        await dueResponse.json();

      let totalCards = 0;

      // Count cards across all documents.
      for (const doc of documentsData) {
        const cardsResponse = await fetch(
          `${API}/documents/${doc.id}/cards?ts=${Date.now()}`,
          {
            cache: "no-store",
          }
        );

        if (cardsResponse.ok) {
          const cardsData =
            await cardsResponse.json();

          totalCards += cardsData.length;
        }
      }

      const goodEasy = reviewsData.filter(
        (review) =>
          review.rating === 3 ||
          review.rating === 4
      ).length;

      const againHard = reviewsData.filter(
        (review) =>
          review.rating === 0 ||
          review.rating === 2
      ).length;

      const totalReviews =
        reviewsData.length;

      const reviewSuccessRate =
        totalReviews > 0
          ? Math.round(
              (goodEasy / totalReviews) * 100
            )
          : 0;

      setDashboardStats({
        totalDocuments:
          documentsData.length,

        totalCards,

        dueCards:
          dueData.length,

        totalReviews,

        goodEasy,

        againHard,

        reviewSuccessRate,
      });

      // Keep the main due-card state synchronized too.
      setDueCards(dueData);
      setDueCount(dueData.length);
    } catch (e) {
      setError(e.message);
    }
  }

  // Open one specific document and load ONLY its cards.
  async function openDocument(doc) {
    setSelected(doc);
    setCards([]);
    setSearch("");

    try {
      const r = await fetch(
        `${API}/documents/${doc.id}/cards?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      if (!r.ok) {
        throw new Error(
          `Server returned ${r.status}`
        );
      }

      const documentCards = await r.json();

      setCards(documentCards);
      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function saveCard(card, newAnswer) {
    try {
      const r = await fetch(
        `${API}/cards/${card.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            answer: newAnswer,
          }),
        }
      );

      if (!r.ok) {
        throw new Error(
          `Edit failed (${r.status})`
        );
      }

      const updated =
        await r.json();

      setCards((prev) =>
        prev.map((c) =>
          c.id === updated.id
            ? updated
            : c
        )
      );

      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  async function removeCard(card) {
    if (
      !window.confirm(
        "Delete this card? This cannot be undone."
      )
    ) {
      return;
    }

    try {
      const r = await fetch(
        `${API}/cards/${card.id}`,
        {
          method: "DELETE",
        }
      );

      if (!r.ok) {
        throw new Error(
          `Delete failed (${r.status})`
        );
      }

      setCards((prev) =>
        prev.filter(
          (c) => c.id !== card.id
        )
      );

      await loadDashboardStats();

      setError("");
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    loadDocuments();
    loadReviewHistory();
    loadDashboardStats();
  }, []);

  async function handleUpload(event) {
    const file =
      event.target.files[0];

    if (!file) return;

    const form =
      new FormData();

    form.append("file", file);

    setUploading(true);
    setError("");

    try {
      // Upload the document.
      const r = await fetch(
        `${API}/documents`,
        {
          method: "POST",
          body: form,
        }
      );

      if (!r.ok) {
        const body =
          await r.json().catch(
            () => ({})
          );

        throw new Error(
          body.detail ||
            `Upload failed (${r.status})`
        );
      }

      // This is the document that was JUST uploaded.
      const uploadedDocument =
        await r.json();

      // Refresh document list.
      await loadDocuments();

      // IMPORTANT:
      // Select the newly uploaded document.
      // This prevents cards from another document
      // from being displayed.
      setSelected(uploadedDocument);

      // Clear old document's cards.
      setCards([]);
      setSearch("");

      // The backend may still be generating cards.
      // Wait for cards belonging specifically to
      // uploadedDocument.id.
      let generatedCards = [];

      for (
        let attempt = 0;
        attempt < 30;
        attempt++
      ) {
        const cardsResponse =
          await fetch(
            `${API}/documents/${uploadedDocument.id}/cards?ts=${Date.now()}`,
            {
              cache: "no-store",
            }
          );

        if (cardsResponse.ok) {
          generatedCards =
            await cardsResponse.json();

          // Only stop when cards for THIS
          // uploaded document exist.
          if (
            generatedCards.length > 0
          ) {
            break;
          }
        }

        // Wait one second and check again.
        await new Promise(
          (resolve) =>
            setTimeout(
              resolve,
              1000
            )
        );
      }

      // Display ONLY cards belonging
      // to the newly uploaded document.
      setCards(generatedCards);

      if (
        generatedCards.length === 0
      ) {
        setError(
          "The document was uploaded, but its flashcards are still being generated. Please click the document again in a few seconds."
        );
      } else {
        setError("");
      }

      // Refresh dashboard statistics.
      await loadDashboardStats();
    } catch (e) {
      setError(e.message);
    } finally {
      setUploading(false);

      // Allow the same file to be uploaded again.
      event.target.value = "";
    }
  }

  // Start a study session using up to 20 cards.
  function startStudy(doc) {
    // IMPORTANT:
    // Only use cards if they belong to
    // the currently selected document.
    const sourceCards =
      selected?.id === doc.id
        ? cards
        : [];

    if (
      sourceCards.length === 0
    ) {
      setError(
        "Open this document first so its cards can be loaded."
      );
      return;
    }

    setStudyCards(
      sourceCards.slice(0, 20)
    );

    setStudyIndex(0);

    // Reset statistics for the new session.
    setSessionStats({
      studied: 0,
      correct: 0,
      incorrect: 0,
    });

    setShowAnswer(false);
    setStudyFinished(false);
    setUserAnswer("");
    setAnswerSubmitted(false);
    setIsCorrect(null);
    setStudying(true);
    setError("");
  }

  async function startDueStudy() {
    setLoadingDueCards(true);
    setError("");

    try {
      const r = await fetch(
        `${API}/cards/due?ts=${Date.now()}`,
        {
          cache: "no-store",
        }
      );

      if (!r.ok) {
        throw new Error(
          `Could not load due cards (${r.status})`
        );
      }

      const data =
        await r.json();

      if (data.length === 0) {
        setDueCards([]);
        setDueCount(0);

        setError(
          "You have no cards due for review."
        );

        return;
      }

      setDueCards(data);
      setDueCount(data.length);

      setStudyCards(
        data.slice(0, 20)
      );

      setStudyIndex(0);

      setSessionStats({
        studied: 0,
        correct: 0,
        incorrect: 0,
      });

      setShowAnswer(false);
      setStudyFinished(false);
      setUserAnswer("");
      setAnswerSubmitted(false);
      setIsCorrect(null);
      setStudying(true);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingDueCards(false);
    }
  }

  // Check user's answer against the correct answer.
  function checkAnswer() {
    const currentCard =
      studyCards[studyIndex];

    if (
      !currentCard ||
      !userAnswer.trim()
    ) {
      return;
    }

    const normalize = (text) =>
      text
        .toLowerCase()
        .replace(/[^\w\s]/g, "")
        .split(/\s+/)
        .filter(Boolean);

    const userWords =
      normalize(userAnswer);

    const correctWords =
      normalize(currentCard.answer);

    const userSet =
      new Set(userWords);

    const correctSet =
      new Set(correctWords);

    let matchingWords = 0;

    correctSet.forEach(
      (word) => {
        if (userSet.has(word)) {
          matchingWords++;
        }
      }
    );

    const similarity =
      correctSet.size === 0
        ? 0
        : matchingWords /
          Math.max(
            correctSet.size,
            userSet.size
          );

    const correct =
      userAnswer
        .trim()
        .toLowerCase() ===
        currentCard.answer
          .trim()
          .toLowerCase() ||
      similarity >= 0.6;

    setIsCorrect(correct);
    setAnswerSubmitted(true);
    setShowAnswer(true);
  }

  async function handleStudyRating(
    rating
  ) {
    const currentCard =
      studyCards[studyIndex];

    if (!currentCard) {
      return;
    }

    const ratingMap = {
      Again: 0,
      Hard: 2,
      Good: 3,
      Easy: 4,
    };

    try {
      const r = await fetch(
        `${API}/cards/${currentCard.id}/review`,
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
          },
          body: JSON.stringify({
            rating:
              ratingMap[rating],
          }),
        }
      );

      if (!r.ok) {
        const body =
          await r.json().catch(
            () => ({})
          );

        throw new Error(
          body.detail ||
            `Review failed (${r.status})`
        );
      }

      // Update session statistics.
      setSessionStats((prev) => ({
        studied:
          prev.studied + 1,

        correct:
          prev.correct +
          (isCorrect ? 1 : 0),

        incorrect:
          prev.incorrect +
          (isCorrect ? 0 : 1),
      }));

      // Refresh review history.
      await loadReviewHistory();

      // Fetch the actual due cards
      // from the backend.
      const dueResponse =
        await fetch(
          `${API}/cards/due?ts=${Date.now()}`,
          {
            cache: "no-store",
          }
        );

      if (!dueResponse.ok) {
        throw new Error(
          `Could not refresh due cards (${dueResponse.status})`
        );
      }

      const updatedDueCards =
        await dueResponse.json();

      setDueCards(
        updatedDueCards
      );

      setDueCount(
        updatedDueCards.length
      );

      // Refresh dashboard.
      await loadDashboardStats();

      // Again means the card stays due.
      if (rating === "Again") {
        setShowAnswer(false);
        setAnswerSubmitted(false);
        setIsCorrect(null);
        setUserAnswer("");

        return;
      }

      // Hard, Good, and Easy move
      // to the next card.
      if (
        studyIndex + 1 >=
        studyCards.length
      ) {
        setStudyFinished(true);
        setShowAnswer(false);
        setAnswerSubmitted(false);
        setIsCorrect(null);
        setUserAnswer("");
      } else {
        setStudyIndex(
          (prev) => prev + 1
        );

        setShowAnswer(false);
        setAnswerSubmitted(false);
        setIsCorrect(null);
        setUserAnswer("");
      }
    } catch (e) {
      setError(e.message);
    }
  }

  function exitStudy() {
    setStudying(false);
    setStudyFinished(false);
    setStudyCards([]);
    setStudyIndex(0);
    setShowAnswer(false);
    setUserAnswer("");
    setAnswerSubmitted(false);
    setIsCorrect(null);
  }

  const visibleCards =
    cards.filter((c) =>
      (
        c.question +
        " " +
        c.answer
      )
        .toLowerCase()
        .includes(
          search.toLowerCase()
        )
    );

  // ---------------- STUDY MODE ----------------

  if (studying) {
    if (studyFinished) {
      return (
        <div
          style={{
            padding: 24,
            fontFamily:
              "sans-serif",
            maxWidth: 800,
            textAlign:
              "left",
          }}
        >
          <h1>
            Study Complete 🎉
          </h1>

          <p>
            You finished{" "}
            {studyCards.length}{" "}
            card
            {studyCards.length ===
            1
              ? ""
              : "s"}{" "}
            from{" "}
            <strong>
              {selected?.filename}
            </strong>
            .
          </p>

          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 16,
              marginTop: 20,
            }}
          >
            <h2>
              Session Statistics
            </h2>

            <p>
              Cards reviewed:{" "}
              {sessionStats.studied}
            </p>

            <p>
              Correct:{" "}
              {sessionStats.correct}
            </p>

            <p>
              Incorrect:{" "}
              {sessionStats.incorrect}
            </p>

            <p>
              Accuracy:{" "}
              {sessionStats.studied >
              0
                ? `${Math.round(
                    (sessionStats.correct /
                      sessionStats.studied) *
                      100
                  )}%`
                : "0%"}
            </p>
          </div>

          <button
            onClick={
              exitStudy
            }
          >
            Back to Cards
          </button>
        </div>
      );
    }

    const currentCard =
      studyCards[studyIndex];

    return (
      <div
        style={{
          padding: 24,
          fontFamily:
            "sans-serif",
          maxWidth: 800,
          textAlign:
            "left",
        }}
      >
        <button
          onClick={
            exitStudy
          }
        >
          ← Back to Cards
        </button>

        <h1>
          Study Mode
        </h1>

        <p>
          Card{" "}
          {studyIndex + 1}{" "}
          of{" "}
          {studyCards.length}
        </p>

        {/* ---------------- SESSION STATISTICS ---------------- */}

        <div
          style={{
            border:
              "1px solid #666",
            borderRadius: 8,
            padding: 12,
            marginTop: 12,
          }}
        >
          <strong>
            Session Statistics
          </strong>

          <p
            style={{
              margin:
                "8px 0 0",
            }}
          >
            Reviewed:{" "}
            {sessionStats.studied}{" "}
            • Correct:{" "}
            {sessionStats.correct}{" "}
            • Incorrect:{" "}
            {sessionStats.incorrect}
          </p>

          <p
            style={{
              margin:
                "4px 0",
            }}
          >
            Accuracy:{" "}
            {sessionStats.studied >
            0
              ? `${Math.round(
                  (sessionStats.correct /
                    sessionStats.studied) *
                    100
                )}%`
              : "0%"}
          </p>
        </div>

        <div
          style={{
            border:
              "1px solid #666",
            borderRadius: 12,
            padding: 24,
            marginTop: 20,
          }}
        >
          <h2>
            Question
          </h2>

          <p
            style={{
              fontSize: 20,
              lineHeight: 1.5,
              marginBottom: 20,
            }}
          >
            {currentCard.question}
          </p>

          {!answerSubmitted ? (
            <>
              <hr />

              <h2>
                Your Answer
              </h2>

              <textarea
                value={
                  userAnswer
                }
                onChange={(
                  e
                ) =>
                  setUserAnswer(
                    e.target.value
                  )
                }
                placeholder="Type your answer here..."
                rows={4}
                style={{
                  width:
                    "100%",
                  maxWidth:
                    "100%",
                  boxSizing:
                    "border-box",
                  fontSize: 18,
                  padding: 12,
                  borderRadius: 8,
                  border:
                    "1px solid #888",
                  background:
                    "transparent",
                  color:
                    "inherit",
                  resize:
                    "vertical",
                }}
              />

              <div
                style={{
                  marginTop: 12,
                }}
              >
                <button
                  onClick={
                    checkAnswer
                  }
                  disabled={
                    !userAnswer.trim()
                  }
                >
                  Submit Answer
                </button>
              </div>
            </>
          ) : (
            <>
              <hr />

              <h2>
                Your Answer
              </h2>

              <p
                style={{
                  fontSize: 18,
                  lineHeight: 1.5,
                }}
              >
                {userAnswer}
              </p>

              <div
                style={{
                  marginTop: 16,
                  marginBottom: 20,
                  padding:
                    "12px 16px",
                  borderRadius: 8,
                  fontSize: 18,
                  fontWeight:
                    "bold",
                  border:
                    isCorrect
                      ? "1px solid #4caf50"
                      : "1px solid #f44336",
                  background:
                    isCorrect
                      ? "rgba(76, 175, 80, 0.12)"
                      : "rgba(244, 67, 54, 0.12)",
                }}
              >
                {isCorrect
                  ? "✓ Correct!"
                  : "✗ Incorrect"}
              </div>

              <h2>
                Correct Answer
              </h2>

              <p
                style={{
                  fontSize: 18,
                  lineHeight: 1.5,
                }}
              >
                {currentCard.answer}
              </p>

              <small
                style={{
                  display:
                    "block",
                  marginTop: 10,
                  lineHeight: 1.5,
                }}
              >
                Source:{" "}
                {
                  currentCard.source_quote
                }
              </small>

              <div
                style={{
                  marginTop: 20,
                }}
              >
                <p>
                  How well did
                  you know this?
                </p>

                <button
                  onClick={() =>
                    handleStudyRating(
                      "Again"
                    )
                  }
                >
                  Again
                </button>{" "}

                <button
                  onClick={() =>
                    handleStudyRating(
                      "Hard"
                    )
                  }
                >
                  Hard
                </button>{" "}

                <button
                  onClick={() =>
                    handleStudyRating(
                      "Good"
                    )
                  }
                >
                  Good
                </button>{" "}

                <button
                  onClick={() =>
                    handleStudyRating(
                      "Easy"
                    )
                  }
                >
                  Easy
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // ---------------- NORMAL APP ----------------

  return (
    <div
      style={{
        padding: 24,
        fontFamily:
          "sans-serif",
        maxWidth: 800,
        textAlign:
          "left",
      }}
    >
      <h1>
        Study Assistant
      </h1>

      <input
        type="file"
        accept=".pdf,.docx,.txt,.md"
        onChange={
          handleUpload
        }
        disabled={
          uploading
        }
      />

      {uploading && (
        <p>
          Uploading...
        </p>
      )}

      {error && (
        <p
          style={{
            color:
              "crimson",
          }}
        >
          Error:{" "}
          {error}
        </p>
      )}

      {/* ---------------- DASHBOARD ---------------- */}

      <div
        style={{
          border:
            "1px solid #666",
          borderRadius: 12,
          padding: 20,
          marginTop: 24,
          marginBottom: 28,
        }}
      >
        <h2>
          Progress Overview
        </h2>

        <div
          style={{
            display:
              "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 12,
            marginTop: 16,
          }}
        >
          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Documents
            </strong>

            <p
              style={{
                fontSize: 28,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.totalDocuments
              }
            </p>
          </div>

          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Flashcards
            </strong>

            <p
              style={{
                fontSize: 28,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.totalCards
              }
            </p>
          </div>

          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Due Cards
            </strong>

            <p
              style={{
                fontSize: 28,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.dueCards
              }
            </p>
          </div>

          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Total Reviews
            </strong>

            <p
              style={{
                fontSize: 28,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.totalReviews
              }
            </p>
          </div>
        </div>

        <div
          style={{
            display:
              "grid",
            gridTemplateColumns:
              "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 12,
            marginTop: 12,
          }}
        >
          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Good / Easy
            </strong>

            <p
              style={{
                fontSize: 24,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.goodEasy
              }
            </p>
          </div>

          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Again / Hard
            </strong>

            <p
              style={{
                fontSize: 24,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.againHard
              }
            </p>
          </div>

          <div
            style={{
              border:
                "1px solid #666",
              borderRadius: 8,
              padding: 14,
            }}
          >
            <strong>
              Review Success
            </strong>

            <p
              style={{
                fontSize: 24,
                margin:
                  "8px 0 0",
              }}
            >
              {
                dashboardStats.reviewSuccessRate
              }%
            </p>
          </div>
        </div>
      </div>

      <h2>
        Your documents
      </h2>

      <div
        style={{
          marginBottom: 20,
        }}
      >
        <button
          onClick={
            startDueStudy
          }
          disabled={
            loadingDueCards ||
            dueCount === 0
          }
        >
          {loadingDueCards
            ? "Loading due cards..."
            : dueCount > 0
              ? `Study Due Cards (${dueCount})`
              : "No Cards Due"}
        </button>
      </div>

      <ul>
        {documents.map(
          (d) => (
            <li
              key={d.id}
              style={{
                marginBottom: 10,
              }}
            >
              <button
                onClick={() =>
                  openDocument(
                    d
                  )
                }
              >
                {d.filename} —{" "}
                {d.status} (
                {
                  d.processed_chunks
                }
                /
                {
                  d.total_chunks
                }
                )
              </button>{" "}

              <button
                onClick={() =>
                  startStudy(
                    d
                  )
                }
                disabled={
                  selected?.id !==
                    d.id ||
                  cards.length ===
                    0
                }
              >
                Study
              </button>
            </li>
          )
        )}
      </ul>

      {!error &&
        documents.length ===
          0 && (
          <p>
            No documents yet.
          </p>
        )}

      {/* ---------------- REVIEW HISTORY ---------------- */}

      <div
        style={{
          marginTop: 32,
          borderTop:
            "1px solid #666",
          paddingTop: 20,
        }}
      >
        <h2>
          Review History
        </h2>

        {reviewHistory.length ===
        0 ? (
          <p>
            No reviews yet.
          </p>
        ) : (
          <div>
            {reviewHistory
              .slice(0, 20)
              .map(
                (review) => {
                  const ratingLabels =
                    {
                      0: "Again",
                      2: "Hard",
                      3: "Good",
                      4: "Easy",
                    };

                  return (
                    <div
                      key={
                        review.id
                      }
                      style={{
                        border:
                          "1px solid #666",
                        borderRadius: 8,
                        padding: 12,
                        marginBottom: 10,
                      }}
                    >
                      <p
                        style={{
                          margin:
                            "0 0 6px",
                        }}
                      >
                        <strong>
                          {
                            ratingLabels[
                              review.rating
                            ] ||
                              `Rating ${review.rating}`
                          }
                        </strong>
                      </p>

                      <p
                        style={{
                          margin:
                            "4px 0",
                        }}
                      >
                        Card ID:{" "}
                        {
                          review.card_id
                        }
                      </p>

                      <p
                        style={{
                          margin:
                            "4px 0",
                        }}
                      >
                        Previous interval:{" "}
                        {
                          review.interval_before
                        }{" "}
                        day
                        {review.interval_before ===
                        1
                          ? ""
                          : "s"}
                      </p>

                      <p
                        style={{
                          margin:
                            "4px 0",
                        }}
                      >
                        Previous ease:{" "}
                        {
                          review.ease_before
                        }
                      </p>

                      {review.response_time_ms !==
                        null && (
                        <p
                          style={{
                            margin:
                              "4px 0",
                          }}
                        >
                          Response time:{" "}
                          {
                            review.response_time_ms
                          }{" "}
                          ms
                        </p>
                      )}

                      <small>
                        Reviewed:{" "}
                        {new Date(
                          review.reviewed_at
                        ).toLocaleString()}
                      </small>
                    </div>
                  );
                }
              )}

            {reviewHistory.length >
              20 && (
              <p>
                Showing the 20 most recent reviews.
              </p>
            )}
          </div>
        )}
      </div>

      {/* ---------------- DOCUMENT-SPECIFIC CARDS ---------------- */}

      {selected && (
        <>
          <h2>
            Cards from{" "}
            {
              selected.filename
            }
          </h2>

          <p>
            {cards.length} cards
          </p>

          <input
            placeholder="Search cards..."
            value={search}
            onChange={(e) =>
              setSearch(
                e.target.value
              )
            }
            style={{
              marginBottom: 10,
            }}
          />

          {cards.length === 0 ? (
            <p>
              No flashcards have been
              generated for this document yet.
            </p>
          ) : (
            visibleCards
              .slice(0, 50)
              .map((c) => (
                <div
                  key={c.id}
                  style={{
                    border:
                      "1px solid #666",
                    borderRadius: 8,
                    padding: 12,
                    marginBottom: 10,
                  }}
                >
                  <strong>
                    {
                      c.question
                    }
                  </strong>

                  <p
                    style={{
                      margin:
                        "6px 0",
                    }}
                  >
                    {
                      c.answer
                    }
                  </p>

                  <small>
                    Source:{" "}
                    {
                      c.source_quote
                    }
                  </small>

                  <div
                    style={{
                      marginTop: 8,
                    }}
                  >
                    <button
                      onClick={() => {
                        const text =
                          window.prompt(
                            "Edit answer:",
                            c.answer
                          );

                        if (
                          text &&
                          text.trim()
                        ) {
                          saveCard(
                            c,
                            text.trim()
                          );
                        }
                      }}
                    >
                      Edit
                    </button>{" "}

                    <button
                      onClick={() =>
                        removeCard(
                          c
                        )
                      }
                    >
                      Delete
                    </button>

                    {c.edited_at && (
                      <small>
                        {" "}
                        (edited)
                      </small>
                    )}
                  </div>

                  {c.flags.map(
                    (f, i) => (
                      <div
                        key={i}
                        style={{
                          marginTop: 6,
                          padding:
                            "4px 8px",
                          borderRadius: 6,
                          fontSize: 13,
                          background:
                            f.severity ===
                            "warning"
                              ? "#5a3b00"
                              : "#1f3b57",
                        }}
                      >
                        {f.severity ===
                        "warning"
                          ? "Check: "
                          : "Note: "}
                        {
                          f.message
                        }{" "}
                        (page{" "}
                        {f.page})
                      </div>
                    )
                  )}
                </div>
              ))
          )}

          {visibleCards.length >
            50 && (
            <p>
              Showing the first 50 of{" "}
              {
                visibleCards.length
              }{" "}
              matching cards. Use
              search to narrow down.
            </p>
          )}
        </>
      )}
    </div>
  );
}