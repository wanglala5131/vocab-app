import * as z from 'zod';

import { ALL_PARTS_OF_SPEECH } from '../meanings/part-of-speech.js';

export const aiFillSchema = z.object({
  phonetic: z.string().nullable().describe('英文的 IPA 音標，例如 /rʌn/'),
  reading: z.string().nullable().describe('日文的讀音，只用假名，例如 あめ'),
  conjugation: z.string().nullable().describe('動詞變化。不是動詞就填 null'),
  notes: z.string().nullable().describe('筆記。沒有需要寫的就填 null'),
  meanings: z
    .array(
      z.object({
        partOfSpeech: z.enum(ALL_PARTS_OF_SPEECH).nullable().describe('詞性'),
        definition: z.string().min(1).describe('解釋，只寫意思，不寫用法'),
        synonyms: z
          .string()
          .nullable()
          .describe('同義詞，多個用逗號隔開。沒有就填 null'),
        antonyms: z
          .string()
          .nullable()
          .describe('反義詞，多個用逗號隔開。沒有就填 null'),
        collocations: z
          .string()
          .nullable()
          .describe(
            '這個意思常見的搭配，2 到 5 個，用逗號隔開，例如 plants wither, wither away。沒有就填 null',
          ),
        examples: z
          .array(z.object({ sentence: z.string().min(1) }))
          .min(1)
          .describe('例句，只寫原文，不加翻譯'),
      }),
    )
    .min(1),
});

export type AiFillResult = z.infer<typeof aiFillSchema>;
