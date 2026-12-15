import { Component, inject } from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterOutlet } from '@angular/router';

import { LanguageStore } from './language';

@Component({
  imports: [RouterOutlet, MatToolbarModule, MatButtonToggleModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  protected readonly title = '單字本';
  protected readonly language = inject(LanguageStore);
}
