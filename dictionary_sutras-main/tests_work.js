document.addEventListener("DOMContentLoaded", () => {
    const modeChips = Array.from(document.querySelectorAll('.chip-btn[data-mode]'));
    const chapterChips = Array.from(document.querySelectorAll('.chip-btn[data-chapter]'));

    const langModeEl = document.getElementById('lang-mode');
    const countModeEl = document.getElementById('count-mode');
    const shuffleModeEl = document.getElementById('shuffle-mode');

    const startBtn = document.getElementById('start-test-btn');
    const progressText = document.getElementById('progress-text');
    const scoreText = document.getElementById('score-text');

    const testCard = document.querySelector('.test-card');
    const resultsCard = document.getElementById('results-card');

    const testTypeEl = document.getElementById('test-type');
    const testStepEl = document.getElementById('test-step');
    const questionEl = document.getElementById('test-question');
    const hintEl = document.getElementById('test-hint');
    const answersGrid = document.getElementById('answers-grid');

    const testsStatusMsg = document.getElementById('status-message');
    const skipBtn = document.getElementById('skip-btn');
    const nextBtn = document.getElementById('next-btn');

    const resCorrectEl = document.getElementById('res-correct');
    const resWrongEl = document.getElementById('res-wrong');
    const resPercentEl = document.getElementById('res-percent');
    const resultsList = document.getElementById('results-list');
    const restartBtn = document.getElementById('restart-btn');

    let BANK = null;
    let session = [];
    let idx = 0;
    let score = 0;
    let answered = false;
    let current = null;

    function norm(s) {
        return (s || '').toString().replace(/\s+/g, ' ').trim();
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
        group.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    }

    modeChips.forEach(btn => btn.addEventListener('click', () => setChipGroupActive(modeChips, btn)));
    chapterChips.forEach(btn => btn.addEventListener('click', () => setChipGroupActive(chapterChips, btn)));

    function getActiveMode() {
        const a = modeChips.find(b => b.classList.contains('active'));
        return a ? a.dataset.mode : 'quiz';
    }

    function getActiveChapter() {
        const a = chapterChips.find(b => b.classList.contains('active'));
        return a ? a.dataset.chapter : 'all';
    }

    function modeAllows(t) {
        const mode = getActiveMode();
        const skill = norm(t.skill);
        const isDict = skill.startsWith('dictionary_');
        const isSutra = skill.startsWith('sutra_');
        if (mode === 'quiz') return isDict;
        if (mode === 'sutra') return isSutra;
        return true;
    }

    function chapterAllows(t) {
        const ch = getActiveChapter();
        if (ch === 'all') return true;
        return String(t.chapter || '') === String(ch);
    }

    function applyFilters() {
        if (!BANK || !Array.isArray(BANK.tests)) return [];
        return BANK.tests.filter(t => modeAllows(t) && chapterAllows(t));
    }

    function setProgress() {
        const total = session.length;
        progressText.textContent = `${Math.min(idx + 1, total)}/${total}`;
        scoreText.textContent = String(score);
    }

    function setStatus(text, ok) {
        if (!testsStatusMsg) return;
        testsStatusMsg.textContent = text || '';
        if (!text) return;
        testsStatusMsg.style.color = ok ? '#2ecc71' : '#e74c3c';
    }

    function setNextLabel(label) {
        if (!nextBtn) return;
        nextBtn.textContent = label;
    }

    function clearOrderUI() {
        const old = document.getElementById('order-area');
        if (old) old.remove();
        const line = document.querySelector('.order-correct-line');
        if (line) line.remove();
    }

    function lockAnswerButtons() {
        Array.from(answersGrid.querySelectorAll('button')).forEach(b => (b.disabled = true));
    }

    function renderMCQ(t) {
        clearOrderUI();
        answersGrid.innerHTML = '';
        const opts = Array.isArray(t.options) ? t.options.slice(0, 4) : [];
        while (opts.length < 4) opts.push('');
        opts.forEach(opt => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'answer-btn';
            b.textContent = norm(opt) || '—';
            b.disabled = !norm(opt);
            b.addEventListener('click', () => onPickMCQ(t, norm(opt)));
            answersGrid.appendChild(b);
        });
    }

    function tokensToString(arr) {
        return norm((arr || []).join(' '));
    }

    function renderOrder(t) {
        clearOrderUI();
        answersGrid.innerHTML = '';

        const orderArea = document.createElement('div');
        orderArea.id = 'order-area';
        orderArea.className = 'order-area';

        const pickedBox = document.createElement('div');
        pickedBox.className = 'order-picked';
        pickedBox.innerHTML = '<div class="order-placeholder">Нажимай слова снизу, чтобы собрать сутру…</div>';

        const tools = document.createElement('div');
        tools.className = 'order-tools';

        const backBtn = document.createElement('button');
        backBtn.type = 'button';
        backBtn.className = 'ghost-btn';
        backBtn.textContent = 'Назад';

        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'ghost-btn';
        clearBtn.textContent = 'Очистить';

        tools.appendChild(backBtn);
        tools.appendChild(clearBtn);

        orderArea.appendChild(pickedBox);
        orderArea.appendChild(tools);

        const footer = document.querySelector('.test-footer');
        footer.insertAdjacentElement('beforebegin', orderArea);

        const tokens = Array.isArray(t.tokens) ? t.tokens.slice() : [];
        const chosen = [];

        function refreshPicked() {
            if (!chosen.length) {
                pickedBox.innerHTML = '<div class="order-placeholder">Нажимай слова снизу, чтобы собрать сутру…</div>';
                return;
            }
            pickedBox.innerHTML = chosen.map(w => `<span class="order-word">${w}</span>`).join('');
        }

        function markTokenUsed(word, used) {
            const btns = Array.from(answersGrid.querySelectorAll('button'));
            for (const b of btns) {
                if (norm(b.textContent) === norm(word)) {
                    b.classList.toggle('used', used);
                    b.disabled = used;
                    break;
                }
            }
        }

        function popLast() {
            if (!chosen.length) return;
            const w = chosen.pop();
            markTokenUsed(w, false);
            refreshPicked();
        }

        function clearAll() {
            while (chosen.length) popLast();
            refreshPicked();
        }

        function pick(word) {
            chosen.push(word);
            markTokenUsed(word, true);
            refreshPicked();
        }

        tokens.forEach(w => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'answer-btn';
            b.textContent = w;
            b.addEventListener('click', () => {
                if (answered) return;
                pick(w);
            });
            answersGrid.appendChild(b);
        });

        backBtn.addEventListener('click', () => {
            if (answered) return;
            popLast();
        });

        clearBtn.addEventListener('click', () => {
            if (answered) return;
            clearAll();
        });

        nextBtn.onclick = () => {
            if (!answered) {
                onSubmitOrder(t, chosen, pickedBox);
            } else {
                advance();
            }
        };

        refreshPicked();
    }

    function highlightMCQ(t, picked) {
        const btns = Array.from(answersGrid.querySelectorAll('button'));
        btns.forEach(b => {
            const val = norm(b.textContent);
            if (val === norm(t.answer)) b.classList.add('correct');
            if (picked && val === picked && val !== norm(t.answer)) b.classList.add('wrong');
        });
    }

    function onPickMCQ(t, picked) {
        if (answered) return;
        answered = true;
        lockAnswerButtons();
        const ok = norm(picked) === norm(t.answer);
        if (ok) score += 1;
        setStatus(ok ? '✓ Верно' : '✕ Неверно', ok);
        highlightMCQ(t, picked);
        t.__result = { ok, picked: norm(picked || '') };
        setProgress();
        setNextLabel(idx === session.length - 1 ? 'Итоги' : 'Далее');
    }

    function onSubmitOrder(t, chosen, pickedBox) {
        if (answered) return;
        answered = true;
        Array.from(answersGrid.querySelectorAll('button')).forEach(b => (b.disabled = true));

        const user = tokensToString(chosen).toLowerCase();
        const correct = tokensToString(t.answer).toLowerCase();
        const ok = user === correct && user.length > 0;

        pickedBox.classList.add(ok ? 'ok' : 'bad');

        const line = document.createElement('div');
        line.className = 'order-correct-line';
        line.textContent = `Правильно: ${tokensToString(t.answer)}`;
        pickedBox.insertAdjacentElement('afterend', line);

        if (ok) score += 1;
        setStatus(ok ? '✓ Верно' : '✕ Неверно', ok);

        t.__result = { ok, picked: tokensToString(chosen) };
        setProgress();
        setNextLabel(idx === session.length - 1 ? 'Итоги' : 'Далее');
    }

    function showQuestionMeta(t) {
        const skill = norm(t.skill);
        const typeLabel = skill.startsWith('dictionary_') ? 'Квиз' : 'Сутра';
        testTypeEl.textContent = typeLabel;
        testStepEl.textContent = `Вопрос ${idx + 1}`;
    }

    function displayTextForQuestion(t) {
        const lm = langModeEl ? langModeEl.value : 'ru';
        if (lm === 'orig' && t.original) return norm(t.original);
        if (lm === 'en') return norm(t.prompt || t.english || t.original || '');
        return norm(t.prompt || t.russian || t.original || '');
    }

    function displayHint(t) {
        const lm = langModeEl ? langModeEl.value : 'ru';
        if (lm === 'en') return t.original ? `Original: ${norm(t.original)}` : '';
        if (lm === 'orig') return t.hint_ru ? `Подсказка: ${norm(t.hint_ru)}` : '';
        return t.original ? `Original: ${norm(t.original)}` : '';
    }

    function renderQuestion() {
        current = session[idx];
        answered = false;
        setStatus('', true);
        setNextLabel('Далее');

        showQuestionMeta(current);

        questionEl.textContent = displayTextForQuestion(current);
        const h = displayHint(current);
        hintEl.textContent = h;
        hintEl.style.display = h ? 'block' : 'none';

        nextBtn.onclick = () => {
            if (!answered) return;
            advance();
        };

        if (current.type === 'order') {
            renderOrder(current);
            setNextLabel('Проверить');
        } else {
            renderMCQ(current);
        }

        setProgress();
    }

    function advance() {
        if (idx >= session.length - 1) {
            finish();
            return;
        }
        idx += 1;
        renderQuestion();
    }

    function skip() {
        if (!current) return;
        if (!answered) {
            answered = true;
            current.__result = { ok: false, picked: 'SKIP' };
            setStatus('Пропущено', false);
            setProgress();
            setNextLabel(idx === session.length - 1 ? 'Итоги' : 'Далее');
            setTimeout(() => advance(), 120);
            return;
        }
        advance();
    }

    function finish() {
        clearOrderUI();
        if (testCard) testCard.style.display = 'none';
        if (resultsCard) resultsCard.style.display = 'block';

        const total = session.length;
        const correctCount = session.filter(t => t.__result && t.__result.ok).length;
        const wrongCount = total - correctCount;
        const pct = total ? Math.round((correctCount / total) * 100) : 0;

        resCorrectEl.textContent = String(correctCount);
        resWrongEl.textContent = String(wrongCount);
        resPercentEl.textContent = `${pct}%`;

        resultsList.innerHTML = '';
        session.forEach((t, i) => {
            const ok = t.__result && t.__result.ok;
            const row = document.createElement('div');
            row.className = `result-row ${ok ? 'ok' : 'bad'}`;

            const left = document.createElement('div');
            left.className = 'result-left';

            const n = document.createElement('div');
            n.className = 'result-num';
            n.textContent = `#${i + 1}`;

            const q = document.createElement('div');
            q.className = 'result-q';
            q.textContent = norm(t.prompt || t.original || '').slice(0, 180) || '—';

            left.appendChild(n);
            left.appendChild(q);

            const right = document.createElement('div');
            right.className = 'result-right';

            const badge = document.createElement('div');
            badge.className = `result-badge ${ok ? 'ok' : 'bad'}`;
            badge.textContent = ok ? 'Верно' : 'Ошибка';

            const picked = document.createElement('div');
            picked.className = 'result-picked';
            const p = t.__result ? norm(t.__result.picked) : '';
            picked.textContent = p ? `Ответ: ${p}` : '';

            const correct = document.createElement('div');
            correct.className = 'result-correct';
            correct.textContent = t.type === 'order' ? `Правильно: ${tokensToString(t.answer)}` : `Правильно: ${norm(t.answer)}`;

            right.appendChild(badge);
            right.appendChild(picked);
            right.appendChild(correct);

            row.appendChild(left);
            row.appendChild(right);

            resultsList.appendChild(row);
        });

        progressText.textContent = `${total}/${total}`;
        scoreText.textContent = String(score);
    }

    function buildSession() {
        const pool0 = applyFilters();
        const cnt = parseInt(countModeEl ? countModeEl.value : '10', 10) || 10;

        let pool = pool0.slice();
        if (shuffleModeEl && shuffleModeEl.checked) pool = shuffle(pool);

        session = pool.slice(0, Math.min(cnt, pool.length));
        idx = 0;
        score = 0;

        setProgress();
    }

    async function loadBank() {
        const res = await fetch('tests.json', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        BANK = await res.json();
    }

    async function start() {
        try {
            if (!BANK) await loadBank();
            buildSession();
            if (!session.length) {
                setStatus('Нет тестов под выбранные настройки', false);
                return;
            }
            if (resultsCard) resultsCard.style.display = 'none';
            if (testCard) testCard.style.display = 'block';
            renderQuestion();
        } catch (e) {
            console.error(e);
            setStatus('Ошибка загрузки tests.json. Открой через http://localhost:8000', false);
        }
    }

    if (startBtn) startBtn.addEventListener('click', start);
    if (skipBtn) skipBtn.addEventListener('click', skip);
    if (restartBtn) restartBtn.addEventListener('click', start);

    window.addEventListener('keydown', e => {
        if (resultsCard && resultsCard.style.display !== 'none') return;
        if (e.key === 'Enter') {
            nextBtn && nextBtn.click();
        }
    });
});