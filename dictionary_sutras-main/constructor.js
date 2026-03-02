document.addEventListener("DOMContentLoaded", () => {
    const modeChips = Array.from(document.querySelectorAll('.chip-btn[data-mode]'));
    const chapterChips = Array.from(document.querySelectorAll('.chip-btn[data-chapter]'));

    const countEl = document.getElementById("constructor-count");
    const levelEl = document.getElementById("constructor-level");
    const shuffleEl = document.getElementById("constructor-shuffle");

    const ttsWordEl = document.getElementById("constructor-tts-word");
    const ttsSutraEl = document.getElementById("constructor-tts-sutra");

    const startBtn = document.getElementById("constructor-start");
    const skipBtn = document.getElementById("constructor-skip");
    const hintBtn = document.getElementById("constructor-hint");
    const backBtn = document.getElementById("constructor-back");
    const clearBtn = document.getElementById("constructor-clear");
    const checkBtn = document.getElementById("constructor-check");
    const nextBtn = document.getElementById("constructor-next");

    const progressEl = document.getElementById("constructor-progress");
    const scoreEl = document.getElementById("constructor-score");

    const labelEl = document.getElementById("constructor-label");
    const stepEl = document.getElementById("constructor-step");

    const promptLabelEl = document.getElementById("constructor-prompt-label");
    const promptTextEl = document.getElementById("constructor-prompt-text");
    const promptSubEl = document.getElementById("constructor-prompt-sub");

    const answerZone = document.getElementById("constructor-answer-zone");
    const placeholder = document.getElementById("constructor-placeholder");
    const wordPool = document.getElementById("constructor-word-pool");

    const statusEl = document.getElementById("constructor-status");

    const cardEl = document.querySelector(".constructor-card");
    const resultsEl = document.getElementById("constructor-results");

    const resCorrectEl = document.getElementById("constructor-res-correct");
    const resWrongEl = document.getElementById("constructor-res-wrong");
    const resPercentEl = document.getElementById("constructor-res-percent");
    const resListEl = document.getElementById("constructor-results-list");
    const restartBtn = document.getElementById("constructor-restart");

    let DATA = null;
    let pool = [];
    let session = [];
    let idx = 0;
    let score = 0;

    let current = null;
    let direction = "ru_to_orig";
    let targetTokens = [];
    let userTokens = [];
    let solved = false;
    let hintShown = false;

    function norm(s) {
        return (s || "").toString().replace(/\s+/g, " ").trim();
    }

    function shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = (Math.random() * (i + 1)) | 0;
            [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
    }

    function setChipGroupActive(group, btn) {
        group.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
    }

    modeChips.forEach(btn => btn.addEventListener("click", () => setChipGroupActive(modeChips, btn)));
    chapterChips.forEach(btn => btn.addEventListener("click", () => setChipGroupActive(chapterChips, btn)));

    function getMode() {
        const a = modeChips.find(b => b.classList.contains("active"));
        return a ? a.dataset.mode : "orig_to_ru";
    }

    function getChapter() {
        const a = chapterChips.find(b => b.classList.contains("active"));
        return a ? a.dataset.chapter : "all";
    }

    function getCount() {
        const v = parseInt(countEl ? countEl.value : "10", 10);
        return Number.isFinite(v) ? v : 10;
    }

    function getExtraCount() {
        const lv = levelEl ? levelEl.value : "easy";
        if (lv === "hard") return 8;
        if (lv === "medium") return 5;
        return 2;
    }

    function isShuffle() {
        return !!(shuffleEl && shuffleEl.checked);
    }

    function canWordTTS() {
        return !!(ttsWordEl && ttsWordEl.checked);
    }

    function canSutraTTS() {
        return !!(ttsSutraEl && ttsSutraEl.checked);
    }

    function setStatus(text, ok) {
        if (!statusEl) return;
        statusEl.textContent = text || "";
        if (!text) return;
        statusEl.style.color = ok ? "#2ecc71" : "#e74c3c";
    }

    function setProgress() {
        const total = session.length;
        progressEl.textContent = `${Math.min(idx + 1, total)}/${total}`;
        scoreEl.textContent = String(score);
        stepEl.textContent = `Сутра ${Math.min(idx + 1, total)}`;
    }

    function speak(text, langHint) {
        const t = norm(text);
        if (!t) return;
        try {
            window.speechSynthesis.cancel();
            const u = new SpeechSynthesisUtterance(t);
            if (langHint) u.lang = langHint;
            window.speechSynthesis.speak(u);
        } catch (_) {}
    }

    function splitTokens(text) {
        return norm(text)
            .replace(/[“”«»"]/g, "")
            .replace(/[.,;:!?()]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .split(" ")
            .filter(Boolean);
    }

    function renderAnswer() {
        if (!answerZone) return;
        if (userTokens.length === 0) {
            if (placeholder) placeholder.style.display = "inline";
            answerZone.querySelectorAll(".answer-word").forEach(n => n.remove());
            return;
        }
        if (placeholder) placeholder.style.display = "none";
        answerZone.querySelectorAll(".answer-word").forEach(n => n.remove());
        const frag = document.createDocumentFragment();
        userTokens.forEach(w => {
            const s = document.createElement("span");
            s.className = "answer-word";
            s.textContent = w;
            frag.appendChild(s);
        });
        answerZone.appendChild(frag);
    }

    function markChip(word, used) {
        const chips = Array.from(wordPool.querySelectorAll(".word-chip"));
        for (const c of chips) {
            if (norm(c.textContent) === norm(word) && (used ? !c.classList.contains("used") : c.classList.contains("used"))) {
                c.classList.toggle("used", used);
                c.setAttribute("aria-disabled", used ? "true" : "false");
                c.style.pointerEvents = used ? "none" : "auto";
                break;
            }
        }
    }

    function pickWord(word) {
        if (solved) return;
        userTokens.push(word);
        markChip(word, true);
        renderAnswer();
        if (canWordTTS()) {
            if (direction === "ru_to_orig") speak(word, "en-US");
            else speak(word, "ru-RU");
        }
    }

    function backOne() {
        if (solved) return;
        if (!userTokens.length) return;
        const last = userTokens.pop();
        markChip(last, false);
        renderAnswer();
    }

    function clearAll() {
        if (solved) return;
        while (userTokens.length) {
            const last = userTokens.pop();
            markChip(last, false);
        }
        renderAnswer();
    }

    function buildDistractors(extraCount) {
        const distract = [];
        if (!pool.length) return distract;
        const attempts = 200;
        for (let i = 0; i < attempts && distract.length < extraCount; i++) {
            const s = pool[(Math.random() * pool.length) | 0];
            const candDir = direction === "ru_to_orig" ? splitTokens(s.original) : splitTokens(s.russian);
            if (!candDir.length) continue;
            const w = candDir[(Math.random() * candDir.length) | 0];
            if (!w) continue;
            if (targetTokens.includes(w)) continue;
            if (distract.includes(w)) continue;
            distract.push(w);
        }
        return distract;
    }

    function renderPool(tokens) {
        wordPool.innerHTML = "";
        const frag = document.createDocumentFragment();
        tokens.forEach(w => {
            const d = document.createElement("div");
            d.className = "word-chip";
            d.textContent = w;
            d.addEventListener("click", e => {
                e.preventDefault();
                pickWord(w);
            });
            frag.appendChild(d);
        });
        wordPool.appendChild(frag);
    }

    function resolveDirectionForItem() {
        const m = getMode();
        if (m === "mixed") {
            return Math.random() < 0.5 ? "ru_to_orig" : "orig_to_ru";
        }
        return m;
    }

    function renderPrompt() {
        if (!current) return;

        direction = resolveDirectionForItem();

        const original = norm(current.original);
        const ru = norm(current.russian);

        const promptLabel =
            direction === "ru_to_orig" ? "Собери сутру (Original) по переводу:" : "Собери перевод (RU) по сутре:";
        promptLabelEl.textContent = promptLabel;

        promptTextEl.textContent = direction === "ru_to_orig" ? (ru || original || "—") : (original || ru || "—");

        promptSubEl.textContent = "";
        promptSubEl.style.display = "none";
        hintShown = false;

        const targetText = direction === "ru_to_orig" ? original : ru;
        targetTokens = splitTokens(targetText);

        const extra = getExtraCount();
        const distract = buildDistractors(extra);
        const allTokens = targetTokens.concat(distract);

        const tokensForPool = isShuffle() ? shuffle(allTokens) : allTokens;

        userTokens = [];
        solved = false;

        renderAnswer();
        renderPool(tokensForPool);

        checkBtn.style.display = "inline-block";
        nextBtn.style.display = "none";
        setStatus("", true);

        labelEl.textContent = "Конструктор";
        setProgress();
    }

    function showHint() {
        if (!current) return;
        const original = norm(current.original);
        const ru = norm(current.russian);

        if (!hintShown) {
            const hintText = direction === "ru_to_orig" ? (original ? `Original: ${original}` : "") : (ru ? `RU: ${ru}` : "");
            if (hintText) {
                promptSubEl.textContent = hintText;
                promptSubEl.style.display = "block";
                hintShown = true;
            }
            return;
        }

        promptSubEl.textContent = "";
        promptSubEl.style.display = "none";
        hintShown = false;
    }

    function tokensEqual(a, b) {
        if (a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) {
            if (norm(a[i]).toLowerCase() !== norm(b[i]).toLowerCase()) return false;
        }
        return true;
    }

    function check() {
        if (solved) return;
        const ok = tokensEqual(userTokens, targetTokens) && userTokens.length > 0;
        solved = true;

        if (ok) score += 1;

        setStatus(ok ? "✓ Верно" : "✕ Неверно", ok);

        answerZone.classList.remove("ok", "bad");
        answerZone.classList.add(ok ? "ok" : "bad");

        current.__result = {
            ok,
            direction,
            prompt: promptTextEl.textContent,
            answer: userTokens.join(" "),
            correct: targetTokens.join(" "),
            chapter: current.chapter,
            sutra: current.sutra
        };

        checkBtn.style.display = "none";
        nextBtn.style.display = "inline-block";

        Array.from(wordPool.querySelectorAll(".word-chip")).forEach(ch => {
            ch.style.pointerEvents = "none";
            ch.classList.add("used");
            ch.style.opacity = "0.25";
        });

        if (canSutraTTS()) {
            if (direction === "ru_to_orig") speak(targetTokens.join(" "), "en-US");
            else speak(targetTokens.join(" "), "ru-RU");
        }

        setProgress();
    }

    function skip() {
        if (!current) return;
        if (!solved) {
            solved = true;
            current.__result = {
                ok: false,
                skipped: true,
                direction,
                prompt: promptTextEl.textContent,
                answer: "SKIP",
                correct: targetTokens.join(" "),
                chapter: current.chapter,
                sutra: current.sutra
            };
            setStatus("Пропущено", false);
            checkBtn.style.display = "none";
            nextBtn.style.display = "inline-block";
        }
        next();
    }

    function next() {
        if (idx >= session.length - 1) {
            finish();
            return;
        }
        idx += 1;
        current = session[idx];
        answerZone.classList.remove("ok", "bad");
        renderPrompt();
    }

    function finish() {
        if (cardEl) cardEl.style.display = "none";
        if (resultsEl) resultsEl.style.display = "block";

        const total = session.length;
        const correctCount = session.filter(s => s.__result && s.__result.ok).length;
        const wrongCount = total - correctCount;
        const pct = total ? Math.round((correctCount / total) * 100) : 0;

        resCorrectEl.textContent = String(correctCount);
        resWrongEl.textContent = String(wrongCount);
        resPercentEl.textContent = `${pct}%`;

        resListEl.innerHTML = "";
        session.forEach((s, i) => {
            const r = s.__result || {};
            const ok = !!r.ok;

            const row = document.createElement("div");
            row.className = `result-row ${ok ? "ok" : "bad"}`;

            const left = document.createElement("div");
            left.className = "result-left";

            const n = document.createElement("div");
            n.className = "result-num";
            n.textContent = `#${i + 1}`;

            const q = document.createElement("div");
            q.className = "result-q";
            const meta = `Глава ${r.chapter || s.chapter || "—"} • Сутра ${r.sutra || s.sutra || "—"}`;
            q.textContent = `${meta} — ${norm(r.prompt || "")}`.slice(0, 220);

            left.appendChild(n);
            left.appendChild(q);

            const right = document.createElement("div");
            right.className = "result-right";

            const badge = document.createElement("div");
            badge.className = `result-badge ${ok ? "ok" : "bad"}`;
            badge.textContent = ok ? "Верно" : (r.skipped ? "Пропуск" : "Ошибка");

            const picked = document.createElement("div");
            picked.className = "result-picked";
            picked.textContent = r.answer ? `Ответ: ${r.answer}` : "";

            const correct = document.createElement("div");
            correct.className = "result-correct";
            correct.textContent = r.correct ? `Правильно: ${r.correct}` : "";

            right.appendChild(badge);
            right.appendChild(picked);
            right.appendChild(correct);

            row.appendChild(left);
            row.appendChild(right);

            resListEl.appendChild(row);
        });

        progressEl.textContent = `${total}/${total}`;
        scoreEl.textContent = String(score);
    }

    function buildSession() {
        const ch = getChapter();
        let sents = Array.isArray(DATA.sentences) ? DATA.sentences.slice() : [];
        if (ch !== "all") sents = sents.filter(s => String(s.chapter || "") === String(ch));

        const cnt = getCount();
        const use = isShuffle() ? shuffle(sents) : sents;
        session = use.slice(0, Math.min(cnt, use.length));
        idx = 0;
        score = 0;

        session.forEach(s => {
            delete s.__result;
        });
    }

    async function loadData() {
        const res = await fetch("sentences.json", { cache: "no-store" });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        DATA = await res.json();
        pool = Array.isArray(DATA.sentences) ? DATA.sentences.slice() : [];
    }

    async function start() {
        try {
            if (!DATA) await loadData();
            buildSession();
            if (!session.length) {
                setStatus("Нет сутр под выбранные настройки", false);
                return;
            }
            if (resultsEl) resultsEl.style.display = "none";
            if (cardEl) cardEl.style.display = "block";

            idx = 0;
            current = session[idx];
            answerZone.classList.remove("ok", "bad");
            renderPrompt();
        } catch (e) {
            console.error(e);
            setStatus("Ошибка загрузки sentences.json. Открой через http://localhost:8000", false);
        }
    }

    if (startBtn) startBtn.addEventListener("click", start);
    if (skipBtn) skipBtn.addEventListener("click", skip);
    if (hintBtn) hintBtn.addEventListener("click", showHint);
    if (backBtn) backBtn.addEventListener("click", backOne);
    if (clearBtn) clearBtn.addEventListener("click", clearAll);
    if (checkBtn) checkBtn.addEventListener("click", check);
    if (nextBtn) nextBtn.addEventListener("click", next);
    if (restartBtn) restartBtn.addEventListener("click", start);

    window.addEventListener("keydown", e => {
        if (resultsEl && resultsEl.style.display !== "none") return;
        if (e.key === "Enter") {
            if (!solved) check();
            else next();
        }
        if (e.key === "Backspace") {
            e.preventDefault();
            backOne();
        }
        if (e.key === "Escape") {
            clearAll();
        }
    });
});