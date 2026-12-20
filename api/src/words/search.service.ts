import { Injectable, NotImplementedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { DataSource, In, IsNull, Repository } from 'typeorm';

import { CURRENT_USER_ID } from '../common/constants.js';
import { EmbeddingsService } from '../meanings/embeddings.service.js';
import { SearchWordsDto } from './dto/search-words.dto.js';
import { Meaning, Word, WordLanguage } from './entities/word.entity.js';

/** 用意思搜尋最多回幾個字 */
const MEANING_SEARCH_LIMIT = 10;

/**
 * 用意思搜尋：每個字只留最近的那個意思，再取最近的 $4 個字。
 * $1 使用者 id、$2 語言、$3 搜尋文字的向量（'[0.1,...]' 字串）、$4 最多幾個。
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
  ORDER BY distance
  LIMIT $4
`;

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
        CURRENT_USER_ID,
        language,
        JSON.stringify(vector),
        MEANING_SEARCH_LIMIT,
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
        word: { userId: CURRENT_USER_ID, language },
      },
    });
    return { items, total: items.length, missingEmbeddings };
  }

  private searchByText(_query: SearchWordsDto): Promise<SearchResult> {
    // 5a 再做
    throw new NotImplementedException('Text search is not implemented yet');
  }
}
