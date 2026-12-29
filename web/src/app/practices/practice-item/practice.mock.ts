import { Practice } from '../practice.model';

// 測試用的假資料。不放在 .spec.ts：被別的測試檔 import 時，裡面的測試會重複跑或漏跑
export const pending: Practice = {
  id: 7,
  sentence: '昨日は雨を降りました。',
  status: 'pending',
  reviewedBy: null,
  correctedSentence: null,
  naturalSentence: null,
  naturalExplanation: null,
  createdAt: '2026-12-18T03:00:00.000Z',
  reviewedAt: null,
  meaning: null,
  errors: [],
};

export const reviewed: Practice = {
  ...pending,
  status: 'reviewed',
  reviewedBy: 'ai',
  correctedSentence: '昨日は雨が降りました。',
  naturalSentence: '昨日は雨だった。',
  naturalExplanation: '- 口語比較常用だった',
  reviewedAt: '2026-12-18T03:01:00.000Z',
  errors: [
    {
      id: 1,
      original: 'を',
      correction: 'が',
      explanation: '- 降る的主詞用が',
      errorType: 'particle',
      aiErrorType: null,
    },
    {
      id: 2,
      original: '降りました',
      correction: '降りました',
      explanation: null,
      errorType: 'other',
      aiErrorType: 'grammar',
    },
  ],
};
