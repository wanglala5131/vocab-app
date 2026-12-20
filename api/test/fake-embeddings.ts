import {
  FakeEmbeddingModel,
  overrideEmbeddingModels,
} from '@nestjs/ai/testing';
import type { TestingModuleBuilder } from '@nestjs/testing';

/** 768 維的假向量，同一段文字一定得到同一個向量 */
export function fakeVector(text: string): number[] {
  const vector = Array.from({ length: 768 }, () => 0);
  vector[0] = text.length / 1000;
  return vector;
}

/** 每段文字回一個假向量的 embedding 模型，calls 記著每次送了什麼 */
export function fakeEmbeddingModel(): FakeEmbeddingModel {
  return new FakeEmbeddingModel(({ values }) => ({
    embeddings: values.map(fakeVector),
  }));
}

/** 把 AppModule 的 embedding 模型換成假的，跑 e2e 不會真的呼叫 Gemini */
export function withFakeEmbeddings(
  builder: TestingModuleBuilder,
  model: FakeEmbeddingModel = fakeEmbeddingModel(),
): TestingModuleBuilder {
  return overrideEmbeddingModels(builder, { document: model, query: model });
}
