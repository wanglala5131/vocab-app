import * as z from 'zod';

export const aiReviewSchema = z.object({
  correctedSentence: z
    .string()
    .min(1)
    .describe('改正後的句子，只改錯的地方。完全正確就跟原句一樣'),
  naturalSentence: z
    .string()
    .nullable()
    .describe('更自然的說法。已經很自然就填 null'),
  naturalExplanation: z
    .string()
    .min(1)
    .nullable()
    .describe(
      '為什麼更自然的說法比較自然，用台灣繁體中文，一點一行，每行用「- 」開頭。naturalSentence 是 null 就填 null',
    ),
  errors: z
    .array(
      z.object({
        original: z.string().min(1).describe('原句裡寫錯的部分'),
        correction: z.string().min(1).describe('改成什麼'),
        explanation: z
          .string()
          .min(1)
          .describe('為什麼錯，用台灣繁體中文，一點一行，每行用「- 」開頭'),
        // 不用 enum：清單外的類型不算格式錯誤，程式再歸到 other（見 error-types.ts）
        errorType: z.string().min(1).describe('錯誤類型，從指示裡的清單選一個'),
      }),
    )
    .describe('錯誤清單。完全正確就是空陣列'),
});

export type AiReviewResult = z.infer<typeof aiReviewSchema>;
