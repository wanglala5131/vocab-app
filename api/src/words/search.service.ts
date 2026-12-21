import { AuthenticationContext } from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, In, IsNull, Repository } from 'typeorm';

import { EmbeddingsService } from '../meanings/embeddings.service.js';
import { SearchWordsDto } from './dto/search-words.dto.js';
import { Meaning, Word, WordLanguage } from './entities/word.entity.js';

/** 用意思搜尋最多回幾個字 */
const MEANING_SEARCH_LIMIT = 10;

/**
 * 相似度低於這個的字不回傳（2026-12-21 用真的 Gemini 量過：要找的字 0.66–0.79、
 * 有點相關 0.61–0.65、不相關 0.51–0.59）。換 embedding 模型時要重新量
 */
const MIN_SIMILARITY = 0.6;

/**
 * 用意思搜尋：每個字只留最近的那個意思，去掉距離超過 $5 的，再取最近的 $4 個字。
 * $1 使用者 id、$2 語言、$3 搜尋文字的向量（'[0.1,...]' 字串）、$4 最多幾個、$5 最大距離。
 * 回傳的欄位：word_id、meaning_id、distance（<=> 的 cosine 距離，越小越像），distance 由小到大
 */
const SEARCH_BY_MEANING_SQL = `
  SELECT * FROM (
    SELECT DISTINCT ON (meanings.word_id)
      meanings.word_id,
      meanings.id AS meaning_id,
      meanings.embedding <=> $3::vector AS distance
    FROM meanings
    JOIN words ON words.id = meanings.word_id
    WHERE words.user_id = $1
      AND words.language = $2
      AND meanings.embedding IS NOT NULL
    ORDER BY meanings.word_id, distance
  ) AS best
  WHERE distance <= $5
  ORDER BY distance
  LIMIT $4
`;

/**
 * 用文字搜尋的條件（WHERE 後面那段）。$1 使用者 id、$2 語言、$3 '%搜尋文字%'。
 * 單字、讀音，或這個字任一個意思的解釋、中文翻譯、同義詞有出現搜尋文字（不分大小寫）
 */
const TEXT_SEARCH_WHERE = `
  words.user_id = $1
  AND words.language = $2
  AND (
    words.word ILIKE $3
    OR words.reading ILIKE $3
    OR words.id IN (
      SELECT meanings.word_id FROM meanings
      WHERE meanings.definition ILIKE $3
        OR meanings.translation ILIKE $3
        OR meanings.synonyms ILIKE $3
    )
  )
`;

/** 用文字搜尋的排序（ORDER BY 後面那段）。$4 搜尋文字：單字完全一樣的排最前面，其他新的在前面 */
const TEXT_SEARCH_ORDER = `words.word = $4 DESC, words.created_at DESC, words.id DESC`;

/** 對到單字或讀音就是 null；不然找第一個解釋、中文翻譯或同義詞有出現搜尋文字的意思 */
function matchedMeaning(
  word: Word,
  q: string,
): { id: number; definition: string } | null {
  const contains = (text: string | null) =>
    text !== null && text.toLowerCase().includes(q.toLowerCase());
  if (contains(word.word) || contains(word.reading)) {
    return null;
  }
  const meaning = word.meanings.find(
    (m) =>
      contains(m.definition) || contains(m.translation) || contains(m.synonyms),
  );
  return meaning ? { id: meaning.id, definition: meaning.definition } : null;
}

export interface SearchResultItem {
  word: Word;
  /** 對到哪個意思；對到單字本身是 null */
  meaning: { id: number; definition: string } | null;
  /** 用意思搜尋才有，1 - 距離，越大越像 */
  similarity: number | null;
}

export interface SearchResult {
  items: SearchResultItem[];
  total: number;
  /** 用意思搜尋才有：這個語言還有幾個意思沒有向量（搜不到） */
  missingEmbeddings: number | null;
}

@Injectable()
export class SearchService {
  constructor(
    private readonly embeddingsService: EmbeddingsService,
    @InjectRepository(Word)
    private wordRepository: Repository<Word>,
    @InjectRepository(Meaning)
    private meaningRepository: Repository<Meaning>,
    private dataSource: DataSource,
    private readonly authenticationContext: AuthenticationContext,
  ) {}

  search(query: SearchWordsDto): Promise<SearchResult> {
    return query.mode === 'meaning'
      ? this.searchByMeaning(query.q, query.language)
      : this.searchByText(query);
  }

  private async searchByMeaning(
    q: string,
    language: WordLanguage,
  ): Promise<SearchResult> {
    const vector = await this.embeddingsService.embedQuery(q);
    const rows: { word_id: number; meaning_id: number; distance: number }[] =
      await this.dataSource.query(SEARCH_BY_MEANING_SQL, [
        this.authenticationContext.requireUser().id,
        language,
        JSON.stringify(vector),
        MEANING_SEARCH_LIMIT,
        // 相似度 = 1 - 距離
        1 - MIN_SIMILARITY,
      ]);

    // SQL 只回 id，單字和意思另外查，再照 SQL 的順序（最像的在前面）組回去
    const [words, meanings] = await Promise.all([
      this.wordRepository.findBy({ id: In(rows.map((row) => row.word_id)) }),
      this.meaningRepository.findBy({
        id: In(rows.map((row) => row.meaning_id)),
      }),
    ]);
    const items = rows.map((row) => {
      const word = words.find((w) => w.id === row.word_id)!;
      const meaning = meanings.find((m) => m.id === row.meaning_id)!;
      return {
        word,
        meaning: { id: meaning.id, definition: meaning.definition },
        similarity: 1 - row.distance,
      };
    });

    const missingEmbeddings = await this.meaningRepository.count({
      where: {
        embedding: IsNull(),
        word: { userId: this.authenticationContext.requireUser().id, language },
      },
    });
    return { items, total: items.length, missingEmbeddings };
  }

  private async searchByText(query: SearchWordsDto): Promise<SearchResult> {
    const { q, language, page, pageSize } = query;
    // % 和 _ 在 ILIKE 裡有特別意思，使用者輸入的要跳脫，才會照字面比對
    const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    // 條件用 $1–$3，排序多用 $4。PostgreSQL 要求傳的值剛好是 SQL 用到的數量
    const whereParams = [
      this.authenticationContext.requireUser().id,
      language,
      pattern,
    ];

    const [rows, countRows]: [{ id: number }[], { total: string }[]] =
      await Promise.all([
        this.dataSource.query(
          `SELECT words.id FROM words WHERE ${TEXT_SEARCH_WHERE} ORDER BY ${TEXT_SEARCH_ORDER} LIMIT $5 OFFSET $6`,
          [...whereParams, q, pageSize, (page - 1) * pageSize],
        ),
        this.dataSource.query(
          `SELECT COUNT(*) AS total FROM words WHERE ${TEXT_SEARCH_WHERE}`,
          whereParams,
        ),
      ]);
    // COUNT 回傳的是 bigint，pg 會轉成字串
    const total = Number(countRows[0].total);
    const ids = rows.map((row) => row.id);
    if (ids.length === 0) {
      return { items: [], total, missingEmbeddings: null };
    }

    // 用 id 查出單字和意思，照 SQL 的順序排回去
    const words = await this.wordRepository.find({
      where: { id: In(ids) },
      relations: { meanings: true },
      order: { meanings: { isPinned: 'DESC', createdAt: 'ASC', id: 'ASC' } },
    });
    const position = new Map(ids.map((id, index) => [id, index]));
    words.sort((a, b) => position.get(a.id)! - position.get(b.id)!);

    const items = words.map((word) => ({
      word,
      meaning: matchedMeaning(word, q),
      similarity: null,
    }));
    return { items, total, missingEmbeddings: null };
  }
}
