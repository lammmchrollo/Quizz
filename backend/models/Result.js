// backend/models/Result.js
import mongoose from "mongoose";

const answerDetailSchema = new mongoose.Schema(
  {
    questionId: { type: mongoose.Schema.Types.ObjectId, ref: "Question", required: true },
    your:      { type: Number, required: true },   // index học sinh chọn
    correct:   { type: Number, required: true },   // index đúng
    ok:        { type: Boolean, required: true }   // true/false
  },
  { _id: false }
);

const resultSchema = new mongoose.Schema(
  {
    user:   { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    quiz:   { type: mongoose.Schema.Types.ObjectId, ref: "Quiz", required: true },
    quizId: { type: String, required: true, index: true },

    attempt: { type: Number, required: true },   // lần làm thứ mấy
    score:   { type: Number, required: true },
    total:   { type: Number, required: true },
    timeUsed: { type: Number },                  // nếu sau này bạn muốn đo thời gian

    answers: [answerDetailSchema]
  },
  { timestamps: true }
);

// nhanh cho truy vấn leaderboard
resultSchema.index({ quizId: 1, user: 1, attempt: -1 });

export default mongoose.model("Result", resultSchema);
