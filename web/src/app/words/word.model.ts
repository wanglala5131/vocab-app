// 對應後端 API 回傳的 JSON（api/src/words/entities/word.entity.ts）
// 後端用 enum，這裡用字串的聯集型別：JSON 傳過來本來就是字串，前端不需要 enum 物件

export type Language = 'en' | 'ja';
export type WordType = 'word' | 'phrase' | 'grammar';
export type JlptLevel = 'N1' | 'N2' | 'N3' | 'N4' | 'N5';
/** 英日合起來的詞性代碼，各語言能用哪些見 word.constants.ts 的 PART_OF_SPEECH_OPTIONS */
export type PartOfSpeech =
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'i-adjective'
  | 'na-adjective'
  | 'adverb'
  | 'pronoun'
  | 'preposition'
  | 'particle'
  | 'auxiliary-verb'
  | 'conjunction'
  | 'interjection'
  | 'adnominal'
  | 'other';

/** GET /words、GET /words/random 的每一筆：只有單字本身的欄位 */
export interface Word {
  id: number;
  word: string;
  language: Language;
  type: WordType;
  phonetic: string | null;
  reading: string | null;
  /** 照重音資料原樣存文字，可能有好幾個，例如 0,2 */
  pitchAccent: string | null;
  jlptLevel: JlptLevel | null;
  conjugation: string | null;
  notes: string | null;
  /** JSON 沒有 Date 型別，傳過來是 ISO 字串，例如 2026-12-15T13:00:00.000Z */
  createdAt: string;
  userId: number;
  /** 已學會：單字卡不會抽到 */
  isLearned: boolean;
}

/** GET /words/random 的每一筆：多了意思（置頂的在前面，含例句），單字卡背面用 */
export interface RandomWord extends Word {
  meanings: Meaning[];
}

/** GET /words/:id：多了意思（置頂的在前面）和連結 */
export interface WordDetail extends Word {
  meanings: Meaning[];
  links: Link[];
  /** Kanjium 用單字＋讀音查到的重音，查不到或英文是 null */
  kanjiumAccent: string | null;
}

export interface Meaning {
  id: number;
  partOfSpeech: PartOfSpeech | null;
  definition: string;
  translation: string | null;
  synonyms: string | null;
  antonyms: string | null;
  collocations: string | null;
  isPinned: boolean;
  createdAt: string;
  examples: Example[];
}

export interface Example {
  id: number;
  sentence: string;
  notes: string | null;
  createdAt: string;
}

export interface Link {
  id: number;
  title: string;
  url: string;
  createdAt: string;
}

/** POST /words/ai-fill 的 body */
export interface AiFillRequest {
  word: string;
  language: Language;
  type: WordType;
}

/** POST /words/ai-fill 的回應。只是建議的內容，還沒存進資料庫，所以沒有 id */
export interface AiFillResponse extends AiFillRequest {
  phonetic: string | null;
  reading: string | null;
  conjugation: string | null;
  notes: string | null;
  meanings: AiFillMeaning[];
  /** 不是 AI 給的：後端用單字＋讀音查重音資料，查不到是 null */
  pitchAccent: string | null;
  /** 重音從哪裡查到的，查不到是 null */
  pitchAccentSource: 'kanjium' | null;
  /** 日文單字的讀音在重音資料裡查不到，可能有誤 */
  readingWarning: boolean;
}

export interface AiFillMeaning {
  partOfSpeech: PartOfSpeech | null;
  definition: string;
  synonyms: string | null;
  antonyms: string | null;
  collocations: string | null;
  examples: { sentence: string }[];
}

/** POST /words 的 body。id、createdAt、userId 由後端決定，不能送 */
export interface CreateWordRequest {
  word: string;
  language: Language;
  type?: WordType;
  phonetic?: string;
  reading?: string;
  pitchAccent?: string;
  jlptLevel?: JlptLevel;
  conjugation?: string;
  notes?: string;
  meanings?: CreateMeaningRequest[];
  links?: CreateLinkRequest[];
}

export interface CreateMeaningRequest {
  definition: string;
  partOfSpeech?: PartOfSpeech;
  translation?: string;
  synonyms?: string;
  antonyms?: string;
  collocations?: string;
  /** 設成 true 時 examples 至少要一句，不然後端回 400 */
  isPinned?: boolean;
  examples?: CreateExampleRequest[];
}

export interface CreateExampleRequest {
  sentence: string;
  notes?: string;
}

export interface CreateLinkRequest {
  title: string;
  url: string;
}

/** 編輯時：帶 id 是更新原本的，不帶是新增 */
type WithId<T> = T & { id?: number };

/**
 * PUT /words/:id 的 body。整份取代：選填欄位沒送就清空，陣列裡沒列出來的會刪掉。
 * 語言不能改，送了會回 400
 */
export interface ReplaceWordRequest extends Omit<
  CreateWordRequest,
  'language' | 'meanings' | 'links'
> {
  type: WordType;
  meanings: ReplaceMeaningRequest[];
  links: WithId<CreateLinkRequest>[];
}

export interface ReplaceMeaningRequest extends Omit<CreateMeaningRequest, 'examples'> {
  id?: number;
  isPinned: boolean;
  examples: WithId<CreateExampleRequest>[];
}

/** 分頁的回應：這一頁的資料＋全部有幾筆（前端用來算總頁數） */
export interface Page<T> {
  items: T[];
  total: number;
}

/** text：文字有出現在單字、讀音、解釋…裡；meaning：用意思找（會呼叫 AI） */
export type SearchMode = 'text' | 'meaning';

/** GET /words/search 的每一筆 */
export interface SearchResultItem {
  word: Word;
  /** 對到哪個意思；對到單字本身是 null */
  meaning: { id: number; definition: string } | null;
  /** 用意思搜尋才有，0–1，越大越像 */
  similarity: number | null;
}

/** GET /words/search 的回應 */
export interface SearchResult extends Page<SearchResultItem> {
  /** 用意思搜尋才有：這個語言還有幾個意思沒有向量（搜不到） */
  missingEmbeddings: number | null;
}

/** POST /meanings/embeddings/backfill 的回應 */
export interface BackfillResult {
  embedded: number;
  remaining: number;
}
