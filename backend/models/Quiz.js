// backend/models/Quiz.js
import mongoose from "mongoose";

const quizSchema = new mongoose.Schema(
  {
    quizId: { type: String, required: true, unique: true, index: true, trim: true },
    title: { type: String, required: true, trim: true },
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    isActive: { type: Boolean, default: false },
    timeLimit: { type: Number, default: 0 } // thời gian làm bài (giây)
  },
  { timestamps: true }
);

export default mongoose.model("Quiz", quizSchema);
