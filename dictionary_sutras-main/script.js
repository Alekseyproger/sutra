let correctSentence = "";
let userWords = [];
let ALL = { sentences: [], dictionary: [] };

const russianDisplay = document.getElementById("russian-text");
const answerZone = document.getElementById("answer-zone");
const wordPool = document.getElementById("word-pool");
const statusMsg = document.getElementById("status-message");
const dictGrid = document.getElementById("dictionary-grid");

let dictMode = "all";

function norm(s) {
    return (s || "").toString().replace(/\s+/g, " ").trim();
}

function shuffle(a) {
    return [...a].sort(() => Math.random() - 0.5);
}

function renderUserAnswer() {
    if (!answerZone) return;
    if (userWords.length === 0) {
        answerZone.innerHTML = '<span id="placeholder-text">Нажимайте на слова ниже...</span>';
        return;
    }
    answerZone.innerHTML = userWords.map(w => `<span class="answer-word">${w}</span>`).join("");
}

function handleWordClick(word, el) {
    userWords.push(word);
    el.classList.add("used");
    renderUserAnswer();
}

function clearLastWord() {
    if (userWords.length === 0) return;
    const last = userWords.pop();
    const btns = document.querySelectorAll(".word-chip.used");
    for (const b of btns) {
        if (norm(b.textContent) === norm(last)) {
            b.classList.remove("used");
            break;
        }
    }
    renderUserAnswer();
}

function checkAnswer() {
    if (!statusMsg) return;
    const user = norm(userWords.join(" ")).toLowerCase();
    const correct = norm(correctSentence).toLowerCase();
    if (user && correct && user === correct) {
        statusMsg.style.color = "#2ecc71";
        statusMsg.textContent = "✓ Великолепно!";
        setTimeout(() => location.reload(), 1200);
    } else {
        statusMsg.style.color = "#e74c3c";
        statusMsg.textContent = "✕ Попробуйте другой порядок";
    }
}

function applyDictFilters() {
    const input = document.getElementById("dict-search");
    const q = input ? norm(input.value).toLowerCase() : "";

    document.querySelectorAll(".flip-card").forEach(card => {
        const chapterOk = dictMode === "all" || card.dataset.chapter === String(dictMode);
        const searchOk = !q || norm(card.textContent).toLowerCase().includes(q);
        card.style.display = chapterOk && searchOk ? "block" : "none";
    });
}

function filterDictionary() {
    applyDictFilters();
}

function createDictCard(item) {
    const term = norm(item.term || item.original || "");
    const ru = norm(item.russian || "");
    const en = norm(item.english || "");
    const ch = Number(item.chapter || 0);

    const card = document.createElement("div");
    card.className = "flip-card";
    if (ch) card.dataset.chapter = String(ch);

    card.innerHTML = `
    <div class="flip-card-inner">
      <div class="flip-card-front">
        <div class="flip-front-word">${term}</div>
        <div class="flip-front-meta">${ch ? "Глава " + ch : ""}</div>
      </div>
      <div class="flip-card-back">
        <div class="flip-back-translation">${ru || "—"}</div>
        <div class="flip-back-sub">${en ? "EN: " + en : ""}</div>
      </div>
    </div>
  `;
    card.onclick = () => card.classList.toggle("flipped");
    return card;
}

function pickSentenceForConstructor() {
    const arr = ALL.sentences || [];
    if (!arr.length) return null;
    return arr[Math.floor(Math.random() * arr.length)];
}

function setupConstructor() {
    if (!wordPool || !russianDisplay) return;
    const item = pickSentenceForConstructor();
    if (!item) return;

    const ruPrompt = norm(item.russian) || norm(item.translit_ru) || norm(item.original) || "";
    russianDisplay.textContent = ruPrompt;

    correctSentence = norm(item.original) || norm(item.english) || "";

    let words = norm(correctSentence).split(" ").filter(Boolean);
    const pool = [];

    for (const w of words) pool.push(w);

    const all = ALL.sentences || [];
    while (pool.length < 10 && all.length > 0) {
        const r = all[Math.floor(Math.random() * all.length)];
        const src = norm(r.original || r.english || "");
        const extra = src.split(" ").filter(Boolean);
        if (extra.length) pool.push(extra[Math.floor(Math.random() * extra.length)]);
    }

    const chips = shuffle(pool);

    wordPool.innerHTML = "";
    userWords = [];
    chips.forEach(word => {
        const btn = document.createElement("div");
        btn.className = "word-chip";
        btn.textContent = word;
        btn.onclick = e => {
            e.stopPropagation();
            handleWordClick(word, btn);
        };
        wordPool.appendChild(btn);
    });

    renderUserAnswer();
}

function setupDictionary() {
    if (!dictGrid) return;
    const dict = ALL.dictionary || [];
    dictGrid.innerHTML = "";
    dict.forEach(item => dictGrid.appendChild(createDictCard(item)));
    applyDictFilters();
}

async function loadData() {
    try {
        const res = await fetch("sentences.json", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (Array.isArray(data)) {
            ALL = { sentences: data, dictionary: [] };
        } else {
            ALL = {
                sentences: Array.isArray(data.sentences) ? data.sentences : [],
                dictionary: Array.isArray(data.dictionary) ? data.dictionary : []
            };
        }
        setupConstructor();
        setupDictionary();
    } catch (e) {
        console.error(e);
        if (statusMsg) {
            statusMsg.style.color = "#e74c3c";
            statusMsg.textContent = "Ошибка загрузки sentences.json. Открой через http://localhost:8000";
        }
        if (dictGrid) {
            dictGrid.innerHTML = `<div style="padding:18px;font-weight:800;color:#e74c3c;">
        Ошибка загрузки данных. Открой через http://localhost:8000
      </div>`;
        }
    }
}

document.addEventListener("DOMContentLoaded", loadData);

window.filterDictionary = filterDictionary;
window.checkAnswer = checkAnswer;
window.clearLastWord = clearLastWord;

window.setDictMode = function(mode, btn) {
    document.querySelectorAll(".chip-btn").forEach(b => b.classList.remove("active"));
    if (btn) btn.classList.add("active");
    dictMode = mode === "all" ? "all" : String(mode).replace("chapter", "");
    applyDictFilters();
};