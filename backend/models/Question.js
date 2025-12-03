// backend/models/Question.js
import mongoose from "mongoose";

const answerSchema = new mongoose.Schema(
  {
    text:    { type: String, required: true },
    correct: { type: Boolean, default: false }
  },
  { _id: false }
);

const questionSchema = new mongoose.Schema(
  {
    quizId:   { type: String, required: true, index: true },
    question: { type: String, required: true },
    answers: {
      type: [answerSchema],
      validate: v => v.length === 4
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
  },
  { timestamps: true }
);

export default mongoose.model("Question", questionSchema);
