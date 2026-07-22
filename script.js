// Vocabulary data will be loaded from words_2300.json.
// Each item in the JSON file contains an id, a word, and a Japanese meaning.
let words = [];

// Key used in localStorage to remember the words the user got wrong.
const STORAGE_KEY = "wrongWords";
const LEGACY_STORAGE_KEY = "wrongIds";

// Elements from the HTML page.
const wordTextEl = document.getElementById("wordText");
const answerTextEl = document.getElementById("answerText");
const showAnswerBtn = document.getElementById("showAnswerBtn");
const correctBtn = document.getElementById("correctBtn");
const wrongBtn = document.getElementById("wrongBtn");
const dontKnowBtn = document.getElementById("dontKnowBtn");
const modeTextEl = document.getElementById("modeText");
const wrongCountTextEl = document.getElementById("wrongCountText");
const errorTextEl = document.getElementById("errorText");
const wordMetaEl = document.getElementById("wordMeta");
const removeWrongBtn = document.getElementById("removeWrongBtn");
const undoBtn = document.getElementById("undoBtn");
const resetBtn = document.getElementById("resetBtn");
const reviewButtons = document.querySelectorAll(".review-btn");

let currentReviewType = "random";
let currentMode = "ランダム出題";
let currentWord = null;
let historyStack = [];

// Load saved wrong words from localStorage.
// Old data stored as simple id arrays is also converted automatically.
function loadWrongWords() {
  const saved = localStorage.getItem(STORAGE_KEY);
  const source = saved !== null ? saved : localStorage.getItem(LEGACY_STORAGE_KEY);

  if (!source) {
    return [];
  }

  try {
    const parsed = JSON.parse(source);

    if (!Array.isArray(parsed)) {
      return [];
    }

    if (parsed.every((item) => typeof item === "string")) {
      return parsed.map((id) => ({
        id: String(id),
        lastWrongAt: new Date().toISOString(),
        wrongCount: 1
      }));
    }

    return parsed
      .filter((item) => item && item.id)
      .map((item) => ({
        id: String(item.id),
        lastWrongAt: item.lastWrongAt || new Date().toISOString(),
        wrongCount: Number(item.wrongCount) > 0 ? Number(item.wrongCount) : 1
      }));
  } catch (error) {
    console.warn("間違えた単語の読み込みに失敗しました。", error);
    return [];
  }
}

// Save the wrong-word records back to localStorage.
function saveWrongWords(wrongWords) {
  const uniqueWords = Array.from(
    new Map(
      wrongWords.map((item) => [String(item.id), item])
    ).values()
  );

  localStorage.setItem(STORAGE_KEY, JSON.stringify(uniqueWords));
}

// Add or update a wrong-word record.
function addOrUpdateWrongWord(id) {
  const wrongWords = loadWrongWords();
  const now = new Date().toISOString();
  const existing = wrongWords.find((item) => item.id === String(id));

  if (existing) {
    existing.lastWrongAt = now;
    existing.wrongCount = (existing.wrongCount || 0) + 1;
  } else {
    wrongWords.push({
      id: String(id),
      lastWrongAt: now,
      wrongCount: 1
    });
  }

  saveWrongWords(wrongWords);
}

// Remove one word from the wrong-word records.
function removeWrongWord(id) {
  const wrongWords = loadWrongWords().filter((item) => item.id !== String(id));
  saveWrongWords(wrongWords);
}

// Save the current screen state so the user can undo the last answer action.
function recordState() {
  historyStack.push({
    word: currentWord ? { ...currentWord } : null,
    reviewType: currentReviewType,
    modeName: currentMode,
    wrongWords: loadWrongWords(),
    answerVisible: !answerTextEl.classList.contains("hidden"),
    wordText: wordTextEl.textContent,
    answerText: answerTextEl.textContent
  });

  if (historyStack.length > 20) {
    historyStack.shift();
  }
}

// Update the top labels, the small word information area, and the review buttons.
function updateStatus() {
  const wrongCount = loadWrongWords().length;
  modeTextEl.textContent = currentMode;
  wrongCountTextEl.textContent = `間違えた単語：${wrongCount}語`;

  if (currentWord) {
    wordMetaEl.textContent = `単語ID：${currentWord.id}`;
  } else {
    wordMetaEl.textContent = "単語ID：-";
  }

  updateReviewButtons();
}

// Update the review button labels with how many words are available in each mode.
function updateReviewButtons() {
  const counts = {
    day: getWordsForMode("day").length,
    week: getWordsForMode("week").length,
    month: getWordsForMode("month").length,
    all: getWordsForMode("all").length
  };

  reviewButtons.forEach((button) => {
    const mode = button.dataset.mode;

    if (mode === "random") {
      button.textContent = "ランダム出題";
      button.classList.toggle("active", currentReviewType === "random");
      return;
    }

    const labelMap = {
      day: "1日後の復習",
      week: "1週間後の復習",
      month: "1か月後の復習",
      all: "今まで間違えた単語"
    };

    button.textContent = `${labelMap[mode]} (${counts[mode]})`;
    button.classList.toggle("active", currentReviewType === mode);
  });

  removeWrongBtn.classList.toggle("hidden", currentReviewType === "random");
}

// Choose which word pool to use based on the selected review mode.
function getWordsForMode(mode) {
  const wrongWords = loadWrongWords();

  if (mode === "random") {
    return words;
  }

  if (mode === "all") {
    return wrongWords
      .map((item) => words.find((word) => word.id === item.id))
      .filter(Boolean);
  }

  const now = Date.now();
  const threshold =
    mode === "day" ? 24 * 60 * 60 * 1000 : mode === "week" ? 7 * 24 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000;

  return wrongWords
    .filter((item) => {
      const lastWrongAt = Date.parse(item.lastWrongAt);
      return Number.isFinite(lastWrongAt) && now - lastWrongAt >= threshold;
    })
    .map((item) => words.find((word) => word.id === item.id))
    .filter(Boolean);
}

// Choose which word pool to use for the currently selected mode.
function getWordPool() {
  return getWordsForMode(currentReviewType);
}

// Show an error message when the JSON file could not be loaded.
function showError(message) {
  errorTextEl.textContent = message;
  errorTextEl.classList.remove("hidden");
  wordTextEl.textContent = "単語を読み込めませんでした";
  answerTextEl.textContent = "";
  answerTextEl.classList.add("hidden");
  updateStatus();
}

// Load the vocabulary data from the JSON file.
async function loadVocabulary() {
  try {
    const response = await fetch("words_2300.json");

    if (!response.ok) {
      throw new Error(`HTTP error: ${response.status}`);
    }

    const data = await response.json();

    words = data.map((item) => ({
      id: String(item.id),
      english: item.word,
      japanese: item.meaning_ja || item.meaning || "意味がありません"
    }));

    errorTextEl.textContent = "";
    errorTextEl.classList.add("hidden");
    showNextWord();
  } catch (error) {
    console.error("単語ファイルを読み込めませんでした。", error);
    showError("単語データを読み込めませんでした。JSONファイルを確認してください。" );
  }
}

// Pick one random word from the current pool.
function getRandomWord() {
  const pool = getWordPool();

  if (pool.length === 0) {
    return null;
  }

  const randomIndex = Math.floor(Math.random() * pool.length);
  return pool[randomIndex];
}

// Show the next word and reset the answer area.
function showNextWord() {
  currentWord = getRandomWord();

  if (!currentWord) {
    if (currentReviewType === "random") {
      wordTextEl.textContent = "問題がありません";
      answerTextEl.textContent = "単語を学習するとここに表示されます。";
    } else {
      wordTextEl.textContent = "この復習モードの単語はありません";
      answerTextEl.textContent = "条件に合う単語がありません。";
    }
    answerTextEl.classList.add("hidden");
    updateStatus();
    return;
  }

  wordTextEl.textContent = currentWord.english;
  answerTextEl.textContent = "日本語の意味がここに表示されます。";
  answerTextEl.classList.add("hidden");
  updateStatus();
}

// Reveal the Japanese meaning.
function showAnswer() {
  if (!currentWord) {
    return;
  }

  answerTextEl.textContent = currentWord.japanese;
  answerTextEl.classList.remove("hidden");
}

// When the user presses Correct, move to the next word.
// In review mode, remove the word from the wrong list.
function handleCorrect() {
  if (!currentWord) {
    return;
  }

  recordState();

  if (currentReviewType !== "random") {
    removeWrongWord(currentWord.id);
  }

  showNextWord();
}

// When the user presses Wrong or I don't know, save the word id and the time.
function handleWrong() {
  if (!currentWord) {
    return;
  }

  recordState();
  addOrUpdateWrongWord(currentWord.id);
  showNextWord();
}

// Switch to a different mode.
function setMode(mode, label) {
  recordState();
  currentReviewType = mode;
  currentMode = label;
  showNextWord();
}

// Remove the current word from the saved wrong-word review lists.
function removeCurrentWrongWord() {
  if (!currentWord) {
    return;
  }

  const confirmed = window.confirm("この単語を間違えた単語の一覧から削除しますか？");

  if (!confirmed) {
    return;
  }

  recordState();
  removeWrongWord(currentWord.id);
  showNextWord();
}

// Restore the previous screen state.
function undoLastAction() {
  const previous = historyStack.pop();

  if (!previous) {
    return;
  }

  currentWord = previous.word;
  currentReviewType = previous.reviewType;
  currentMode = previous.modeName;
  saveWrongWords(previous.wrongWords);

  if (previous.word) {
    wordTextEl.textContent = previous.word.english;
    answerTextEl.textContent = previous.answerVisible ? previous.word.japanese : "日本語の意味がここに表示されます。";
    answerTextEl.classList.toggle("hidden", !previous.answerVisible);
  } else {
    wordTextEl.textContent = previous.wordText;
    answerTextEl.textContent = previous.answerText;
    answerTextEl.classList.toggle("hidden", previous.answerText === "");
  }

  updateStatus();
}

// Reset all saved wrong words after asking for confirmation.
function resetWrongWords() {
  const confirmed = window.confirm("間違えた単語をすべてリセットしますか？");

  if (!confirmed) {
    return;
  }

  saveWrongWords([]);
  showNextWord();
}

// Event listeners.
showAnswerBtn.addEventListener("click", showAnswer);
correctBtn.addEventListener("click", handleCorrect);
wrongBtn.addEventListener("click", handleWrong);
dontKnowBtn.addEventListener("click", handleWrong);
removeWrongBtn.addEventListener("click", removeCurrentWrongWord);
undoBtn.addEventListener("click", undoLastAction);
resetBtn.addEventListener("click", resetWrongWords);
reviewButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;

    if (mode === "random") {
      setMode("random", "ランダム出題");
    } else if (mode === "day") {
      setMode("day", "1日後の復習");
    } else if (mode === "week") {
      setMode("week", "1週間後の復習");
    } else if (mode === "month") {
      setMode("month", "1か月後の復習");
    } else if (mode === "all") {
      setMode("all", "今まで間違えた単語");
    }
  });
});

// Start the app when the page loads.
loadVocabulary();
