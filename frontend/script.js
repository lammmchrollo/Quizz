// frontend/script.js
const API_BASE = "/api";
async function apiFetch(url, options = {}) {
    const headers = options.headers || {};

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    if (!headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }

    options.headers = headers;

    const res = await fetch(API_BASE + url, options);

    return res;
}


// Đổi thành true nếu muốn luôn hiện box login và bỏ session cũ
const ALWAYS_SHOW_LOGIN = false;
if (ALWAYS_SHOW_LOGIN) {
  localStorage.removeItem("quiz_session");
}

/* ====== DOM ELEMENTS ====== */

// Auth
const nameInput = document.getElementById("name");
const emailInput = document.getElementById("email");
const passInput = document.getElementById("password");
const registerBtn = document.getElementById("register");
const loginBtn = document.getElementById("login");
const logoutBtn = document.getElementById("logout");
const authBox = document.getElementById("auth-box");
const userLabel = document.getElementById("user-label");

// Panels
const teacherPanel = document.getElementById("teacher-panel");
const studentPanel = document.getElementById("student-panel");

// Teacher – quiz info
const tQuizId = document.getElementById("t-quiz-id");
const tQuizTitle = document.getElementById("t-quiz-title");
const tCreateBtn = document.getElementById("t-create-quiz");
const tStartBtn = document.getElementById("t-start-quiz");
const tStopBtn = document.getElementById("t-stop-quiz");
const tRefresh = document.getElementById("t-refresh");
const tStopAll = document.getElementById("t-stop-all");
const myListWrap = document.getElementById("my-quizzes-list");

// Teacher – add question
const addBtn = document.getElementById("add-btn");
const inQ = document.getElementById("new-question");
const inA1 = document.getElementById("ans1");
const inA2 = document.getElementById("ans2");
const inA3 = document.getElementById("ans3");
const inA4 = document.getElementById("ans4");
const inCorrect = document.getElementById("correct");

// Teacher – editor
const quizEditor = document.getElementById("quiz-editor");
const editorQuestions = document.getElementById("editor-questions");

// Student
const sLoadActiveBtn = document.getElementById("s-load-active");
const sJoinCodeInput = document.getElementById("s-join-code");
const sLoadByCodeBtn = document.getElementById("s-load-by-code");
const activeList = document.getElementById("active-quizzes");

// Quiz UI
const questionElement = document.getElementById("question");
const answerButtons = document.getElementById("answer-buttons");
const nextButton = document.getElementById("next-btn");
// 🔵 NEW: nút quay lại
const prevButton = document.getElementById("prev-btn");

// Progress & result
const progressBar = document.getElementById("progress-bar");
const resultModal = document.getElementById("result-modal");
const resultText = document.getElementById("result-text");
const resultCloseBtn = document.getElementById("result-close");

// Ẩn khu làm quiz khi chưa có bài
if (questionElement) questionElement.style.display = "none";
if (answerButtons) answerButtons.style.display = "none";
if (nextButton) nextButton.style.display = "none";

/* ====== STATE ====== */
let token = null;
let user = null;

let currentQuizId = null;
let questions = [];
let currentQuestionIndex = 0;
let selectedAnswers = [];

// Add global variables
let lastResultDetail = null;   // mảng { your, correct, ok }
let lastResultQuestions = null; // mảng câu hỏi
let lastResultId = null;
let lastAttempt = null;

// Add timer variables
let quizTimeLimit = 0;
let timeLeft = 0;
let timerInterval = null;

/* ====== UTILS ====== */
function toast(msg, type = "info") {
  const div = document.createElement("div");
  div.className = `toast ${
    type === "success" ? "success" : type === "error" ? "error" : ""
  }`;
  div.textContent = msg;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 2500);
}

function setLoading(btn, isLoading, label = null) {
  if (!btn) return;
  btn.disabled = !!isLoading;
  if (isLoading) {
    btn.dataset.old = btn.textContent;
    btn.textContent = label || "Loading...";
  } else if (btn.dataset.old) {
    btn.textContent = btn.dataset.old;
    delete btn.dataset.old;
  }
}

function decodeJwt(t) {
  try {
    return JSON.parse(atob(t.split(".")[1]));
  } catch {
    return null;
  }
}

function isTokenValid(t) {
  const p = decodeJwt(t);
  if (!p || !p.exp) return false;
  return p.exp * 1000 > Date.now();
}

function persistSession() {
  if (!token || !user) return;
  localStorage.setItem(
    "quiz_session",
    JSON.stringify({
      token,
      user
    })
  );
}

function restoreSession() {
  const raw = localStorage.getItem("quiz_session");
  if (!raw) return;
  try {
    const obj = JSON.parse(raw);
    if (obj.token && isTokenValid(obj.token)) {
      token = obj.token;
      user = obj.user;
      onLoginSuccess(false);
    } else {
      localStorage.removeItem("quiz_session");
    }
  } catch {
    localStorage.removeItem("quiz_session");
  }
}

function applyRoleUI() {
  if (!user) {
    if (authBox) authBox.style.display = "block";
    if (logoutBtn) logoutBtn.style.display = "none";
    if (teacherPanel) teacherPanel.style.display = "none";
    if (studentPanel) studentPanel.style.display = "none";
    if (userLabel) userLabel.textContent = "Chưa đăng nhập";
    return;
  }

  if (authBox) authBox.style.display = "none";
  if (logoutBtn) logoutBtn.style.display = "inline-flex";
  if (userLabel)
    userLabel.textContent = `Đã đăng nhập: ${user.name} (${user.role})`;

  if (user.role === "teacher") {
    if (teacherPanel) teacherPanel.style.display = "block";
    if (studentPanel) studentPanel.style.display = "none";
    loadMyQuizzes();
  } else {
    if (teacherPanel) teacherPanel.style.display = "none";
    if (studentPanel) studentPanel.style.display = "block";
  }
}

/* ====== AUTH ====== */
registerBtn?.addEventListener("click", async () => {
  try {
    const name = nameInput?.value?.trim();
    const email = emailInput?.value?.trim();
    const password = passInput?.value;
    const role =
      document.querySelector('input[name="role"]:checked')?.value ||
      "student";

    if (!name || !email || !password) {
      return toast("Nhập đủ tên, email, mật khẩu.", "error");
    }

    const res = await fetch(`${API_BASE}/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, role })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Đăng ký lỗi");

    token = data.token;
    user = data.user;
    persistSession();
    onLoginSuccess();
    toast("Đăng ký thành công!", "success");
  } catch (err) {
    toast(err.message, "error");
  }
});

loginBtn?.addEventListener("click", async () => {
  try {
    const email = emailInput?.value?.trim();
    const password = passInput?.value;
    if (!email || !password)
      return toast("Nhập email và mật khẩu.", "error");

    const res = await fetch(`${API_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || "Đăng nhập lỗi");

    token = data.token;
    user = data.user;
    persistSession();
    onLoginSuccess();
    toast("Đăng nhập thành công!", "success");
  } catch (err) {
    toast(err.message, "error");
  }
});

logoutBtn?.addEventListener("click", () => {
  token = null;
  user = null;
  localStorage.removeItem("quiz_session");
  applyRoleUI();
  toast("Đã đăng xuất.", "success");
});

function onLoginSuccess(showToast = true) {
  applyRoleUI();
  if (showToast) toast("Xin chào " + user.name, "success");
}

/* ====== TEACHER ACTIONS ====== */
tCreateBtn?.addEventListener("click", async () => {
  if (!token) return alert("Cần đăng nhập.");

  const quizId = (tQuizId.value || "").trim();
  const title = (tQuizTitle.value || "").trim();
  const timeLimit = Number(tQuizTimeLimit.value) * 60;
  if (!quizId || !title) return alert("Nhập mã quiz và tiêu đề.");

  setLoading(tCreateBtn, true, "Đang tạo...");
  try {
    const res = await fetch(`${API_BASE}/quizzes`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({ 
        quizId,
        title,
        timeLimit
      })
    });
    const data = await res.json();
    setLoading(tCreateBtn, false);
    if (!res.ok) return alert(data.message || "Tạo quiz lỗi");

    currentQuizId = quizId;
    toast("Đã tạo quiz.", "success");
    await loadMyQuizzes();
    openQuizEditor(quizId);
  } catch (e) {
    setLoading(tCreateBtn, false);
    alert(e.message);
  }
});

tStartBtn?.addEventListener("click", async () => {
  if (!token) return alert("Cần đăng nhập.");
  const quizId = (tQuizId.value || "").trim();
  if (!quizId) return alert("Nhập mã quiz.");

  setLoading(tStartBtn, true, "Đang mở...");
  const res = await fetch(`${API_BASE}/quizzes/${quizId}/start`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  setLoading(tStartBtn, false);
  if (!res.ok) return alert(data.message || "Start quiz lỗi");

  toast("Quiz đã mở cho học sinh.", "success");
  await loadMyQuizzes();
});

tStopBtn?.addEventListener("click", async () => {
  if (!token) return alert("Cần đăng nhập.");
  const quizId = (tQuizId.value || "").trim();
  if (!quizId) return alert("Nhập mã quiz.");

  setLoading(tStopBtn, true, "Đang tắt...");
  const res = await fetch(`${API_BASE}/quizzes/${quizId}/stop`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  setLoading(tStopBtn, false);
  if (!res.ok) return alert(data.message || "Stop quiz lỗi");

  toast("Quiz đã đóng.", "success");
  await loadMyQuizzes();
});

tRefresh?.addEventListener("click", () => loadMyQuizzes());

tStopAll?.addEventListener("click", async () => {
  if (!token) return alert("Cần đăng nhập.");
  setLoading(tStopAll, true, "Đang tắt...");
  const res = await fetch(`${API_BASE}/quizzes/stop-all`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  setLoading(tStopAll, false);
  if (!res.ok) return alert(data.message || "Stop All lỗi");

  toast("Đã tắt tất cả bài đang mở.", "success");
  await loadMyQuizzes();
});

async function loadMyQuizzes() {
    if (!token) return;

    const wrap = document.getElementById("quiz-grid");
    wrap.innerHTML = "Đang tải...";

    const res = await fetch(`${API_BASE}/quizzes/mine`, {
        headers: { Authorization: `Bearer ${token}` }
    });

    const list = await res.json();
    wrap.innerHTML = "";

    if (!Array.isArray(list) || list.length === 0) {
        wrap.innerHTML = '<div class="empty">Chưa có quiz nào.</div>';
        return;
    }

    list.forEach(q => {
        const card = document.createElement("div");
        card.className = "quiz-card";

       card.innerHTML = `
    <div class="quiz-card-title">${q.title}</div>
    <div class="quiz-card-meta">
        ID: <b>${q.quizId}</b><br>
        Cập nhật: ${new Date(q.updatedAt).toLocaleString()}
    </div>
    <div class="quiz-card-actions">
        <button class="btn-status ${q.isActive ? "btn-green" : "btn-gray"} start-btn">
            ${q.isActive ? "Đang mở" : "Start"}
        </button>
        <button class="btn-status ${!q.isActive ? "btn-red" : "btn-gray"} stop-btn">
            ${!q.isActive ? "Đang tắt" : "Stop"}
        </button>
    </div>
`;


        // CLICK MỞ EDITOR
        card.addEventListener("click", e => {
            if (!e.target.classList.contains("btn-outline")) {
                openQuizEditor(q.quizId);
            }
        });

        // Start
        card.querySelector(".start-btn").addEventListener("click", async (e) => {
            e.stopPropagation();
            await fetch(`${API_BASE}/quizzes/${q.quizId}/start`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` }
            });
            loadMyQuizzes();
        });

        // Stop
        card.querySelector(".stop-btn").addEventListener("click", async (e) => {
            e.stopPropagation();
            await fetch(`${API_BASE}/quizzes/${q.quizId}/stop`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` }
            });
            loadMyQuizzes();
        });

        wrap.appendChild(card);
    });
}

/* ====== QUIZ EDITOR (teacher) ====== */
async function openQuizEditor(quizId) {
  if (!token) return alert("Cần đăng nhập.");

  currentQuizId = quizId;
  if (tQuizId) tQuizId.value = quizId;

  const res = await fetch(`${API_BASE}/quizzes/${quizId}/questions/full`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await res.json();
  if (!res.ok) {
    alert(data.message || "Không lấy được câu hỏi.");
    return;
  }

  if (tQuizTitle && data.quiz?.title) {
    tQuizTitle.value = data.quiz.title;
  }

  if (!quizEditor || !editorQuestions) return;
  quizEditor.style.display = "block";
  editorQuestions.innerHTML = "";

  const qs = Array.isArray(data.questions) ? data.questions : [];
  if (qs.length === 0) {
    editorQuestions.innerHTML =
      '<div class="empty">Quiz chưa có câu hỏi. Thêm ở khung bên phải.</div>';
    return;
  }

  qs.forEach((q, idx) => {
    const div = document.createElement("div");
    div.className = "question-item";

    const answersHtml = q.answers
      .map(
        (a, i) =>
          `<li>${i + 1}. ${a.text} ${
            a.correct ? "<span style='color:#16a34a'>(Đúng)</span>" : ""
          }</li>`
      )
      .join("");

    div.innerHTML = `
      <div class="question-item-header">
        <div class="question-text">${idx + 1}. ${q.question}</div>
      </div>
      <ul class="question-answers">${answersHtml}</ul>
      <div class="question-footer">
        <button class="btn-outline edit-btn">Sửa</button>
        <button class="btn-danger delete-btn">Xóa</button>
      </div>
    `;

    // Xóa
    div.querySelector(".delete-btn").addEventListener("click", async () => {
      if (!confirm("Xóa câu hỏi này?")) return;
      const resDel = await fetch(
        `${API_BASE}/quizzes/${quizId}/questions/${q._id}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` }
        }
      );
      const delData = await resDel.json();
      if (!resDel.ok) return alert(delData.message || "Xóa lỗi");
      toast("Đã xóa câu hỏi.", "success");
      openQuizEditor(quizId);
    });

    // Sửa
    div.querySelector(".edit-btn").addEventListener("click", () => {
      loadQuestionToForm(q);
    });

    editorQuestions.appendChild(div);
  });
}

function loadQuestionToForm(q) {
  if (!q || !Array.isArray(q.answers) || q.answers.length !== 4) return;

  inQ.value = q.question || "";
  inA1.value = q.answers[0]?.text || "";
  inA2.value = q.answers[1]?.text || "";
  inA3.value = q.answers[2]?.text || "";
  inA4.value = q.answers[3]?.text || "";

  const correctIndex = q.answers.findIndex(a => a.correct === true);
  inCorrect.value = correctIndex >= 0 ? String(correctIndex + 1) : "";

  addBtn.dataset.editId = q._id;
  addBtn.textContent = "Cập nhật câu hỏi";
}

/* ====== ADD / UPDATE QUESTION ====== */
addBtn?.addEventListener("click", async () => {
  if (!token) return alert("Cần đăng nhập.");

  const quizId = (tQuizId.value || "").trim() || currentQuizId;
  if (!quizId) return alert("Hãy chọn hoặc tạo một quiz trước.");

  const qText = inQ.value.trim();
  const a1 = inA1.value.trim();
  const a2 = inA2.value.trim();
  const a3 = inA3.value.trim();
  const a4 = inA4.value.trim();
  const c = Number(inCorrect.value);

  if (!qText || !a1 || !a2 || !a3 || !a4 || !(c >= 1 && c <= 4)) {
    return alert("Nhập đủ câu hỏi, 4 đáp án và số đáp án đúng (1–4).");
  }

  const payload = {
    question: qText,
    answers: [
      { text: a1, correct: c === 1 },
      { text: a2, correct: c === 2 },
      { text: a3, correct: c === 3 },
      { text: a4, correct: c === 4 }
    ]
  };

  const editingId = addBtn.dataset.editId;

  try {
    if (editingId) {
      // UPDATE
      const res = await fetch(
        `${API_BASE}/quizzes/${quizId}/questions/${editingId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify(payload)
        }
      );
      const data = await res.json();
      if (!res.ok) return alert(data.message || "Cập nhật câu hỏi lỗi");
      toast("Đã cập nhật câu hỏi.", "success");
    } else {
      // CREATE
      const res = await fetch(`${API_BASE}/quizzes/${quizId}/questions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) return alert(data.message || "Thêm câu hỏi lỗi");
      toast("Đã thêm câu hỏi.", "success");
    }
  } catch (e) {
    alert(e.message);
    return;
  }

  // Reset form
  inQ.value = "";
  inA1.value = "";
  inA2.value = "";
  inA3.value = "";
  inA4.value = "";
  inCorrect.value = "";
  addBtn.textContent = "Thêm câu hỏi";
  delete addBtn.dataset.editId;

  openQuizEditor(quizId);
});

/* ====== STUDENT ACTIONS ====== */
sLoadActiveBtn?.addEventListener("click", () => {
    // 🛑 DỪNG TIMER
    if (timerInterval) clearInterval(timerInterval);
    timeLeft = 0;

    // 🫥 ẨN TIMER UI
    document.getElementById("quiz-timer").style.display = "none";

    loadActiveQuizzes();
});

sLoadByCodeBtn?.addEventListener("click", () => {
    // 🛑 Dừng timer cũ
    if (timerInterval) clearInterval(timerInterval);
    document.getElementById("quiz-timer").style.display = "none";

    const code = (sJoinCodeInput.value || "").trim();
    if (code) startStudentQuiz(code);
});


async function loadActiveQuizzes() {
  const res = await fetch(`${API_BASE}/quizzes/active`);
  const list = await res.json();

  activeList.innerHTML = "";
  if (!Array.isArray(list) || list.length === 0) {
    activeList.innerHTML =
      '<div class="empty">Hiện chưa có quiz nào đang mở.</div>';
    return;
  }

  list.forEach(q => {
    const row = document.createElement("div");
    row.className = "quiz-row";
    row.innerHTML = `
      <div class="quiz-info">
        <div class="quiz-title">${q.title}</div>
        <div class="quiz-meta">
          Mã: <b>${q.quizId}</b> • Cập nhật: ${new Date(
            q.updatedAt
          ).toLocaleString()}
        </div>
      </div>
      <div class="quiz-actions">
        <button class="btn-primary do-btn">Làm bài</button>
      </div>
    `;
    row.querySelector(".do-btn").addEventListener("click", () => {
      startStudentQuiz(q.quizId);
    });
    activeList.appendChild(row);
  });
}

/* ====== STUDENT QUIZ FLOW ====== */
async function startStudentQuiz(quizId) {
  // Reset timer UI nếu còn sót
document.getElementById("quiz-timer").style.display = "none";

  const res = await fetch(`${API_BASE}/quizzes/${quizId}/questions`);
  const data = await res.json();
  if (!res.ok) return alert(data.message || "Không tải được câu hỏi.");

  currentQuizId = data.quizId;
  quizTimeLimit = data.timeLimit || 0;
  timeLeft = quizTimeLimit;

  if (timeLeft > 0) startCountdown();

  questions = (data.questions || []).map(q => ({
    question: q.question,
    answers: q.answers.map(a => a.text)
  }));

  if (!questions.length) {
    alert("Quiz chưa có câu hỏi.");
    return;
  }

  currentQuestionIndex = 0;
  selectedAnswers = new Array(questions.length).fill(null);

  if (authBox) authBox.style.display = "none";
  if (teacherPanel && user && user.role === "teacher")
    teacherPanel.style.display = "none";
  if (studentPanel) studentPanel.style.display = "block";

  if (questionElement) questionElement.style.display = "block";
  if (answerButtons) answerButtons.style.display = "flex";
  if (nextButton) {
    nextButton.style.display = "inline-flex";
    nextButton.textContent = "Câu tiếp theo";
  }
  // 🔵 NEW: hiện nút quay lại khi bắt đầu làm bài
if (prevButton) {
  prevButton.style.display = "none"; // câu đầu tiên -> ẩn
}

  renderCurrentQuestion();
  renderNavigator();

  const nav = document.getElementById("question-navigator");
  if (nav) nav.style.display = "flex";

  document.getElementById("progress").style.display = "block";
  document.querySelector(".quiz").style.display = "block";
  document.getElementById("question-navigator").style.display = "flex";
}

function renderCurrentQuestion() {
  const q = questions[currentQuestionIndex];
  if (!q) return;

  questionElement.textContent = `${currentQuestionIndex + 1}. ${q.question}`;
  answerButtons.innerHTML = "";

  q.answers.forEach((txt, idx) => {
    const btn = document.createElement("button");
    btn.className = "btn-answer";
    btn.textContent = txt;
    btn.dataset.index = idx;

    if (selectedAnswers[currentQuestionIndex] === idx) {
      btn.classList.add("selected");
    }

    btn.addEventListener("click", () => {
      selectedAnswers[currentQuestionIndex] = idx;
      answerButtons.querySelectorAll(".btn-answer").forEach(b =>
        b.classList.remove("selected")
      );
      btn.classList.add("selected");
      updateProgress();
      renderNavigator();
    });

    answerButtons.appendChild(btn);
  });

  updateProgress();

  // 🔵 NEW: ẩn/hiện nút prev
  if (currentQuestionIndex === 0) {
    prevButton.style.display = "none";
  } else {
    prevButton.style.display = "inline-flex";
  }

  renderNavigator();
}

// 🔵 Tạo thanh điều hướng câu hỏi
function renderNavigator() {
  const nav = document.getElementById("question-navigator");
  if (!nav) return;

  nav.innerHTML = ""; // clear

  questions.forEach((_, idx) => {
    const item = document.createElement("div");
    item.className = "q-item";

    if (idx === currentQuestionIndex) item.classList.add("active");
    if (selectedAnswers[idx] !== null) item.classList.add("answered");

    item.textContent = idx + 1;

    item.addEventListener("click", () => {
      currentQuestionIndex = idx;
      renderCurrentQuestion();
      renderNavigator();
    });

    nav.appendChild(item);
  });
}

nextButton?.addEventListener("click", () => {
  if (currentQuestionIndex < questions.length - 1) {
    currentQuestionIndex += 1;
    renderCurrentQuestion();
  } else {
    submitQuiz();
  }
  
});

// 🔵 NEW: quay lại câu trước
prevButton?.addEventListener("click", () => {
  if (currentQuestionIndex > 0) {
    currentQuestionIndex -= 1;
    renderCurrentQuestion();
  }
});

function updateProgress() {
  if (!progressBar || !questions.length) return;
  const answered = selectedAnswers.filter(v => v !== null).length;
  const percent = ((answered / questions.length) * 100).toFixed(1);
  progressBar.style.width = `${percent}%`;

  if (currentQuestionIndex === questions.length - 1) {
    nextButton.textContent = "Nộp bài";
  } else {
    nextButton.textContent = "Câu tiếp theo";
  }
}

async function submitQuiz() {
   // 🛑 STOP TIMER NGAY KHI NỘP BÀI
    if (timerInterval) clearInterval(timerInterval);
  const { ok, data, status } = await apiFetch(
      `/quizzes/${currentQuizId}/submit`,
      {
          method: "POST",
          body: JSON.stringify({
              answers: selectedAnswers,
              timeUsed: quizTimeLimit > 0 ? quizTimeLimit - timeLeft : null
          })
      }
  );

  if (!ok) {
      console.warn("SUBMIT FAILED", status, data);
      alert(data?.message || "Không thể nộp bài.");
      return;
  }

  lastResultDetail = data.detail;
  lastResultQuestions = questions;
  lastResultId = data.resultId;
  lastAttempt = data.attempt;

  showResultModal(data.score, data.total, data.timeUsed);
}

function renderReview() {
    const boxCorrect = document.getElementById("review-correct");
    const boxWrong = document.getElementById("review-wrong");

    boxCorrect.innerHTML = "";
    boxWrong.innerHTML = "";

    lastResultDetail.forEach((item, index) => {
        const q = lastResultQuestions[index];
        if (!q) return;

        const userAns = item.your;
        const correctAns = item.correct;

        const wrap = document.createElement("div");
        wrap.className = "review-item";

        // Câu hỏi
        const title = document.createElement("div");
        title.className = "review-question";
        title.textContent = `Câu ${index + 1}: ${q.question}`;
        wrap.appendChild(title);

        // danh sách đáp án
        const list = document.createElement("div");
        q.answers.forEach((txt, idx) => {
            const row = document.createElement("div");
            row.className = "review-answer-row";

            if (idx === correctAns) row.classList.add("correct");
            if (idx === userAns && !item.ok) row.classList.add("wrong");
            if (idx === userAns && item.ok) row.classList.add("chosen-correct");

            row.textContent = txt;
            list.appendChild(row);
        });

        wrap.appendChild(list);

        // phân loại vào khung
        if (item.ok) {
            boxCorrect.appendChild(wrap); 
        } else {
            boxWrong.appendChild(wrap);
        }
    });
}

function showResultModal(score, total, timeUsed) {
  // format thời gian (giây -> m phút s giây)
  let timeText = "";
  if (typeof timeUsed === "number" && !isNaN(timeUsed)) {
    const m = Math.floor(timeUsed / 60);
    const s = timeUsed % 60;
    if (m > 0) {
      timeText = `, Thời gian làm bài: ${m} phút ${s} giây`;
    } else {
      timeText = `, Thời gian làm bài: ${s} giây`;
    }
  }

  resultText.textContent =
    `Bạn đúng ${score}/${total} câu (lần làm thứ ${lastAttempt})` + timeText + ".";

  // chuẩn bị dữ liệu review (nhưng ẩn đi, đợi bấm nút)
  renderReview(); 
  document.getElementById("review-wrapper").style.display = "none";

  document.getElementById("result-modal").classList.add("open");
}



resultCloseBtn?.addEventListener("click", () => {
  resultModal.classList.remove("open");
  

  const nav = document.getElementById("question-navigator");
  if (nav) nav.style.display = "none";
});

// Get DOM elements for buttons
const btnReviewWrong = document.getElementById("btn-review-wrong");
btnReviewWrong.addEventListener("click", () => {
    document.getElementById("review-wrapper").style.display = "grid";
});

const btnRetry = document.getElementById("btn-retry");
const btnBackToList = document.getElementById("btn-back-to-list");

// Add event listeners to buttons
btnReviewWrong?.addEventListener("click", () => {
    renderReview(true); // chỉ câu sai
});

btnRetry?.addEventListener("click", () => {
    document.getElementById("result-modal").classList.remove("open");
    // làm lại quiz hiện tại → tạo lần attempt mới
    if (currentQuizId) {
        startStudentQuiz(currentQuizId);
    }
});

btnBackToList?.addEventListener("click", () => {
    document.getElementById("result-modal").classList.remove("open");

    // 🛑 NGẮT TIMER
    if (timerInterval) clearInterval(timerInterval);
    timeLeft = 0;

    // 🫥 ẨN TIMER UI
    document.getElementById("quiz-timer").style.display = "none";

    // Ẩn giao diện quiz
    const quizBox = document.querySelector(".quiz");
    if (quizBox) quizBox.style.display = "none";

    const progressBar = document.getElementById("progress");
    if (progressBar) progressBar.style.display = "none";

    const nav = document.getElementById("question-navigator");
    if (nav) nav.style.display = "none";

    // Hiện lại khu học sinh + danh sách quiz
    if (studentPanel) studentPanel.style.display = "block";
    loadActiveQuizzes && loadActiveQuizzes();
});


// Get leaderboard-related DOM elements
const lbRefreshBtn = document.getElementById("lb-refresh");
const lbResetBtn = document.getElementById("lb-reset");
const leaderboardBox = document.getElementById("leaderboard");

// Function to load leaderboard data
async function loadLeaderboard() {
    if (!currentQuizId || !leaderboardBox) return;

    leaderboardBox.innerHTML = "Đang tải...";

    const { ok, data } = await apiFetch(`/quizzes/${currentQuizId}/leaderboard`);

    if (!ok) {
        leaderboardBox.textContent = data?.message || "Không tải được bảng xếp hạng.";
        return;
    }

    const rows = data;
    leaderboardBox.innerHTML = "";

    if (!rows.length) {
        leaderboardBox.innerHTML = "<div class='empty'>Chưa có ai làm bài.</div>";
        return;
    }

    const header = document.createElement("div");
    header.className = "leaderboard-row header";
    header.innerHTML = "<div>#</div><div>Học sinh</div><div>Điểm</div><div>Lần</div><div>Thời gian</div>";
    leaderboardBox.appendChild(header);

    rows.forEach((r, idx) => {
        const row = document.createElement("div");
        row.className = "leaderboard-row";
        row.innerHTML = `
            <div>${idx + 1}</div>
            <div>${r.name}</div>
            <div>${r.score}/${r.total}</div>
            <div>${r.attempt}</div>
            <div>${r.timeUsed || "-"}</div>
        `;
        row.addEventListener("click", () => openResultDetail(r.id));
        leaderboardBox.appendChild(row);
    });
}

// Event listener for refreshing leaderboard
lbRefreshBtn?.addEventListener("click", loadLeaderboard);

// Event listener for resetting leaderboard
lbResetBtn?.addEventListener("click", async () => {
    if (!currentQuizId) return;
    if (!confirm("Bạn chắc chắn muốn xóa toàn bộ bảng xếp hạng quiz này?")) return;

    const res = await apiFetch(`/quizzes/${currentQuizId}/leaderboard`, {
        method: "DELETE"
    });
    if (res.ok) {
        alert("Đã xóa bảng xếp hạng");
        loadLeaderboard();
    } else {
        alert("Xóa thất bại");
    }
});

// Function to view detailed results of a student
async function openResultDetail(resultId) {
    const res = await apiFetch(`/quizzes/${currentQuizId}/results/${resultId}`);
    if (!res.ok) {
        alert("Không tải được chi tiết kết quả");
        return;
    }
    const data = await res.json();

    lastResultDetail = data.answers;
    lastResultQuestions = data.questions;
    lastAttempt = data.attempt;
    showResultModal(data.score, data.total, data.timeUsed);
}

/* ====== INIT ====== */
applyRoleUI();
restoreSession();

document.getElementById("progress").style.display = "none";
document.getElementById("question-navigator").style.display = "none";

// ẩn container quiz luôn
document.querySelector(".quiz").style.display = "none";

// Replace apiFetch with the corrected version
async function apiFetch(url, options = {}) {
    const headers = options.headers || {};
    if (!headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
    }
    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }
    options.headers = headers;

    let res;
    try {
        res = await fetch(API_BASE + url, options);
    } catch (e) {
        console.error("FETCH ERROR:", e);
        return { ok: false, networkError: true };
    }

    let data = null;
    try {
        data = await res.json();
    } catch {}

    return {
        ok: res.ok,
        status: res.status,
        data
    };
}

// Countdown and auto-submit logic
function startCountdown() {
      // 🛑 XOÁ INTERVAL CŨ, TRÁNH BỊ NHẢY NHANH
    if (timerInterval) clearInterval(timerInterval);
    const box = document.getElementById("quiz-timer");
    box.style.display = "block";

    updateTimerDisplay();

    timerInterval = setInterval(() => {
        timeLeft--;
        updateTimerDisplay();

        if (timeLeft <= 0) {
            clearInterval(timerInterval);
            alert("Hết thời gian! Hệ thống sẽ tự nộp bài.");
            submitQuiz(); // tự nộp bài
        }
    }, 1000);
}

function updateTimerDisplay() {
    const box = document.getElementById("quiz-timer");
    const m = Math.floor(timeLeft / 60);
    const s = timeLeft % 60;
    box.textContent = `Thời gian: ${m}:${s.toString().padStart(2, "0")}`;
}

// Declare tQuizTimeLimit variable
const tQuizTimeLimit = document.getElementById("t-quiz-timelimit");
