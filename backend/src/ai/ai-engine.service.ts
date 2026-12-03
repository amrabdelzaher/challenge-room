import { Injectable, Logger } from '@nestjs/common';
import { GoogleGenAI, Type } from '@google/genai';
import { ChallengeCategory, PlayerRoundStatus } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';

const BANNED_TERMS = ['fire', 'burn', 'knife', 'blade', 'bleach', 'swallow', 'choke', 'roof', 'traffic', 'alcohol', 'drug', 'password', 'address', 'نار', 'حرق', 'سكين', 'ابتلاع', 'سطح', 'كلمة سر', 'عنوان'];

@Injectable()
export class AiEngineService {
  private readonly logger = new Logger(AiEngineService.name);
  private readonly ai: GoogleGenAI | null;
  private readonly modelName: string;
  private readonly confidenceThreshold: number;

  constructor(private readonly prisma: PrismaService) {
    const apiKey = process.env.GEMINI_API_KEY;
    this.ai = apiKey && apiKey !== 'YOUR_GOOGLE_GEMINI_API_KEY' ? new GoogleGenAI({ apiKey }) : null;
    this.modelName = process.env.GEMINI_MODEL || 'gemini-2.5-pro';
    this.confidenceThreshold = Number(process.env.AI_CONFIDENCE_THRESHOLD || 0.78);
  }

  private isSafeText(text: string): boolean {
    const lower = text.toLowerCase();
    return !BANNED_TERMS.some((term) => lower.includes(term));
  }

  async getOrGenerateChallengeForRound(roundNumber: number, usedIds: string[], isRescueRound = false) {
    const difficulty = isRescueRound ? 1 : Math.min(5, Math.max(1, roundNumber));
    const existing = await this.prisma.challenge.findMany({
      where: { isActive: true, difficulty, id: { notIn: usedIds } },
      take: 10,
    });
    if (existing.length > 0) return existing[Math.floor(Math.random() * existing.length)];

    if (this.ai) {
      try {
        const categories = Object.values(ChallengeCategory);
        const category = categories[Math.floor(Math.random() * categories.length)];
        const response = await this.ai.models.generateContent({
          model: this.modelName,
          contents: `Generate ONE safe indoor party-game video challenge (Category: ${category}, Difficulty: ${difficulty}/5, 15s recording). No dangerous stunts, substances, or personal data. Return bilingual Arabic & English JSON.`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                titleAr: { type: Type.STRING }, titleEn: { type: Type.STRING },
                descriptionAr: { type: Type.STRING }, descriptionEn: { type: Type.STRING },
                instructionsAr: { type: Type.STRING }, instructionsEn: { type: Type.STRING },
                successCriteriaAr: { type: Type.STRING }, successCriteriaEn: { type: Type.STRING },
                visualCheckpoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['titleAr', 'titleEn', 'descriptionAr', 'descriptionEn', 'instructionsAr', 'instructionsEn', 'successCriteriaAr', 'successCriteriaEn', 'visualCheckpoints'],
            },
          },
        });
        const parsed = JSON.parse(response.text || '{}');
        if (this.isSafeText(JSON.stringify(parsed))) {
          return await this.prisma.challenge.create({
            data: {
              category, difficulty,
              titleAr: parsed.titleAr, titleEn: parsed.titleEn,
              descriptionAr: parsed.descriptionAr, descriptionEn: parsed.descriptionEn,
              instructionsAr: parsed.instructionsAr, instructionsEn: parsed.instructionsEn,
              successCriteriaAr: parsed.successCriteriaAr, successCriteriaEn: parsed.successCriteriaEn,
              evaluationRubric: { visualCheckpoints: parsed.visualCheckpoints },
              executionSeconds: 30, recordingSeconds: 15, isAiGenerated: true,
            },
          });
        }
      } catch (err: any) {
        this.logger.warn(`AI generation fallback: ${err.message}`);
      }
    }

    const fallback = await this.prisma.challenge.findFirst({ where: { isActive: true } });
    if (!fallback) throw new Error('No active challenges found. Run prisma seed.');
    return fallback;
  }

  async evaluateSubmission(params: { submissionId: string; videoSignedUrl: string; durationSeconds: number; challenge: any }) {
    const { submissionId, videoSignedUrl, durationSeconds, challenge } = params;

    if (durationSeconds < 2 || durationSeconds > challenge.recordingSeconds + 5) {
      return this.saveEvaluation(submissionId, {
        verdict: PlayerRoundStatus.FAILED, confidenceScore: 0.99,
        reasonAr: 'مدة الفيديو المرسل غير مطابقة للمدة المحددة.',
        reasonEn: 'Submitted video duration does not match challenge limits.',
        detectedSignals: { durationSeconds }, evaluatedByAi: true,
      });
    }

    if (challenge.requiresHumanCheck || !this.ai) {
      return this.saveEvaluation(submissionId, {
        verdict: PlayerRoundStatus.UNDER_REVIEW, confidenceScore: 0.5,
        reasonAr: 'يتطلب هذا التحدي مراجعة بشرية لضمان العدالة.',
        reasonEn: 'Routed to human review to ensure fairness.',
        detectedSignals: { requiresHumanCheck: true }, evaluatedByAi: false,
      });
    }

    try {
      const videoRes = await fetch(videoSignedUrl);
      const base64Video = Buffer.from(await videoRes.arrayBuffer()).toString('base64');
      const response = await this.ai.models.generateContent({
        model: this.modelName,
        contents: [
          { inlineData: { mimeType: 'video/mp4', data: base64Video } },
          `Evaluate strictly against objective challenge criteria. Never judge physical appearance. Challenge: ${challenge.titleEn}. Criteria: ${challenge.successCriteriaEn}.`,
        ],
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              passed: { type: Type.BOOLEAN },
              confidence: { type: Type.NUMBER },
              reasonAr: { type: Type.STRING },
              reasonEn: { type: Type.STRING },
              observedEvidence: { type: Type.ARRAY, items: { type: Type.STRING } },
            },
            required: ['passed', 'confidence', 'reasonAr', 'reasonEn', 'observedEvidence'],
          },
        },
      });
      const result = JSON.parse(response.text || '{}');
      const confidence = Number(result.confidence || 0);
      const verdict = confidence < this.confidenceThreshold
        ? PlayerRoundStatus.UNDER_REVIEW
        : result.passed ? PlayerRoundStatus.PASSED : PlayerRoundStatus.FAILED;

      return this.saveEvaluation(submissionId, {
        verdict, confidenceScore: confidence,
        reasonAr: result.reasonAr, reasonEn: result.reasonEn,
        detectedSignals: { observedEvidence: result.observedEvidence }, evaluatedByAi: true,
      });
    } catch (error: any) {
      this.logger.error(`AI Eval error: ${error.message}`);
      return this.saveEvaluation(submissionId, {
        verdict: PlayerRoundStatus.UNDER_REVIEW, confidenceScore: 0,
        reasonAr: 'تم تحويل المشاركة للمراجعة البشرية.',
        reasonEn: 'Routed to human review due to verification timeout.',
        detectedSignals: { fallback: true }, evaluatedByAi: false,
      });
    }
  }

  private async saveEvaluation(submissionId: string, data: any) {
    const evaluation = await this.prisma.evaluation.upsert({
      where: { submissionId },
      update: data,
      create: { submissionId, ...data },
    });
    await this.prisma.submission.update({ where: { id: submissionId }, data: { status: data.verdict } });
    return evaluation;
  }
}
