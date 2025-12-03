// backend/routes/quiz.routes.js
import { Router } from "express";
import Question from "../models/Question.js";
import Quiz from "../models/Quiz.js";
import { authRequired, requireRole } from "../middleware/auth.js";
import Result from "../models/Result.js";

const router = Router();

const asyncHandler = fn => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/* ========== TEACHER ONLY ========== */

// Tạo quiz
router.post(
  "/",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId, title, timeLimit } = req.body;

    const doc = await Quiz.create({
      quizId,
      title,
      owner: req.user.id,
      timeLimit: timeLimit || 0
    });

    res.status(201).json(doc);
  })
);

// Danh sách quiz của giáo viên
router.get(
  "/mine",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const list = await Quiz.find({ owner: req.user.id })
      .sort({ updatedAt: -1 })
      .lean();
    res.json(list);
  })
);

// START 1 bài (cho phép mở nhiều bài cùng lúc)
router.post(
  "/:quizId/start",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;

    const quiz = await Quiz.findOneAndUpdate(
      { quizId, owner: req.user.id },
      { $set: { isActive: true } },
      { new: true }
    );

    if (!quiz) {
      return res
        .status(404)
        .json({ message: "Quiz không tồn tại (hoặc không thuộc bạn)" });
    }

    res.json(quiz);
  })
);

// STOP 1 bài
router.post(
  "/:quizId/stop",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;

    const quiz = await Quiz.findOneAndUpdate(
      { quizId, owner: req.user.id },
      { $set: { isActive: false } },
      { new: true }
    );

    if (!quiz) {
      return res
        .status(404)
        .json({ message: "Quiz không tồn tại (hoặc không thuộc bạn)" });
    }

    res.json(quiz);
  })
);

// STOP ALL – tắt mọi bài đang active (của tất cả GV)
router.post(
  "/stop-all",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (_req, res) => {
    const result = await Quiz.updateMany(
      { isActive: true },
      { $set: { isActive: false } }
    );
    res.json({ ok: true, modified: result.modifiedCount });
  })
);

// Thêm câu hỏi vào 1 quiz
router.post(
  "/:quizId/questions",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;
    const { question, answers } = req.body || {};

    if (!question || !Array.isArray(answers) || answers.length !== 4) {
      return res.status(400).json({ message: "Invalid payload" });
    }

    const correctCount = answers.filter(a => a.correct === true).length;
    if (correctCount !== 1) {
      return res
        .status(400)
        .json({ message: "Exactly one correct answer required" });
    }

    const quiz = await Quiz.findOne({ quizId, owner: req.user.id });
    if (!quiz) {
      return res
        .status(404)
        .json({ message: "Quiz không tồn tại (hoặc không thuộc bạn)" });
    }

    const doc = await Question.create({
      quizId,
      question,
      answers,
      createdBy: req.user.id
    });
    res.status(201).json(doc);
  })
);

// Lấy đầy đủ câu hỏi + đáp án (teacher, dùng cho editor)
router.get(
  "/:quizId/questions/full",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;

    const quiz = await Quiz.findOne({ quizId, owner: req.user.id }).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz không tồn tại" });
    }

    const questions = await Question.find({ quizId })
      .select("question answers createdAt")
      .sort({ createdAt: 1 })
      .lean();

    res.json({ quiz, questions });
  })
);

// UPDATE 1 câu hỏi
router.put(
  "/:quizId/questions/:qId",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId, qId } = req.params;
    const { question, answers } = req.body || {};

    const quiz = await Quiz.findOne({ quizId, owner: req.user.id });
    if (!quiz) {
      return res
        .status(404)
        .json({ message: "Quiz không tồn tại (hoặc không thuộc bạn)" });
    }

    if (!question || !Array.isArray(answers) || answers.length !== 4) {
      return res.status(400).json({ message: "Invalid payload" });
    }

    const correctCount = answers.filter(a => a.correct === true).length;
    if (correctCount !== 1) {
      return res
        .status(400)
        .json({ message: "Phải có đúng 1 đáp án đúng" });
    }

    const updated = await Question.findOneAndUpdate(
      { _id: qId, quizId },
      { question, answers },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "Câu hỏi không tồn tại" });
    }

    res.json(updated);
  })
);

// DELETE 1 câu hỏi
router.delete(
  "/:quizId/questions/:qId",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId, qId } = req.params;

    const quiz = await Quiz.findOne({ quizId, owner: req.user.id });
    if (!quiz) {
      return res
        .status(404)
        .json({ message: "Quiz không tồn tại (hoặc không thuộc bạn)" });
    }

    await Question.deleteOne({ _id: qId, quizId });
    res.json({ ok: true });
  })
);

// Leaderboard: danh sách kết quả của học sinh cho 1 quiz
router.get(
  "/:quizId/leaderboard",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;

    // đảm bảo teacher chỉ xem quiz mình tạo
    const quiz = await Quiz.findOne({ quizId, owner: req.user.id }).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz không tồn tại hoặc không thuộc về bạn" });
    }

    const results = await Result.find({ quiz: quiz._id })
      .populate("user", "name email")
      .sort({ score: -1, timeUsed: 1, createdAt: 1 })
      .lean();

    res.json(
      results.map(r => ({
        id: r._id,
        userId: r.user._id,
        name: r.user.name,
        email: r.user.email,
        score: r.score,
        total: r.total,
        attempt: r.attempt,
        timeUsed: r.timeUsed,
        createdAt: r.createdAt
      }))
    );
  })
);

// Xoá toàn bộ kết quả của quiz (làm mới bảng xếp hạng)
router.delete(
  "/:quizId/leaderboard",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;
    const quiz = await Quiz.findOne({ quizId, owner: req.user.id }).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz không tồn tại hoặc không thuộc về bạn" });
    }

    await Result.deleteMany({ quiz: quiz._id });
    res.json({ message: "Đã xóa bảng xếp hạng" });
  })
);

// Chi tiết 1 bài làm cụ thể
router.get(
  "/:quizId/results/:resultId",
  authRequired,
  requireRole("teacher"),
  asyncHandler(async (req, res) => {
    const { quizId, resultId } = req.params;

    const quiz = await Quiz.findOne({ quizId, owner: req.user.id }).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz không tồn tại hoặc không thuộc về bạn" });
    }

    const result = await Result.findOne({ _id: resultId, quiz: quiz._id })
      .populate("user", "name email")
      .lean();

    if (!result) {
      return res.status(404).json({ message: "Không tìm thấy kết quả" });
    }

    const questions = await Question.find({ quizId })
      .sort({ createdAt: 1 })
      .select("question answers")
      .lean();

    res.json({
      user: { name: result.user.name, email: result.user.email },
      quiz: { quizId, title: quiz.title },
      score: result.score,
      total: result.total,
      attempt: result.attempt,
      timeUsed: result.timeUsed,
      createdAt: result.createdAt,
      answers: result.answers,
      questions
    });
  })
);

/* ========== PUBLIC / STUDENT ========== */

// Danh sách quiz đang mở
router.get(
  "/active",
  asyncHandler(async (_req, res) => {
    const list = await Quiz.find({ isActive: true })
      .select("quizId title updatedAt")
      .sort({ updatedAt: -1 })
      .lean();
    res.json(list);
  })
);

// Lấy câu hỏi (không lộ đáp án)
router.get(
  "/:quizId/questions",
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;

    const quiz = await Quiz.findOne({ quizId, isActive: true }).lean();
    if (!quiz) {
      return res
        .status(404)
        .json({ message: "Quiz chưa mở hoặc không tồn tại" });
    }

    const rows = await Question.find({ quizId })
      .select("question answers")
      .lean();

    const questions = rows.map(q => ({
      question: q.question,
      answers: q.answers.map(a => ({ text: a.text }))
    }));

    res.json({
      quizId: quiz.quizId,
      title: quiz.title,
      timeLimit: quiz.timeLimit,  // 👈 THÊM DÒNG NÀY
      questions
    });
  })
);

// Học sinh nộp bài, tạo 1 record kết quả
router.post(
  "/:quizId/submit",
  authRequired,
  requireRole("student"),
  asyncHandler(async (req, res) => {
    const { quizId } = req.params;
    const { answers, timeUsed } = req.body; // answers là mảng index 0-3

    const quiz = await Quiz.findOne({ quizId }).lean();
    if (!quiz) {
      return res.status(404).json({ message: "Quiz không tồn tại" });
    }

    const questions = await Question.find({ quizId })
      .sort({ createdAt: 1 })
      .lean();

    if (!questions.length) {
      return res.status(400).json({ message: "Quiz chưa có câu hỏi" });
    }

    if (!Array.isArray(answers) || answers.length !== questions.length) {
      return res.status(400).json({ message: "Dữ liệu câu trả lời không hợp lệ" });
    }

    let score = 0;
    const detail = questions.map((q, i) => {
      const correctIndex = q.answers.findIndex(a => a.correct === true);
      const your = Number(answers[i]);
      const ok = your === correctIndex;
      if (ok) score += 1;
      return {
        questionId: q._id,
        your,
        correct: correctIndex,
        ok
      };
    });

    // tính lần làm thứ mấy của user với quiz này
    const last = await Result.findOne({ quiz: quiz._id, user: req.user.id })
      .sort({ attempt: -1 })
      .lean();
    const attempt = (last?.attempt || 0) + 1;

    const result = await Result.create({
      user: req.user.id,
      quiz: quiz._id,
      quizId,
      attempt,
      score,
      total: questions.length,
      timeUsed: timeUsed ?? null,
      answers: detail
    });

    res.json({
      total: questions.length,
      score,
      correctCount: score,
      attempt,
      resultId: result._id,
      detail // dùng cho review ở frontend
    });
  })
);

export default router;
