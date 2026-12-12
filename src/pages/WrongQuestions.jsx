import { useEffect, useMemo, useState } from "react";
import { supabase } from "../api/supabase";
import { useNavigate } from "react-router-dom";

export default function WrongQuestions() {
  const [questions, setQuestions] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("all");
  const [frequency, setFrequency] = useState("all");
  const [setSize, setSetSize] = useState(null);
  const [practiceMode, setPracticeMode] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    loadWrongQuestions();
  }, []);

  async function loadWrongQuestions() {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const { data, error } = await supabase
      .from("question_progress")
      .select(`
        id,
        question_id,
        wrong_count,
        questions (
          *,
          topics (
            id,
            name
          )
        )
      `)
      .eq("user_id", user.id)
      .gt("wrong_count", 0)
      .order("wrong_count", {
        ascending: false,
      });

    if (error) {
      console.error(error);
      return;
    }

    setQuestions((data || []).filter((item) => item.questions));
  }

  // Extract unique topics from wrong questions with counts
  const availableTopics = useMemo(() => {
    const topicMap = new Map();

    questions.forEach((item) => {
      const topic = item.questions?.topics;
      const topicId = topic?.id || item.questions?.topic_id;
      const topicName = topic?.name || "Uncategorized";

      if (topicId) {
        const key = String(topicId);
        const existing = topicMap.get(key);
        topicMap.set(key, {
          id: key,
          name: topicName,
          count: (existing?.count || 0) + 1,
        });
      }
    });

    return Array.from(topicMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );
  }, [questions]);

  // Filter by topic first so maxFrequency reflects the chosen topic
  const topicFilteredQuestions = useMemo(() => {
    if (selectedTopic === "all") return questions;
    return questions.filter((item) => {
      const topicId = item.questions?.topics?.id || item.questions?.topic_id;
      return String(topicId) === String(selectedTopic);
    });
  }, [questions, selectedTopic]);

  const maxFrequency = Math.max(
    0,
    ...topicFilteredQuestions.map((item) => item.wrong_count)
  );

  // Filter by wrong frequency
  const filteredQuestions = useMemo(() => {
    if (frequency === "all") return topicFilteredQuestions;
    return topicFilteredQuestions.filter(
      (item) => item.wrong_count === Number(frequency)
    );
  }, [topicFilteredQuestions, frequency]);

  const isFiltered = selectedTopic !== "all" || frequency !== "all";

  // Downloads filteredQuestions if any filter is active, otherwise all questions
  function handleDownloadJson() {
    if (filteredQuestions.length === 0) return;

    const exportPayload = filteredQuestions.map((item) => {
      const q = item.questions;
      const options = Array.isArray(q.options) ? q.options : [];

      return {
        question_id: item.question_id,
        topic: q.topics?.name || "Uncategorized",
        topic_id: q.topic_id || null,
        subtopic_id: q.subtopic_id || null,
        wrong_count: item.wrong_count,
        question: q.question || q.question_text || "",
        options,
        correct_answer: q.correct_answer,
        correct_option_text: options[q.correct_answer] ?? null,
        explanation: q.explanation || "",
      };
    });

    const jsonString = JSON.stringify(exportPayload, null, 2);
    const blob = new Blob([jsonString], { type: "application/json" });
    const url = URL.createObjectURL(blob);

    // Build descriptive filename based on active filters
    const slugParts = ["wrong-questions"];
    if (selectedTopic !== "all") {
      const topicObj = availableTopics.find((t) => t.id === selectedTopic);
      const topicSlug = (topicObj?.name || selectedTopic)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      slugParts.push(topicSlug);
    }
    if (frequency !== "all") {
      slugParts.push(`freq-${frequency}`);
    }
    slugParts.push(new Date().toISOString().slice(0, 10));

    const link = document.createElement("a");
    link.href = url;
    link.download = `${slugParts.join("-")}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  const practiceSets = setSize
    ? Array.from(
      {
        length: Math.ceil(filteredQuestions.length / setSize),
      },
      (_, index) => {
        const start = index * setSize;
        const end = Math.min(start + setSize, filteredQuestions.length);

        return {
          number: index + 1,
          start,
          end,
          questions: filteredQuestions.slice(start, end),
        };
      }
    )
    : [];

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap mb-6">
        <h1 className="text-3xl font-bold">Wrong Questions</h1>

        <div className="flex items-center gap-3">
          <button
            onClick={handleDownloadJson}
            disabled={filteredQuestions.length === 0}
            className="border border-gray-300 bg-white text-gray-800 px-4 py-2 rounded font-medium hover:bg-gray-50 disabled:opacity-50"
          >
            {isFiltered
              ? `Download Filtered JSON (${filteredQuestions.length})`
              : `Download All JSON (${filteredQuestions.length})`}
          </button>

          <button
            onClick={() => {
              setPracticeMode(true);
              setSetSize(null);
            }}
            disabled={filteredQuestions.length === 0}
            className="bg-black text-white px-4 py-2 rounded disabled:opacity-50"
          >
            Practice Wrong Questions
          </button>
        </div>
      </div>

      {/* Filters (Topic + Wrong Frequency) */}
      <div className="bg-white border rounded-xl p-4 mb-6">
        <div className="flex items-center gap-4 flex-wrap">
          {/* Topic Filter */}
          <div className="flex items-center gap-2">
            <label htmlFor="topic" className="font-semibold">
              Topic:
            </label>

            <select
              id="topic"
              value={selectedTopic}
              onChange={(e) => {
                setSelectedTopic(e.target.value);
                setFrequency("all");
                setPracticeMode(false);
                setSetSize(null);
              }}
              className="
                border
                rounded-lg
                px-3
                py-2
                bg-slate-50
                border-slate-300
                font-semibold
                text-slate-800
                max-w-xs
              "
            >
              <option value="all">All Topics ({questions.length})</option>

              {availableTopics.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.name} ({topic.count})
                </option>
              ))}
            </select>
          </div>

          {/* Frequency Filter */}
          <div className="flex items-center gap-2">
            <label htmlFor="frequency" className="font-semibold">
              Wrong Frequency:
            </label>

            <select
              id="frequency"
              value={frequency}
              onChange={(e) => {
                setFrequency(e.target.value);
                setPracticeMode(false);
                setSetSize(null);
              }}
              className="
                border
                rounded-lg
                px-3
                py-2
                bg-yellow-50
                border-yellow-300
                font-semibold
                text-yellow-800
              "
            >
              <option value="all">All</option>

              {Array.from(
                {
                  length: maxFrequency,
                },
                (_, index) => index + 1
              ).map((count) => (
                <option key={count} value={count}>
                  Frequency: {count}
                </option>
              ))}
            </select>
          </div>

          <span className="text-sm text-gray-500 ml-auto">
            {filteredQuestions.length} question
            {filteredQuestions.length !== 1 ? "s" : ""}
          </span>
        </div>
      </div>

      {/* Practice Setup */}
      {practiceMode &&
        setSize === null &&
        filteredQuestions.length > 0 && (
          <div className="bg-white border rounded-xl p-5 mb-6">
            <h3 className="font-semibold text-lg mb-3">
              Select Questions Per Set
            </h3>

            <div className="flex gap-3 flex-wrap">
              {[10, 20, 30, 40].map((size) => (
                <button
                  key={size}
                  onClick={() => setSetSize(size)}
                  className="
                    px-5
                    py-3
                    rounded-xl
                    border
                    bg-yellow-50
                    border-yellow-300
                    font-semibold
                    hover:bg-yellow-100
                  "
                >
                  {size}
                </button>
              ))}
            </div>

            <p className="text-sm text-gray-500 mt-3">
              {filteredQuestions.length} questions →{" "}
              {Math.ceil(filteredQuestions.length / 10)} to{" "}
              {Math.ceil(filteredQuestions.length / 40)} possible sets
            </p>
          </div>
        )}

      {/* Set Selector */}
      {practiceMode && setSize !== null && (
        <div className="bg-white border rounded-xl p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-semibold text-lg">Select Set</h3>

              <p className="text-sm text-gray-500">
                {filteredQuestions.length} questions · {practiceSets.length}{" "}
                sets · {setSize} per set
              </p>
            </div>

            <button
              onClick={() => setSetSize(null)}
              className="text-sm text-gray-500 hover:text-black"
            >
              Change Size
            </button>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
            {practiceSets.map((practiceSet) => (
              <button
                key={practiceSet.number}
                onClick={() => {
                  navigate("/quiz", {
                    state: {
                      mode: "wrong-questions",
                      questionIds: practiceSet.questions.map(
                        (item) => item.question_id
                      ),
                      questionCount: practiceSet.questions.length,
                    },
                  });
                }}
                className="
                  text-left
                  border
                  rounded-xl
                  p-4
                  hover:border-yellow-400
                  hover:bg-yellow-50
                  transition
                "
              >
                <div className="font-bold">Set {practiceSet.number}</div>

                <div className="text-sm text-gray-500 mt-1">
                  Questions {practiceSet.start + 1}–{practiceSet.end}
                </div>

                <div className="text-sm font-medium mt-2">
                  {practiceSet.questions.length} Questions
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Wrong Questions List */}
      {filteredQuestions.length === 0 ? (
        <p className="text-gray-600">
          No questions found for the selected filter.
        </p>
      ) : (
        <div className="space-y-5">
          {filteredQuestions.map((item) => {
            const q = item.questions;

            return (
              <div key={q.id} className="bg-white border rounded-xl p-5">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  {q.topics?.name && (
                    <span className="text-xs font-medium bg-slate-100 text-slate-700 px-2.5 py-0.5 rounded-full">
                      {q.topics.name}
                    </span>
                  )}
                  <span className="text-xs font-medium bg-yellow-50 text-yellow-800 border border-yellow-200 px-2.5 py-0.5 rounded-full">
                    Wrong: {item.wrong_count}x
                  </span>
                </div>

                <h3 className="font-semibold">{q.question}</h3>

                <p className="mt-2">
                  <span className="font-medium">Correct Answer:</span>{" "}
                  {q.options[q.correct_answer]}
                </p>

                {q.explanation && (
                  <p className="mt-2 text-gray-600">{q.explanation}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}