import { Component } from '@angular/core';

/** 資料來源：用到別人的資料要標出處（Kanjium 是 CC BY-SA 4.0，作者指定了出處的文字） */
@Component({
  selector: 'app-sources',
  template: `
    <h1>資料來源</h1>

    <section>
      <h2>日文重音：Kanjium</h2>
      <p>
        AI 補字時帶入的日文重音，來自
        <a href="https://github.com/mifunetoshiro/kanjium" target="_blank" rel="noopener noreferrer"
          >Kanjium</a
        >
        的 accents.txt，授權是
        <a
          href="https://creativecommons.org/licenses/by-sa/4.0/"
          target="_blank"
          rel="noopener noreferrer"
          >CC BY-SA 4.0</a
        >。使用時去掉了重複的資料，其他照原樣。
      </p>
      <!-- 作者指定的出處文字，照原文 -->
      <blockquote lang="en">
        The pitch accent notation, verb particle data, phonetics, homonyms and other additions or
        modifications to EDICT, KANJIDIC or KRADFILE were provided by Uros O. through his free
        database.
      </blockquote>
    </section>

    <section>
      <h2>AI 補字、AI 批改：Google Gemini</h2>
      <p>讀音、音標、意思、例句和批改由 Gemini 產生，內容可能有錯。重音不是 AI 給的。</p>
    </section>

    <section>
      <h2>發音：瀏覽器內建語音</h2>
      <p>用瀏覽器的語音念出單字和例句，重音不一定正確。</p>
    </section>
  `,
  styles: `
    section {
      margin-top: 24px;
    }

    blockquote {
      margin: 12px 0 0;
      padding-left: 12px;
      border-left: 2px solid var(--mat-sys-outline-variant);
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
  `,
})
export class SourcesPage {}
