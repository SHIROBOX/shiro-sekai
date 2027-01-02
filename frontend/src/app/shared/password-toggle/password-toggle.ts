import { Component, input, model } from '@angular/core';
import { TranslatePipe } from '../../core/translate.pipe';

@Component({
  selector: 'app-password-toggle',
  imports: [TranslatePipe],
  templateUrl: './password-toggle.html',
  styleUrl: './password-toggle.scss',
})
export class PasswordToggle {
  readonly visible = model(false);
  readonly showLabel = input.required<string>();
  readonly hideLabel = input.required<string>();
  readonly buttonClass = input('');

  toggle(): void {
    this.visible.update(v => !v);
  }
}
